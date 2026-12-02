"""Audit A6 (preview vs production keys): the preview namespace (PREVIEW_PREFIX, 1-day life; Tony Nov 23) must keep
agent / bench runs on a preview away from real students' tries. Slice 6: the hash store is the only path; a preview
reads and writes preview:t:<sid> (never t:<sid>), with the 1-day life.

Run: python3 -m unittest tests.test_audit_preview_blob -v"""
import json
import os
import sys
import tempfile
import unittest
from unittest import mock

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))  # tests/ (for paths)
import paths
sys.path.insert(0, paths.SERVER_DIR)
sys.argv = [sys.argv[0]]  # serve.py reads argv at import
os.environ.setdefault("STEM_TRIES", os.path.join(tempfile.mkdtemp(prefix="stem-tries-"), "tries.json"))
from http_server import serve  # noqa: E402
from test_kv_frugal import KV_URL, FakeKV, fake_sid, problem  # noqa: E402

CODE = "KVF_Q01"


class PreviewKeys(unittest.TestCase):
    def setUp(self):
        self.kv = FakeKV()
        banks = tempfile.mkdtemp(prefix="stem-pb-")
        with open(os.path.join(banks, "BANK_KVP.json"), "w") as f:
            json.dump({"v": serve.CUTOFF, "problems": [problem(1)]}, f)
        self.sid = fake_sid("preview")
        self.ps = [mock.patch.dict(os.environ, {"STEM_FRONT": "", "VERCEL_ENV": "preview"}), mock.patch.object(serve, "BANKS", banks),
                   mock.patch.object(serve, "KV", (KV_URL, "t")), mock.patch.object(serve.urllib.request, "urlopen", self.kv.urlopen)]
        for p in self.ps:
            p.start()

    def tearDown(self):
        for p in reversed(self.ps):
            p.stop()

    def check(self, answer):
        st, _, data = serve.dispatch("POST", "/check", "sid=" + self.sid, json.dumps({"code": CODE, "answer": answer}).encode())
        return json.loads(data)["verdict"]

    def test_a_preview_never_touches_the_production_hash(self):
        prod = {"KVF_Q01": json.dumps({"wrong": [1.0, 3.0], "done": False, "gen": 5}), "_gen": "5"}
        self.kv.db[serve.TRIES_KEY + self.sid] = dict(prod)                # the real student: locked out
        self.assertEqual(self.check("2"), "correct", "the preview read the production hash (locked) instead of its own")
        self.assertEqual(self.kv.db[serve.TRIES_KEY + self.sid], prod, "a preview wrote the production hash")
        self.assertIn(serve.PREVIEW_PREFIX + serve.TRIES_KEY + self.sid, self.kv.db)
        self.assertEqual(self.kv.expires.get(serve.PREVIEW_PREFIX + serve.TRIES_KEY + self.sid), serve.PREVIEW_LIFETIME)

    def test_prod_keeps_the_plain_key_and_its_life(self):
        with mock.patch.dict(os.environ, {"VERCEL_ENV": "production"}):
            self.check("5")
        self.assertIn(serve.TRIES_KEY + self.sid, self.kv.db)
        self.assertEqual(self.kv.expires.get(serve.TRIES_KEY + self.sid), serve.TRIES_LIFETIME)


if __name__ == "__main__":
    unittest.main()
