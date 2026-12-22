"""Exercise the guard using only synthetic Windows data under the repo."""
from pathlib import Path
import sqlite3, sys, tempfile, zipfile
from unittest.mock import patch

root = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(root / "scripts"))
import shared_profile as guard

with tempfile.TemporaryDirectory(dir=root) as tmp:
    local = Path(tmp).resolve()
    data = local / "用户资料" / "profile"
    (data / "Cache").mkdir(parents=True)
    (data / "Cache" / "ignored").write_bytes(b"cache")
    (local / "shared-profile.txt").write_text(str(data.parent), encoding="utf-8-sig")
    folder = local / "profile-snapshots"
    db = sqlite3.connect(data / "sessions.db")
    try:
        db.execute("pragma journal_mode=wal")
        db.execute("create table messages(value)")
        db.execute("insert into messages values (1234)")
        db.commit()
        with patch.object(guard, "LOCAL", local), patch.object(guard, "version", side_effect=lambda app: app):
            assert guard.guard(data, "1.2.3", "1.2.4", "official") == 38
            assert not folder.exists()
            assert guard.guard(data, "1.2.3", "1.2.3", "both") == 0
            archive, = folder.glob("*.zip")
            first = archive.read_bytes()
            with zipfile.ZipFile(archive) as z:
                assert z.namelist() == ["sessions.db"] and z.testzip() is None
                z.extract("sessions.db", local)
            restore = sqlite3.connect(local / "sessions.db")
            try:
                assert restore.execute("select value from messages").fetchall() == [(1234,)]
            finally:
                restore.close()
            (data / "later").write_bytes(b"new")
            assert guard.guard(data, "1.2.3", "1.2.4", "teams") == 0
            assert archive.read_bytes() == first
            archive.write_bytes(b"broken")
            try:
                guard.guard(data, "1.2.3", "1.2.3", "both")
            except zipfile.BadZipFile:
                pass
            else:
                raise AssertionError("accepted invalid backup")
    finally:
        db.close()
print("PASS version gate, WAL restore, exclusions, snapshot reuse and broken ZIP")
