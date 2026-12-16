"""Import regression tests with synthetic files and an in-memory database."""
from pathlib import Path
import sqlite3
import sys
import tempfile
import unittest

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'scripts'))
import import_bots as imp


class ImportTest(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.base = Path(tmp.name).resolve()
        self.spec = {'files': {}}
        for name in ('SOUL.md', 'MEMORY.md', 'skills/a/SKILL.md'):
            self.add(name)

    def add(self, name, data=b'example'):
        imp.write(self.base / name, data)
        self.spec['files'][name] = imp.sha(data)

    def test_review(self):
        self.assertEqual(len(imp.reviewed(self.base, self.spec)), 3)
        (self.base / 'SOUL.md').write_bytes(b'changed')
        with self.assertRaises(ValueError):
            imp.reviewed(self.base, self.spec)

    def test_paths(self):
        for key in ('../unsafe', 'bot.json', 'skills/a/auth.json', 'skills/a/.env',
                    'skills/a/../b', 'skills/a/file:ads', 'skills/a/test.exe'):
            with self.subTest(key=key), self.assertRaises(ValueError):
                imp.reviewed(self.base, {'files': {**self.spec['files'], key: 'fake'}})

    def test_credentials(self):
        self.add('skills/a/reference.md', b'password = "abcdefghijklmno"')
        with self.assertRaises(ValueError):
            imp.reviewed(self.base, self.spec)

    def test_missing_entry(self):
        self.add('skills/b/reference.md')
        with self.assertRaises(ValueError):
            imp.reviewed(self.base, self.spec)

    def test_conflicting_name(self):
        names = {'example'}
        with self.assertRaises(ValueError):
            imp.check_name('Example', names)

    def test_state(self):
        con = sqlite3.connect(':memory:')
        self.addCleanup(con.close)
        con.executescript("""
        CREATE TABLE profile_state_documents(domain PRIMARY KEY, payload, domain_version,
                                             content_hash, revision, updated_at);
        CREATE TABLE profile_state_meta(key PRIMARY KEY, value);
        INSERT INTO profile_state_meta VALUES ('revision','7');
        """)
        for key in ('bots', 'folderWorkspaces', 'projects'):
            con.execute('INSERT INTO profile_state_documents VALUES (?,?,?,?,?,?)',
                        (key, '[]', 1, imp.sha(b'[]'), 7, 1))
        con.commit()
        with self.assertRaises(ValueError), con:
            con.execute("UPDATE profile_state_documents SET domain_version=2 WHERE domain='bots'")
            imp.register(con, [1], [2], 10)
        self.assertEqual(imp.rows(con, 'folderWorkspaces'), [])
        self.assertEqual(imp.rows(con, 'bots'), [])
        with con:
            imp.register(con, [1], [2], 11)
        self.assertEqual(imp.rows(con, 'bots'), [1])
        self.assertEqual(imp.rows(con, 'folderWorkspaces'), [2])
        self.assertEqual(imp.rows(con, 'projects'), [])
        self.assertEqual(con.execute('SELECT value FROM profile_state_meta').fetchone(), ('8',))


if __name__ == '__main__':
    unittest.main()
