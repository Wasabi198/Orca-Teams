"""Temporary application slots only. No real updater, profile, network or windows."""
from pathlib import Path
import sys, tempfile, hashlib, subprocess, json
from unittest.mock import patch
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/'scripts'))
import teams_update as u
import build

def rejects(callback):
    try:callback()
    except (ValueError,RuntimeError,subprocess.CalledProcessError):return
    raise AssertionError('accepted unsafe update')

def run():
    with tempfile.TemporaryDirectory(dir=u.LOCAL) as tmp:
        folder=Path(tmp).resolve()
        assert folder.parent==u.LOCAL
        with patch.multiple(u,LOCAL=folder,STATE=folder/'update-state.json',BASE='0.2.4'):
            old=u.slot(u.BASE)
            (old/'resources').mkdir(parents=True)
            (old/'Orca.exe').write_bytes(b'previous')
            (old/'resources/app.asar').write_bytes(b'backup')
            target='0.2.5'
            new=u.slot(target)
            oid='f'*40
            rejects(lambda:u.slot('../test'))
            with patch.object(u,'official',return_value='1.4.318'),patch.object(u,'tags',return_value={target:oid}):
                with patch.object(u,'release',return_value=('1.4.999',{})):
                    assert u.check(u.BASE)['mode']=='incompatible'
                    rejects(lambda:u.install(u.BASE,target,oid))
                with patch.object(u,'release',side_effect=ValueError('bad signature')):
                    assert u.check(u.BASE)['mode']=='unverified'
                with patch.object(u,'release',return_value=('1.4.318',{'scripts/build.py':b'raise ValueError("build failed")'})):
                    assert u.check(u.BASE)['mode']=='available'
                    rejects(lambda:u.install(u.BASE,target,oid))
                assert not u.STATE.exists()
            assert u.select(False)==str(old)
            if '--build' in sys.argv:
                files={p.relative_to(u.ROOT).as_posix():p.read_bytes()
                    for sub in ['scripts','src'] for p in (u.ROOT/sub).iterdir()
                    if u.re.fullmatch(u.ALLOWED,p.relative_to(u.ROOT).as_posix())}
                with patch.object(u,'release',return_value=('1.4.318',files)):
                    u.install(u.BASE,target,oid)
                assert build.verify_install(new)==build.build()
            else:
                (new/'resources').mkdir(parents=True)
                (new/'Orca.exe').write_bytes(b'new')
                (new/'resources/app.asar').write_bytes(b'new')
                (new.parent/'verified.json').write_text(json.dumps({'version':target,'files':{'Orca.exe':hashlib.sha256(b'new').hexdigest()}}))
                u.save(dict(active=target,previous=u.BASE,phase='pending'))
            pending=u.read()
            assert u.select(False)==str(new) and u.read()==pending
            assert u.select(True)==str(new) and u.read()['phase']=='trying'
            u.ready(u.BASE)
            assert u.select(True)==str(old) and u.read()['phase']=='reverted'
            u.save(pending)
            assert u.select(True)==str(new)
            u.ready(target)
            assert u.read()['phase']=='stable' and u.select(True)==str(new)
            u.restore(target)
            assert u.select(True)==str(old)
            u.save(pending)
            (new/'Orca.exe').write_bytes(b'corrupt')
            assert u.select(True)==str(old)
            assert (old/'resources/app.asar').read_bytes()==b'backup'
            assert (old/'Orca.exe').read_bytes()==b'previous'
    print('PASS version gates, failed build, integrity, pending, first launch failure, health, restore and retained slots')

if __name__=='__main__':run()
