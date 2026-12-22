"""Version gate and pre-migration backup. Called under the desktop launch mutex."""
import hashlib,json,os,shutil,sqlite3,stat,struct,sys,tempfile,zipfile
from pathlib import Path

LOCAL=Path(__file__).resolve().parents[1]/'.local'
SKIP={'Cache','Code Cache','Crashpad','DawnGraphiteCache','DawnWebGPUCache','GPUCache','GPUPersistentCache',
      'GrShaderCache','ShaderCache','logs','daemon','.profile-state-access','backend-service','agent-session-runtimes'}

def version(app):
    with (app/'resources/app.asar').open('rb') as stream:
        _,span,_,size=struct.unpack('<IIII',stream.read(16))
        if size>64*1024**2:raise ValueError('header size')
        node=json.loads(stream.read(size))['files']['package.json']
        stream.seek(8+span+int(node['offset']))
        v=json.loads(stream.read(node['size']))['version']
        if len(v.split('.'))!=3 or not all(t.isdecimal() for t in v.split('.')):raise ValueError('version')
        return v

def snapshot(profile,folder,core):
    if not profile.is_dir() or profile.resolve()!=profile or folder.resolve()!=folder or folder.is_relative_to(profile):
        raise ValueError('profile path')
    ident=hashlib.sha256(str(profile).upper().encode()).hexdigest()[:16]
    final=folder/(ident+'-'+core+'.zip')
    if final.is_file():
        if final.resolve()!=final:raise ValueError('backup link')
        with zipfile.ZipFile(final) as z:
            if z.comment!=b'Orca Teams snapshot 1' or not z.namelist():raise ValueError('backup header')
        return final
    folder.mkdir(exist_ok=True)
    with tempfile.TemporaryDirectory(dir=folder) as tmp:
        part=Path(tmp)/'profile.zip'
        with zipfile.ZipFile(part,'x',compression=zipfile.ZIP_DEFLATED,compresslevel=1) as z:
            def onerror(exc):raise exc
            for cur,dirs,files in os.walk(profile,onerror=onerror):
                root=Path(cur)
                dirs[:]=[n for n in dirs if not (root==profile and n in SKIP)
                         and not (root/n).lstat().st_file_attributes & stat.FILE_ATTRIBUTE_REPARSE_POINT]
                for name in files:
                    f=root/name
                    attr=f.lstat()
                    if attr.st_file_attributes & stat.FILE_ATTRIBUTE_REPARSE_POINT or not stat.S_ISREG(attr.st_mode):continue
                    if root==profile and name.startswith('Singleton'):continue
                    if f.suffix in ('.db-wal','.db-shm','.db-journal') and f.with_suffix('.db').is_file():continue
                    if shutil.disk_usage(folder).free<256*1024**2:raise OSError('space')
                    arc=f.relative_to(profile).as_posix()
                    if f.suffix=='.db':
                        with f.open('rb') as fd: isdb=fd.read(16)==b'SQLite format 3\0'
                        if isdb:
                            copy=Path(tmp)/'db'
                            src=sqlite3.connect(f.as_uri()+'?mode=ro',uri=True,timeout=3)
                            dst=sqlite3.connect(copy)
                            try:
                                src.backup(dst)
                                if dst.execute('pragma quick_check').fetchone()!=('ok',):raise ValueError('database check')
                            finally:
                                dst.close();src.close()
                            z.write(copy,arc)
                            copy.unlink()
                            continue
                    z.write(f,arc)
            z.comment=b'Orca Teams snapshot 1'
        with zipfile.ZipFile(part) as z:
            if not z.namelist() or z.testzip() is not None:raise ValueError('archive check')
        part.rename(final)
    return final

def guard(profile,teams,stock,action):
    if LOCAL.resolve()!=LOCAL or (Path((LOCAL/'shared-profile.txt').read_text('utf-8-sig').strip())/'profile')!=profile:
        raise ValueError('unexpected binding')
    core=version(teams)
    if action in ('official','both') and version(stock)!=core:return 38
    if action not in ('official','teams','both'):raise ValueError('action')
    snapshot(profile,LOCAL/'profile-snapshots',core)
    return 0

if __name__=='__main__':
    try:rc=guard(*map(Path,sys.argv[1:4]),sys.argv[4])
    except Exception as exc:
        print('Backup check failed:',type(exc).__name__,getattr(exc,'winerror',None),file=sys.stderr)
        rc=39
    sys.exit(rc)
