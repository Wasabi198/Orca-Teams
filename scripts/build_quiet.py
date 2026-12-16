"""Build Windows GUI launchers locally, keeping binaries and build files outside Git."""
from pathlib import Path
import hashlib, os, shutil, subprocess, tempfile

ROOT = Path(__file__).resolve().parents[1]
LOCAL = ROOT / '.local'
CSC = Path(os.environ['SystemRoot']) / 'Microsoft.NET/Framework64/v4.0.30319/csc.exe'
NAMES = ('Start-Teams.exe', 'Start-Official.exe', 'Start-Test.exe')


def compile_gui(source, output):
    subprocess.run([str(CSC), '/nologo', '/target:winexe', '/platform:x64',
                    '/codepage:65001', '/optimize+', '/reference:System.Web.Extensions.dll',
                    '/reference:System.Windows.Forms.dll', '/out:'+str(output), str(source)],
                   cwd=output.parent, env=dict(os.environ, TEMP=str(output.parent), TMP=str(output.parent)),
                   creationflags=subprocess.CREATE_NO_WINDOW, check=True)


def build():
    LOCAL.mkdir(exist_ok=True)
    if LOCAL.resolve() != LOCAL:
        raise RuntimeError('Unexpected build directory')
    marker = LOCAL / 'quiet-launcher.sha256'
    previous = marker.read_text(encoding='ascii').splitlines() if marker.is_file() else []
    for name in NAMES:
        path = ROOT / name
        if path.is_symlink() or (path.exists() and hashlib.sha256(path.read_bytes()).hexdigest() not in previous):
            raise RuntimeError('Refusing to replace unrecognized file '+name)
    with tempfile.TemporaryDirectory(dir=LOCAL) as tmp:
        output = Path(tmp) / NAMES[0]
        compile_gui(ROOT / 'scripts/QuietLauncher.cs', output)
        digest = hashlib.sha256(output.read_bytes()).hexdigest()
        marker.write_text('\n'.join(set(previous+[digest])), encoding='ascii')
        for name in NAMES:
            staged = Path(tmp) / ('new-'+name)
            shutil.copyfile(output, staged)
            staged.replace(ROOT / name)
        marker.write_text(digest, encoding='ascii')
    print('Built Windows GUI launchers:', ', '.join(NAMES))


if __name__=='__main__':
    build()
