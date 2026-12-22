"""Teams update protocol v1. Only application slots, never team data or the checkout."""
from pathlib import Path
import concurrent.futures, hashlib, io, json, os, re, shutil, struct, subprocess, sys, tarfile, tempfile, urllib.request

ROOT = Path(__file__).resolve().parents[1]
LOCAL = ROOT / '.local'
STATE = LOCAL / 'update-state.json'
BASE = '0.2.4'
REMOTE = 'https://github.com/Wasabi198/Orca-Teams.git'
API = 'https://api.github.com/repos/stablyai/orca/releases/latest'
VER = r'(?:0|[1-9][0-9]{0,3})\.(?:0|[1-9][0-9]{0,3})\.(?:0|[1-9][0-9]{0,3})'
ALLOWED = r'(?:scripts/[a-z][a-z_0-9]*\.py|src/[a-z][a-z0-9_-]*\.(?:mjs|css))'

def require(ok):
    if not ok: raise ValueError('invalid update')

def version(v):
    require(re.fullmatch(VER,v))
    return tuple(map(int,v.split('.')))

def slot(v):
    require(version(v)>=version(BASE))
    p = LOCAL/'desktop-v024' if v==BASE else LOCAL/'versions'/v/'desktop'
    require(p.resolve()==p and LOCAL.resolve()==LOCAL)
    return p

def read():
    if not STATE.exists(): return dict(active=BASE, previous=None, phase='stable')
    require(STATE.resolve()==STATE)
    d=json.loads(STATE.read_bytes())
    slot(d['active'])
    if d['previous']: slot(d['previous'])
    require(d['phase'] in ('pending','trying','stable','reverted'))
    return d

def save(d):
    with tempfile.NamedTemporaryFile(dir=LOCAL,delete=False) as stream:
        stream.write(json.dumps(d).encode())
        stream.flush()
        os.fsync(stream.fileno())
    path=Path(stream.name)
    try: path.replace(STATE)
    finally: path.unlink(missing_ok=True)

def valid(v):
    p=slot(v)
    for name in ('Orca.exe','resources/app.asar'):
        f=p/name
        if not f.is_file() or f.resolve()!=f:return False
    if v!=BASE:
        manifest=json.loads((p.parent/'verified.json').read_bytes())
        if manifest.get('version')!=v:return False
        for name,digest in manifest['files'].items():
            require(re.fullmatch(r'Orca\.exe|resources/app\.asar(?:\.unpacked/out/renderer/assets/[\w.-]+\.js)?',name))
            f=p/name
            if f.resolve()!=f or not f.is_file():return False
            with f.open('rb') as stream:
                if hashlib.file_digest(stream,'sha256').hexdigest()!=digest:return False
    return True

def select(launch):
    d=read()
    try: ok=d['phase']!='trying' and valid(d['active'])
    except Exception: ok=False
    if not ok:
        old=d['previous'] or BASE
        if not valid(old):old=BASE
        require(valid(old))
        d=dict(active=old,previous=None,phase='reverted')
        if launch:save(d)
    elif launch and d['phase']=='pending':
        d['phase']='trying'
        save(d)
    return str(slot(d['active']))

def ready(v):
    d=read()
    if d['active']==v and d['phase']=='trying':
        d['phase']='stable'
        save(d)

def restore(v):
    d=read()
    require(d['previous'] and valid(d['previous']) and v in (d['active'],d['previous']))
    save(dict(active=d['previous'],previous=None,phase='reverted'))

def cmd(args,cwd=ROOT,timeout=30):
    env=dict(os.environ,GIT_TERMINAL_PROMPT='0',GCM_INTERACTIVE='never',
             GIT_OPTIONAL_LOCKS='0',TEMP=str(LOCAL),TMP=str(LOCAL),PYTHONDONTWRITEBYTECODE='1')
    return subprocess.run(args,cwd=cwd,timeout=timeout,env=env,stdin=subprocess.DEVNULL,
        capture_output=True,check=True,creationflags=subprocess.CREATE_NO_WINDOW).stdout

def git(*args,cwd=ROOT,timeout=30):
    return cmd(['git','-c','core.hooksPath=NUL','-c','protocol.file.allow=never',*args],cwd,timeout)

def official():
    with urllib.request.urlopen(urllib.request.Request(API,headers={'User-Agent':'Orca-Teams'}),timeout=9) as res:
        tag=json.loads(res.read(256*1024))['tag_name'].removeprefix('v')
        version(tag)
        return tag

def installed():
    with (Path(os.environ['LOCALAPPDATA'])/'Programs/orca/resources/app.asar').open('rb') as stream:
        _,span,_,size=struct.unpack('<IIII',stream.read(16))
        require(size<64*1024**2)
        node=json.loads(stream.read(size))['files']['package.json']
        stream.seek(8+span+int(node['offset']))
        ver=json.loads(stream.read(node['size']))['version']
        version(ver)
        return ver

def saved_core(core):
    # A local pre-upgrade snapshot is usable only for this pinned adapter.
    if core!='1.4.310':return None
    path=ROOT/'.local/official-update-1.4.318/previous-1.4.310'
    src=path/'resources/app.asar'
    if src.is_file() and src.resolve()==src:
        with src.open('rb') as f:
            if hashlib.file_digest(f,'sha256').hexdigest()=='8f5bb4ba2229bc9bfa3eebf0443fe58a674c4c1e7f14a1be16b30bac1c792d67':
                return path
    return None

def tags():
    raw=git('ls-remote','--refs','--tags',REMOTE,'v*-preview',timeout=15).decode()
    return {v:oid for oid,v in re.findall(r'^([a-f0-9]{40})\s+refs/tags/v('+VER+r')-preview$',raw,re.M)}

def pack(folder,commit):
    require(re.fullmatch('[a-f0-9]{40}',commit))
    tar=git('archive','--format=tar',commit,'src','scripts',cwd=folder)
    require(len(tar)<=8*1024**2)
    files={}
    with tarfile.open(fileobj=io.BytesIO(tar),mode='r:') as ar:
        for m in ar:
            if not re.fullmatch(ALLOWED,m.name):continue
            require(m.isfile() and m.name not in files)
            files[m.name]=ar.extractfile(m).read()
    require('scripts/build.py' in files and 'src/panel.mjs' in files)
    digest=hashlib.sha256()
    for name,body in sorted(files.items()):
        digest.update(name.encode()+b'\0'+hashlib.sha256(body).digest())
    return digest.hexdigest(),files

def signature(message,sig=None):
    ps=Path(os.environ['SystemRoot'])/'System32/WindowsPowerShell/v1.0/powershell.exe'
    args=[str(ps),'-NoProfile','-NonInteractive','-WindowStyle','Hidden','-File',str(ROOT/'scripts/ReleaseKey.ps1'),'-Message',message]
    return cmd(args+(['-Sign'] if sig is None else ['-Signature',sig])).decode('ascii').strip()

def release(v,oid):
    version(v)
    require(re.fullmatch('[a-f0-9]{40}',oid))
    ref='refs/tags/v'+v+'-preview'
    with tempfile.TemporaryDirectory(dir=LOCAL) as tmp:
        git('init','--bare','--quiet',cwd=tmp)
        git('fetch','--no-tags','--no-recurse-submodules','--depth=1',REMOTE,ref+':'+ref,cwd=tmp,timeout=60)
        require(git('rev-parse',ref,cwd=tmp).decode().strip()==oid)
        raw=git('cat-file','tag',oid,cwd=tmp).decode()
        return verify(tmp,v,raw)

def verify(folder,v,raw):
    header,msg=raw.split('\n\n',1)
    data,sig=msg.strip().splitlines()
    protocol,tag,core,commit,digest=data.split()
    require(protocol=='teams-v1' and v==tag and header.startswith('object '+commit+'\ntype commit\ntag v'+v+'-preview\n'))
    version(core)
    require(re.fullmatch('[A-Za-z0-9+/]{512}',sig))
    signature(data,sig)
    actual,files=pack(folder,commit)
    require(actual==digest)
    return core,files

def safe(fn):
    try:return fn()
    except Exception:return None

def check(v):
    d=read()
    with concurrent.futures.ThreadPoolExecutor(max_workers=2) as pool:
        task=pool.submit(safe,official)
        refs=safe(tags)
        result=dict(official=task.result(),installed=safe(installed),latest=None,mode='offline',
                    previous=d['previous'],phase=d['phase'],active=d['active'])
    if d['active']!=v:
        return dict(result,mode='restart')
    if not refs:return result
    latest=max(refs,key=version)
    result.update(latest=latest,mode='current')
    if version(latest)<=version(v):return result
    bundle=safe(lambda:release(latest,refs[latest]))
    if not bundle:return dict(result,mode='unverified')
    core,_=bundle
    return dict(result,mode='available' if core==result['installed'] or saved_core(core) else 'incompatible',core=core,oid=refs[latest])

def install(v,target,oid):
    require(version(target)>version(v))
    d=read()
    require(d['active']==v and d['phase'] in ('stable','reverted') and valid(v))
    core,files=release(target,oid)
    backup=saved_core(core)
    require(backup or installed()==core)
    dest=slot(target).parent
    require(shutil.disk_usage(LOCAL).free>1500*1024**2)
    dest.parent.mkdir(exist_ok=True)
    with tempfile.TemporaryDirectory(dir=LOCAL) as tmp:
        folder=Path(tmp)
        for name,body in files.items():
            file=folder/name
            file.parent.mkdir(exist_ok=True)
            file.write_bytes(body)
        # Run only the signed adapter. Do not install launchers or execute repository hooks.
        run="""import build, pathlib, hashlib, json, sys
if sys.argv[3]:build.ORIGINAL=pathlib.Path(sys.argv[3])
build.APP=build.ROOT/'desktop'
build.assemble()
build.verify_install(build.APP)
names=['Orca.exe','resources/app.asar']+[(build.RENDER/n).as_posix() for n in (build.MAIN,build.ROW,build.SIDE)]
digests={n:hashlib.sha256((build.APP/n).read_bytes()).hexdigest() for n in names}
(build.ROOT/'verified.json').write_text(json.dumps(dict(version=sys.argv[1],oid=sys.argv[2],files=digests)))"""
        cmd([sys.executable,'-B','-c',run,target,oid,str(backup or '')],folder/'scripts',180)
        if dest.exists():
            require(json.loads((dest/'verified.json').read_bytes())==json.loads((folder/'verified.json').read_bytes()))
        else:
            # Publish both files together. A crash before rename leaves no partial slot.
            staged=folder/'verified'
            staged.mkdir()
            require(staged.resolve()==staged and (folder/'desktop').resolve()==folder/'desktop')
            (folder/'desktop').rename(staged/'desktop')
            (folder/'verified.json').rename(staged/'verified.json')
            require(dest.resolve()==dest and dest.parent==LOCAL/'versions')
            staged.rename(dest)
        require(valid(target) and read()==d)
        save(dict(active=target,previous=v,phase='pending'))

def main(args):
    require(LOCAL.resolve()==LOCAL)
    action,*args=args
    if action in ('launch','view'):
        print(select(action=='launch').encode('utf8').hex())
        return
    v,*args=args
    version(v)
    if action=='check':result=check(v)
    elif action=='ready':ready(v);result={}
    elif action=='restore':restore(v);result={}
    elif action=='install':install(v,*args);result={}
    else:raise ValueError('command')
    print(json.dumps(result))

if __name__=='__main__':main(sys.argv[1:])
