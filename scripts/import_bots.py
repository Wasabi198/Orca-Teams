"""Offline import of reviewed local Codex bot packages for Orca Teams 1.4.310."""
import argparse
import ctypes
from ctypes import wintypes
import hashlib
import json
from pathlib import Path, PurePosixPath
import re
import sqlite3
import time
import uuid

ROOT = Path(__file__).resolve().parents[1]
LOCAL = ROOT / '.local'
AGENT_TEMPLATE = '73989547b931246ef8f3f2ed6bb5051509b2064ab8c1630b2b258723f58c51aa'


def require(ok, message):
    if not ok:
        raise ValueError(message)


def sha(data):
    return hashlib.sha256(data).hexdigest()


def write(path, data):
    path.parent.mkdir(parents=True, exist_ok=True)
    with path.open('xb') as f:
        f.write(data)


def pretty(obj):
    return (json.dumps(obj, indent=2, ensure_ascii=False) + '\n').encode()


def reviewed(base, spec):
    # Only load individually reviewed files. Never copy an export recursively.
    require(base.is_dir() and base.resolve() == base, 'Invalid package root')
    data = {}
    paths = set()
    for key, expected in spec['files'].items():
        rel = PurePosixPath(key)
        require(rel.as_posix() == key and not rel.is_absolute() and
                all(re.fullmatch(r'[\w .-]+', part) and not part.startswith('.') and
                    not part.endswith((' ', '.')) and not Path(part).is_reserved()
                    for part in rel.parts), 'Invalid relative path')
        require(key.casefold() not in paths, 'Duplicate path')
        paths.add(key.casefold())
        allowed = (key in ('SOUL.md', 'MEMORY.md') or
                   (key.startswith('memory/') and rel.suffix == '.md') or
                   (key.startswith('skills/') and len(rel.parts) >= 3 and
                    (rel.suffix in ('.md', '.yaml', '.py', '.json', '.html', '.svg', '.png')
                     or rel.name in ('LICENSE', 'LICENSE.txt'))))
        require(allowed and not re.search(
            r'(?i)(^|/)(credentials?|cookies?|auth|secrets?|tokens?|sessions?|login)([./]|$)', key
        ), 'Disallowed package entry')
        src = base / key
        require(src.resolve() == src and src.is_file() and src.stat().st_size <= 8_000_000,
                'Missing file, link or oversized file')
        raw = src.read_bytes()
        require(sha(raw) == expected, 'Reviewed file changed')
        if rel.suffix != '.png':
            text = raw.decode('utf-8-sig')
            require('\x00' not in text and not re.search(
                r'(?i)(sk-[a-z0-9_-]{18,}|BEGIN [A-Z ]*PRIVATE KEY|'
                r'(?:token|password|api_key|secret|cookie)\s*[:=]\s*["\x27]?[a-z0-9_-]{12,})',
                text), 'Possible secret or binary')
        data[key] = raw
    require(all(data.get(k, b'').strip() for k in ('SOUL.md', 'MEMORY.md')), 'Incomplete role')
    for key in data:
        if key.startswith('skills/'):
            require('/'.join(key.split('/')[:2]) + '/SKILL.md' in data, 'Incomplete skill')
    return data


def idle(profile):
    require(not any((profile / k).exists() for k in ('lockfile', 'orca-runtime.json', 'orcad.lock')),
            'Exit Orca first')
    for owner in (profile / '.profile-state-access').rglob('*.owner'):
        pid = int(json.loads(owner.read_bytes())['pid'])
        handle = kernel.OpenProcess(0x100000, False, pid)
        if handle:
            kernel.CloseHandle(handle)
            raise RuntimeError('Active Orca profile participant')
        require(ctypes.get_last_error() == 87, 'Cannot verify participant')


def rows(con, key):
    raw, version, digest = con.execute(
        'SELECT payload,domain_version,content_hash FROM profile_state_documents WHERE domain=?',
        (key,)).fetchone()
    require(version == 1 and sha(raw.encode()) == digest, 'Unknown or corrupt domain ' + key)
    result = json.loads(raw)
    require(isinstance(result, list), 'Unexpected domain ' + key)
    return result


def one(items):
    value, = items
    return value


def resolve_project(con, plan):
    name, path = plan['project'], Path(plan['path'])
    require(path.is_dir() and path.resolve() == path, 'Check the project directory')
    project = one(x for x in rows(con, 'projects') if x['displayName'] == name)
    setup = one(x for x in rows(con, 'projectHostSetups')
                if x['projectId'] == project['id'] and x['hostId'] == 'local')
    repo = one(x for x in rows(con, 'repos') if x['id'] == setup['repoId'])
    require(setup['setupState'] == 'ready' and repo['id'] in project['sourceRepoIds']
            and Path(repo['path']) == Path(setup['path']) == path, 'Project binding mismatch')
    return project['id']


def register(con, bots, homes, now):
    revision = int(con.execute("SELECT value FROM profile_state_meta WHERE key='revision'").fetchone()[0]) + 1
    for key, value in [('folderWorkspaces', homes), ('bots', bots)]:
        raw = json.dumps(value, ensure_ascii=False, separators=(',', ':'), allow_nan=False)
        changed = con.execute(
            'UPDATE profile_state_documents SET payload=?,revision=?,updated_at=?,content_hash=? '
            'WHERE domain=? AND domain_version=1 AND revision<?',
            (raw, revision, now, sha(raw.encode()), key, revision))
        require(changed.rowcount == 1 and rows(con, key) == value, 'Profile write failed')
    con.execute("UPDATE profile_state_meta SET value=? WHERE key='revision'", (str(revision),))


def check_name(name, names):
    require(re.fullmatch(r'[\w -]{1,40}', name) and name.strip() == name
            and name.casefold() not in names, 'Invalid or duplicate name')


def install(base, plan, output, apply):
    desktop = LOCAL / 'desktop-v015/resources/app.asar.unpacked/out'
    require(json.loads((desktop / 'package.json').read_bytes())['version'] == '1.4.310', 'Wrong version')
    runtime = Path((LOCAL / 'shared-profile.txt').read_text('utf-8-sig').strip())
    profile = runtime / 'profile'
    root = profile / 'bots'
    db = profile / 'profiles/local-default/profile-state.db'
    require(root.is_dir() and root.resolve() == root and db.resolve() == db and
            Path(str(db) + '.authority').read_text().strip() == 'sqlite', 'Unexpected profile')
    require(output.resolve() == output and not output.is_relative_to(ROOT) and
            not output.is_relative_to(runtime) and not output.exists(), 'Use a new private backup directory')
    idle(profile)
    con = sqlite3.connect(db.as_uri() + ('?mode=rw' if apply else '?mode=ro'), uri=True, timeout=1)
    try:
        con.execute('BEGIN IMMEDIATE' if apply else 'BEGIN')
        require(con.execute("SELECT value FROM profile_state_meta WHERE key='profile_id'").fetchone()
                == ('local-default',), 'Wrong profile')
        require(not con.execute("SELECT 1 FROM profile_state_documents WHERE domain IN "
                                "('botsNewerAgents','botOrder','botShares')").fetchone(),
                'Unsupported extended roster')
        project = resolve_project(con, plan)
        group = one(g for g in rows(con, 'projectGroups')
                    if g.get('parentPath') and Path(g['parentPath']) == root and not g.get('connectionId'))
        bots, homes = rows(con, 'bots'), rows(con, 'folderWorkspaces')
        names = {x['name'].strip().casefold() for x in bots + homes}
        used = {x['folder'].casefold() for x in bots}
        used.update(x.name.casefold() for x in root.iterdir())
        used.update(Path(x['folderPath']).name.casefold() for x in homes if x.get('folderPath'))
        template = None
        for bot in bots:
            f = root / bot['folder'] / 'AGENTS.md'
            if f.parent.parent == root and f.is_file() and f.resolve() == f:
                candidate = f.read_text('utf8').replace(bot['name'], '{name}')
                if sha(candidate.encode()) == AGENT_TEMPLATE:
                    template = candidate
                    break
        require(template and plan['bots'], 'Missing standard local template or empty import')
        now = int(time.time() * 1000)
        pending = []
        for index, spec in enumerate(plan['bots'], 1):
            name, avatar = spec['name'], spec['avatar']
            check_name(name, names)
            names.add(name.casefold())
            require(re.fullmatch('mascot:[A-Z][1-9]', avatar) and
                    any((desktop / 'renderer/assets').glob(avatar[7:] + '-*.webp')), 'Invalid avatar')
            package = reviewed(base / str(index), spec)
            n = 2
            while f'bot-{n}' in used:
                n += 1
            folder = f'bot-{n}'
            used.add(folder)
            home = root / folder
            ident, wid = str(uuid.uuid4()), str(uuid.uuid4())
            require(ident != wid and all(x['id'] not in (ident, wid) for x in bots + homes), 'ID collision')
            manifest = dict(id=ident, name=name, agent='codex', avatar=avatar, members=[])
            bots.append(dict(**manifest, hostId='local', folder=folder, folderWorkspaceId=wid,
                             projectId=project, paused=False, firstRun=True, chatSessionId=None,
                             notifications=dict(needsPermission=True, taskComplete=True, couldNotFinish=True),
                             slack=None, linear=None, github=None, createdAt=now, updatedAt=now))
            homes.insert(0, dict(id=wid, projectGroupId=group['id'], name=name, folderPath=str(home),
                                 connectionId=None, creatorProvenance=dict(kind='host'), linkedTask=None,
                                 linkedTaskSourceContext=None, comment='', isArchived=False, isUnread=False,
                                 isPinned=False, sortOrder=now+index, createdWithAgent='codex',
                                 lastActivityAt=0, createdAt=now, updatedAt=now))
            package.update({'bot.json': pretty(manifest), 'CLAUDE.md': b'@AGENTS.md\n',
                            'AGENTS.md': template.replace('{name}', name).encode()})
            pending.append((home, package))
        print('Reviewed bot count:', len(pending))
        if not apply:
            return
        output.mkdir()
        with sqlite3.connect(db.as_uri() + '?mode=ro', uri=True) as source, \
                sqlite3.connect(output / 'profile-state.db') as backup:
            source.backup(backup)
            require(backup.execute('PRAGMA integrity_check').fetchone() == ('ok',), 'Backup failed')
        write(output / 'additions.json', pretty(bots[-len(pending):]))
        idle(profile)
        # Exclusive creates only. Incomplete homes stay unregistered for manual inspection.
        for home, package in pending:
            home.mkdir()
            for rel, raw in package.items():
                write(home / rel, raw)
                require((home / rel).read_bytes() == raw, 'Write verification failed')
            for sub in ('skills', 'memory'):
                (home / sub).mkdir(exist_ok=True)
            for sub in ('.agents', '.claude'):
                (home / sub).mkdir()
                link = home / sub / 'skills'
                import _winapi
                _winapi.CreateJunction(str(home / 'skills'), str(link))
                require(link.is_junction() and link.resolve() == home / 'skills', 'Invalid skill junction')
        idle(profile)
        register(con, bots, homes, now)
        require(con.execute('PRAGMA integrity_check').fetchone() == ('ok',), 'Integrity check failed')
        con.commit()
        print('Import committed')
    finally:
        con.close()


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('manifest', type=Path)
    parser.add_argument('backup', type=Path)
    parser.add_argument('--apply', metavar='REVIEWED_SHA256')
    args = parser.parse_args()
    raw = args.manifest.read_bytes()
    print('Manifest SHA-256:', sha(raw))
    require(not args.apply or args.apply == sha(raw), 'Manifest changed')
    kernel = ctypes.WinDLL('kernel32', use_last_error=True)
    kernel.CreateMutexW.argtypes = (ctypes.c_void_p, wintypes.BOOL, wintypes.LPCWSTR)
    kernel.CreateMutexW.restype = kernel.OpenProcess.restype = wintypes.HANDLE
    kernel.CloseHandle.argtypes = (wintypes.HANDLE,)
    gate = kernel.CreateMutexW(None, True, r'Local\OrcaTeamsDesktopHandoff')
    require(gate and ctypes.get_last_error() != 183, 'Another launch or import is in progress')
    try:
        install(args.manifest.absolute().parent, json.loads(raw), args.backup.absolute(), bool(args.apply))
    finally:
        kernel.ReleaseMutex(wintypes.HANDLE(gate))
        kernel.CloseHandle(gate)
