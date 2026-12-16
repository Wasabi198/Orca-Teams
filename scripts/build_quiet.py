"""Build the Windows GUI launcher locally, keeping binaries and build files outside Git."""
from pathlib import Path
import hashlib, os, subprocess, tempfile

ROOT = Path(__file__).resolve().parents[1]
LOCAL = ROOT / '.local'
CSC = Path(os.environ['SystemRoot']) / 'Microsoft.NET/Framework64/v4.0.30319/csc.exe'
NAME = 'Start-Teams.exe'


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
    path = ROOT / NAME
    if path.is_symlink() or (path.exists() and hashlib.sha256(path.read_bytes()).hexdigest() not in previous):
        raise RuntimeError('Refusing to replace unrecognized file '+NAME)
    with tempfile.TemporaryDirectory(dir=LOCAL) as tmp:
        output = Path(tmp) / NAME
        compile_gui(ROOT / 'scripts/QuietLauncher.cs', output)
        digest = hashlib.sha256(output.read_bytes()).hexdigest()
        marker.write_text('\n'.join(set(previous+[digest])), encoding='ascii')
        output.replace(path)
        marker.write_text(digest, encoding='ascii')
    print('Built Windows GUI launcher:', NAME)


if __name__=='__main__':
    build()
