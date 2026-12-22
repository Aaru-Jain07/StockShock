"""On a read-only deploy (Vercel) the database moves to a copy of the seed in the temp folder, and writes work there."""
import os
import subprocess
import sys
import tempfile
import unittest

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))

CODE = r"""
import os, sys
sys.path.insert(0, os.path.join(sys.argv[1], "backend"))
from stockshock import store, ledger
print(store._PATH)
ledger.hold("ro-test-1", "RO-1", 100, "hotel", "goa")
ledger.commit("RO-1")
print(ledger.verify()["ok"])
"""


class ReadOnlyDeploy(unittest.TestCase):
    def test_vercel_uses_a_temp_copy_and_writes_there(self):
        tmp = tempfile.mkdtemp()
        env = {k: v for k, v in os.environ.items() if k != "STOCKSHOCK_DB"}
        env.update(VERCEL="1", TMPDIR=tmp)
        seed = os.path.join(ROOT, "backend", "var", "stockshock.db")
        before = os.path.getmtime(seed)
        out = subprocess.run([sys.executable, "-c", CODE, ROOT], env=env, capture_output=True, text=True, timeout=120)
        self.assertEqual(out.returncode, 0, out.stderr)
        path, ok = out.stdout.split()[-2:]
        self.assertTrue(path.startswith(tmp), path)
        self.assertEqual(ok, "True")
        self.assertEqual(os.path.getmtime(seed), before, "the seed file must not be written to")


if __name__ == "__main__":
    unittest.main()
