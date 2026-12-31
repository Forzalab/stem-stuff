"""Lease supervisor smoke tests: real local serve.py subprocesses with tiny SERVE_LEASE_* overrides."""
import os, shutil, signal, socket, subprocess, sys, tempfile, threading, time, unittest, unittest.mock, urllib.request
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SERVE, SCRATCH = os.path.join(ROOT, "server", "http_server", "serve.py"), os.environ.get("OC_SCRATCH_DIR") or os.path.join(ROOT, ".scratch")
def free_port():
    with socket.socket() as s: s.bind(("127.0.0.1", 0)); return s.getsockname()[1]
def children(pid):
    try:
        with open(f"/proc/{pid}/task/{pid}/children") as f: return [int(x) for x in f.read().split()]
    except OSError: return []
def gone(pid):
    """Ended: no /proc entry, or a zombie. One read, no exists() first: the process can go at any moment, also during the read."""
    try:
        with open(f"/proc/{pid}/stat") as f: return f.read().rpartition(")")[2].split()[0] == "Z"
    except OSError: return True
def wait_for(fn, timeout=5):
    end = time.time() + timeout
    while time.time() < end:
        v = fn()
        if v: return v
        time.sleep(0.02)
    return fn()
def http_status(port):
    try:
        with urllib.request.urlopen(f"http://127.0.0.1:{port}/", timeout=1) as r: return r.status
    except OSError: return None
class Lease(unittest.TestCase):
    def setUp(self):
        os.makedirs(SCRATCH, exist_ok=True); self.tmp = tempfile.mkdtemp(prefix="serve-lease-", dir=SCRATCH)
        self.dir = os.path.join(self.tmp, "run"); os.mkdir(self.dir); self.procs, self.handles, self.port = [], [], free_port()
    def tearDown(self):
        for p in self.procs:
            if p.poll() is None:
                p.terminate()
                try: p.wait(timeout=5)
                except subprocess.TimeoutExpired: p.kill(); p.wait()
        for f in self.handles: f.close()
        shutil.rmtree(self.tmp, ignore_errors=True)
    def env(self, **kw):
        e = {k: v for k, v in os.environ.items() if not k.startswith("SERVE_LEASE")}
        e.update({"PYTHONDONTWRITEBYTECODE": "1", "SERVE_LEASE_DIR": self.dir}); e.update({k: str(v) for k, v in kw.items()})
        return e
    def spawn(self, args, env=None):
        err = os.path.join(self.tmp, f"err{len(self.procs)}"); f = open(err, "w"); self.handles.append(f)
        p = subprocess.Popen([sys.executable, SERVE, *[str(a) for a in args]], cwd=ROOT, env=self.env(**(env or {})),
                             stdout=subprocess.DEVNULL, stderr=f, stdin=subprocess.DEVNULL)
        self.procs.append(p); return p, err
    def read(self, path):
        try:
            with open(path, errors="replace") as f: return f.read()
        except OSError: return ""
    def up(self, port=None, timeout=5): return wait_for(lambda: http_status(port or self.port) == 200, timeout)
    def child_of(self, p, err):
        kids = wait_for(lambda: children(p.pid), timeout=3); self.assertTrue(kids, self.read(err)); return kids[0]
    def kill_own(self, pid, sig):
        self.assertIn(os.path.realpath(os.readlink(f"/proc/{pid}/cwd")), {os.path.realpath(ROOT), os.path.realpath(self.dir)})
        os.kill(pid, sig)
    def lease_path(self, port=None): return os.path.join(self.dir, str(port or self.port))
    def lease_expires(self, port=None):
        lines = self.read(self.lease_path(port)).splitlines(); self.assertEqual(len(lines), 1); self.assertTrue(lines[0].startswith("expires="))
        return float(lines[0].split("=", 1)[1])
    def test_supervisor_sigkill_takes_child_down(self):
        """kill -9 on the pid you started (= supervisor) must not leave the real server as a new orphan (Dec 19 leak)."""
        p, err = self.spawn([self.port], dict(SERVE_LEASE_TEST_SEC=30, SERVE_LEASE_POLL=0.05))
        self.assertTrue(self.up()); kid = self.child_of(p, err)
        self.kill_own(p.pid, signal.SIGKILL); p.wait(timeout=5)
        self.assertTrue(wait_for(lambda: gone(kid), 5), "child outlived a SIGKILLed supervisor")
    def test_start_line_http_touch_and_sigint_cleanup(self):
        p, err = self.spawn([self.port], dict(SERVE_LEASE_TEST_SEC=0.8, SERVE_LEASE_POLL=0.02, SERVE_LEASE_CRASH_SEC=0.05, SERVE_LEASE_DIALOG_SEC=0.5))
        self.assertTrue(self.up()); lease = self.lease_path()
        line = wait_for(lambda: next((l for l in self.read(err).splitlines() if l.startswith("serve.py :")), None), 2)
        self.assertTrue(line.startswith(f"serve.py :{self.port} expires ")); self.assertRegex(line, r"expires \d\d:\d\d ")
        self.assertIn(f" (0.8s). Renew: touch {lease}", line)
        e1 = self.lease_expires(); self.assertAlmostEqual(e1 - time.time(), 0.8, delta=0.35)
        time.sleep(0.15); os.utime(lease, None); self.assertTrue(wait_for(lambda: self.lease_expires() > e1 + 0.1, 2))
        time.sleep(max(0, e1 - time.time() + 0.1)); self.assertTrue(self.up())   # renewal survived old expiry
        child = self.child_of(p, err); self.kill_own(p.pid, signal.SIGINT); p.wait(timeout=5); self.assertIn(p.returncode, (0, 130))
        for suf in ("", ".lock"): self.assertFalse(os.path.exists(lease + suf), suf)
        self.assertFalse(os.path.exists(f"/proc/{child}"))
    def test_expiry_dialog_no_accept_cleans_tree_and_files(self):
        p, err = self.spawn([self.port], dict(SERVE_LEASE_TEST_SEC=0.5, SERVE_LEASE_CRASH_SEC=0.1, SERVE_LEASE_POLL=0.03, SERVE_LEASE_DIALOG_SEC=0.5))
        self.assertTrue(self.up()); child = self.child_of(p, err); dialog, accept = self.lease_path() + ".dialog", self.lease_path() + ".accept"
        self.assertTrue(wait_for(lambda: os.path.exists(dialog), 3)); self.assertIn(f"accept: touch {accept} within 15 min", self.read(dialog))
        self.assertIn("lease expired", self.read(err)); self.assertTrue(wait_for(lambda: not os.path.exists(dialog), 3))
        self.assertEqual(p.wait(timeout=5), 0)
        for suf in ("", ".dialog", ".accept", ".lock"): self.assertFalse(os.path.exists(self.lease_path() + suf), suf)
        self.assertFalse(os.path.exists(f"/proc/{child}"))
    def test_accept_restarts_same_port_with_fresh_lease(self):
        p, err = self.spawn([self.port], dict(SERVE_LEASE_TEST_SEC=0.7, SERVE_LEASE_CRASH_SEC=0.1, SERVE_LEASE_POLL=0.03, SERVE_LEASE_DIALOG_SEC=3))
        self.assertTrue(self.up()); c1 = self.child_of(p, err); dialog, accept = self.lease_path() + ".dialog", self.lease_path() + ".accept"
        self.assertTrue(wait_for(lambda: os.path.exists(dialog), 3)); open(accept, "w").close()
        self.assertTrue(wait_for(lambda: not os.path.exists(dialog), 2))
        c2 = wait_for(lambda: next((c for c in children(p.pid) if c != c1), None), 3); self.assertTrue(c2)
        self.assertTrue(self.up()); self.assertFalse(os.path.exists(accept)); self.assertGreater(self.lease_expires(), time.time())
        self.assertGreaterEqual(self.read(err).count(f"serve.py :{self.port} expires "), 2)
        self.kill_own(p.pid, signal.SIGTERM); p.wait(timeout=5)
        for suf in ("", ".dialog", ".accept", ".lock"): self.assertFalse(os.path.exists(self.lease_path() + suf), suf)
        self.assertFalse(os.path.exists(f"/proc/{c2}"))
    def test_child_killed_in_crash_window_no_dialog_logger_notice(self):
        bindir, log = os.path.join(self.tmp, "bin"), os.path.join(self.tmp, "journal.log"); os.mkdir(bindir); logger = os.path.join(bindir, "logger")
        with open(logger, "w") as f: f.write(f"#!/bin/sh\nprintf '%s\\n' \"$*\" >> '{log}'\n")
        os.chmod(logger, 0o755)
        env = dict(SERVE_LEASE_TEST_SEC=30, SERVE_LEASE_CRASH_SEC=5, SERVE_LEASE_POLL=0.03, SERVE_LEASE_DIALOG_SEC=0.5, PATH=bindir + ":" + os.environ.get("PATH", ""))
        p, err = self.spawn([self.port], env); self.assertTrue(self.up()); child = self.child_of(p, err)
        self.kill_own(child, signal.SIGKILL); self.assertTrue(wait_for(lambda: p.poll() is not None, 3))
        self.assertEqual(p.returncode, 128 + signal.SIGKILL); self.assertFalse(os.path.exists(self.lease_path() + ".dialog"))
        self.assertNotIn("crashed on start", self.read(err)); self.assertTrue(wait_for(lambda: "crashed on start" in self.read(log), 2))
        self.assertIn("-t serve-lease", self.read(log)); self.assertEqual(os.listdir(self.dir), [])
    def test_fourth_accept_refused_after_three_restarts(self):
        p, err = self.spawn([self.port], dict(SERVE_LEASE_TEST_SEC=0.45, SERVE_LEASE_CRASH_SEC=0.08, SERVE_LEASE_POLL=0.02, SERVE_LEASE_DIALOG_SEC=2))
        self.assertTrue(self.up()); dialog, accept = self.lease_path() + ".dialog", self.lease_path() + ".accept"; cid = self.child_of(p, err)
        for n in range(3):
            self.assertTrue(wait_for(lambda: os.path.exists(dialog), 3), f"dialog {n}"); open(accept, "w").close()
            self.assertTrue(wait_for(lambda: not os.path.exists(dialog), 2))
            new = wait_for(lambda: next((c for c in children(p.pid) if c != cid), None), 3); self.assertTrue(new); cid = new
        open(accept, "w").close(); self.assertTrue(wait_for(lambda: p.poll() is not None, 4)); self.assertEqual(p.returncode, 0)
        self.assertFalse(os.path.exists(dialog))
        for suf in ("", ".dialog", ".accept", ".lock"): self.assertFalse(os.path.exists(self.lease_path() + suf), suf)
        self.assertFalse(os.path.exists(f"/proc/{cid}"))
        self.assertEqual(self.read(err).count(f"serve.py :{self.port} expires "), 4); self.assertIn("restart limit", self.read(err))
    def test_serve_lease_zero_and_import_no_fork(self):
        p, err = self.spawn([self.port], dict(SERVE_LEASE=0)); self.assertTrue(self.up())
        self.assertEqual(children(p.pid), []); self.assertEqual(os.listdir(self.dir), []); self.assertNotIn(f"serve.py :{self.port} expires ", self.read(err))
        code = "import os, sys; sys.path.insert(0, 'server/http_server'); import serve; print(len(open(f'/proc/{os.getpid()}/task/{os.getpid()}/children').read().split()), serve.MAIN)"
        r = subprocess.run([sys.executable, "-c", code], cwd=ROOT, env=self.env(SERVE_LEASE_TEST_SEC=30), capture_output=True, text=True, timeout=15)
        self.assertEqual((r.returncode, r.stdout.strip()), (0, "0 False"), r.stderr); self.assertEqual(os.listdir(self.dir), [])
    def test_lock_busy_second_supervisor_refused_lease_untouched(self):
        env = dict(SERVE_LEASE_TEST_SEC=30, SERVE_LEASE_CRASH_SEC=1, SERVE_LEASE_POLL=0.1); p, _ = self.spawn([self.port], env); self.assertTrue(self.up())
        before, mtime = self.read(self.lease_path()), os.stat(self.lease_path()).st_mtime_ns
        q, qerr = self.spawn([self.port], env); q.wait(timeout=5); text = self.read(qerr)
        self.assertEqual(q.returncode, 1); self.assertIn(f"serve.py: port {self.port} already supervised by pid {p.pid}", text)
        self.assertEqual(text.strip().splitlines()[-1], f"serve.py: port {self.port} is already in use")
        self.assertEqual((self.read(self.lease_path()), os.stat(self.lease_path()).st_mtime_ns), (before, mtime)); self.assertTrue(self.up())
    def _lease_mod(self):
        p = os.path.join(ROOT, "server", "http_server")
        if p not in sys.path: sys.path.insert(0, p)
        import serve_lease
        return serve_lease
    def test_lease_flag_range_placement_and_label(self):
        for bad in ("10m", "9h", "2.5h", "wat"):
            r = subprocess.run([sys.executable, SERVE, str(self.port), "--lease", bad], cwd=ROOT, env=self.env(), capture_output=True, text=True, timeout=10)
            self.assertEqual(r.returncode, 2, bad); self.assertIn("--lease", r.stderr)
        for extra, port, label, secs in ((["--lease", "90m"], free_port(), "90m", 5400), (["--lease", "30m"], free_port(), "30m", 1800)):
            for order in (0, 1):
                p, err = self.spawn(([port] + extra) if order == 0 else (extra + [port])); self.assertTrue(self.up(port), self.read(err))
                line = wait_for(lambda: next((l for l in self.read(err).splitlines() if l.startswith("serve.py :")), None), 2)
                self.assertIn(f" ({label}). Renew: touch ", line); self.assertAlmostEqual(self.lease_expires(port) - time.time(), secs, delta=30)
                self.kill_own(p.pid, signal.SIGTERM); p.wait(timeout=5); self.assertFalse(os.path.exists(self.lease_path(port)))
    def test_write_lease_atomic_under_concurrent_reader(self):
        mod = self._lease_mod(); path = os.path.join(self.dir, "lease")
        self.assertIsNotNone(mod._write_lease(path, 7200.0))
        bad, stop = [], threading.Event()
        def reader():
            while not stop.is_set():
                try:
                    with open(path) as f: text = f.read()
                except OSError as e:
                    bad.append(f"read failed: {e!r}"); return
                lines = text.splitlines()
                if len(lines) != 1 or not lines[0].startswith("expires="):
                    bad.append(f"empty/partial read: {text!r}"); return
                try: float(lines[0].split("=", 1)[1])
                except ValueError:
                    bad.append(f"bad expires value: {text!r}"); return
        t = threading.Thread(target=reader); t.start(); writes = 0
        try:
            end = time.time() + 0.2
            while time.time() < end and not bad:
                self.assertIsNotNone(mod._write_lease(path, 7200.0 + writes)); writes += 1
        finally:
            stop.set(); t.join(timeout=5)
        self.assertFalse(bad, f"bad lease read after {writes} writes: {bad[0] if bad else ''}")
        self.assertEqual(os.listdir(self.dir), ["lease"])
        self.assertEqual(mod._write_lease(path, 7200.0), os.stat(path).st_mtime_ns)
    def test_write_lease_mtime_mode_and_temp_cleanup_on_failure(self):
        mod = self._lease_mod(); path = os.path.join(self.dir, "lease")
        mt = mod._write_lease(path, 123.5)
        self.assertIsInstance(mt, int); self.assertEqual(mt, os.stat(path).st_mtime_ns)
        self.assertEqual(os.listdir(self.dir), ["lease"])
        os.chmod(path, 0o640)
        self.assertIsNotNone(mod._write_lease(path, 456.5))
        self.assertEqual(os.stat(path).st_mode & 0o777, 0o640)
        self.assertEqual(self.read(path), "expires=456.500000\n")
        with unittest.mock.patch.object(mod.os, "replace", side_effect=OSError("injected replace failure")):
            self.assertIsNone(mod._write_lease(path, 789.5))
        self.assertEqual(self.read(path), "expires=456.500000\n")
        self.assertEqual(os.listdir(self.dir), ["lease"])
    def test_notify_dialog_atomic_under_concurrent_reader(self):
        mod = self._lease_mod(); path = os.path.join(self.dir, "x.dialog")
        with unittest.mock.patch.object(mod.shutil, "which", return_value=None):
            mod.notify("serve.py :1 lease expired", dialog=path, stderr=False)
            bad, stop = [], threading.Event()
            def reader():
                while not stop.is_set():
                    try:
                        with open(path) as f: text = f.read()
                    except OSError as e:
                        bad.append(f"read failed: {e!r}"); return
                    if text != "serve.py :1 lease expired\n":
                        bad.append(f"empty/partial dialog: {text!r}"); return
            t = threading.Thread(target=reader); t.start()
            try:
                end = time.time() + 0.2
                while time.time() < end and not bad:
                    mod.notify("serve.py :1 lease expired", dialog=path, stderr=False)
            finally:
                stop.set(); t.join(timeout=5)
        self.assertFalse(bad, f"bad dialog read after notify loop: {bad[0] if bad else ''}")
        self.assertEqual(os.listdir(self.dir), ["x.dialog"])
    def _warns(self, err, port=None):
        return [l for l in self.read(err).splitlines() if l.startswith(f"serve.py :{port or self.port} stops at ")]
    def test_warning_before_expiry_while_http_ok(self):
        p, err = self.spawn([self.port], dict(SERVE_LEASE_TEST_SEC=2.4, SERVE_LEASE_WARN_SEC=0.3, SERVE_LEASE_POLL=0.02,
                                              SERVE_LEASE_CRASH_SEC=0.05, SERVE_LEASE_DIALOG_SEC=0.2))
        self.assertTrue(self.up()); lease = self.lease_path()
        line = wait_for(lambda: next(iter(self._warns(err)), None), 3)
        self.assertTrue(line, self.read(err))
        self.assertEqual(http_status(self.port), 200)
        self.assertNotIn("lease expired", self.read(err))
        self.assertTrue(line.startswith(f"serve.py :{self.port} stops at "))
        self.assertTrue(line.endswith(f" (in 1 min). Keep it: touch {lease}. Not needed: do nothing."))
        self.assertRegex(line[len(f"serve.py :{self.port} stops at "):].split(" (in ")[0], r"^\d\d:\d\d$")
        left = self.lease_expires() - time.time()
        self.assertLessEqual(left, 0.38); self.assertGreater(left, 0)
    def test_touch_after_warning_new_period_warns_again_once(self):
        p, err = self.spawn([self.port], dict(SERVE_LEASE_TEST_SEC=2.0, SERVE_LEASE_WARN_SEC=99, SERVE_LEASE_POLL=0.02,
                                              SERVE_LEASE_CRASH_SEC=0.05, SERVE_LEASE_DIALOG_SEC=0.2))
        self.assertTrue(self.up()); lease = self.lease_path()
        self.assertTrue(wait_for(lambda: len(self._warns(err)) == 1, 3), self.read(err))
        old = self.lease_expires()
        self.assertLessEqual(old - time.time(), 0.6)
        time.sleep(0.1); self.assertEqual(len(self._warns(err)), 1)
        os.utime(lease, None)
        self.assertTrue(wait_for(lambda: self.lease_expires() > old + 0.5, 2))
        time.sleep(max(0, old - time.time() + 0.12))
        self.assertGreater(time.time(), old); self.assertEqual(http_status(self.port), 200)
        self.assertTrue(wait_for(lambda: len(self._warns(err)) == 2, 3), self.read(err))
        self.assertEqual(len(self._warns(err)), 2)
        time.sleep(0.1); self.assertEqual(len(self._warns(err)), 2)
    def test_notify_cmd_gets_warning_text_as_one_argument(self):
        rec, out = os.path.join(self.tmp, "rec.py"), os.path.join(self.tmp, "args")
        with open(rec, "w") as f: f.write("import sys\nif 'stops at' in sys.argv[-1]: open(sys.argv[1], 'w').write('\\n'.join(sys.argv[2:]))\n")
        cmd = f'{sys.executable} {rec} {out} "two words" a;b'
        p, err = self.spawn([self.port], dict(SERVE_LEASE_TEST_SEC=2.0, SERVE_LEASE_WARN_SEC=0.4, SERVE_LEASE_POLL=0.02,
                                              SERVE_LEASE_CRASH_SEC=0.05, SERVE_LEASE_DIALOG_SEC=0.2, SERVE_LEASE_NOTIFY_CMD=cmd))
        self.assertTrue(self.up())
        line = wait_for(lambda: next(iter(self._warns(err)), None), 3)
        self.assertTrue(line, self.read(err))
        self.assertIn(" (in 1 min). Keep it: touch ", line)
        self.assertTrue(wait_for(lambda: self.read(out).split("\n") == ["two words", "a;b", line], 2), repr(self.read(out)))
    def test_notify_cmd_missing_failing_hanging_keep_lease_cycle(self):
        missing = os.path.join(self.tmp, "no-such-cmd")
        failing = f"{sys.executable} -c 'import sys; sys.exit(7)'"
        for name, cmd in (("missing", missing), ("failing", failing)):
            with self.subTest(name):
                port = free_port()
                p, err = self.spawn([port], dict(SERVE_LEASE_TEST_SEC=0.6, SERVE_LEASE_POLL=0.02, SERVE_LEASE_CRASH_SEC=0.05,
                                                SERVE_LEASE_DIALOG_SEC=0.05, SERVE_LEASE_NOTIFY_CMD=cmd))
                self.assertTrue(self.up(port))
                self.assertEqual(p.wait(timeout=5), 0, self.read(err))
                text = self.read(err)
                self.assertTrue(self._warns(err, port), text); self.assertIn("lease expired", text)
        hang, mark = os.path.join(self.tmp, "hang.py"), os.path.join(self.tmp, "mark")
        with open(hang, "w") as f:
            f.write("import sys, time\nif 'stops at' in sys.argv[-1]:\n    open(sys.argv[1], 'w').write('x')\n    time.sleep(30)\n")
        port = free_port()
        p, err = self.spawn([port], dict(SERVE_LEASE_TEST_SEC=0.6, SERVE_LEASE_POLL=0.02, SERVE_LEASE_CRASH_SEC=0.05,
                                        SERVE_LEASE_DIALOG_SEC=0.05, SERVE_LEASE_NOTIFY_CMD=f"{sys.executable} {hang} {mark}"))
        self.assertTrue(self.up(port))
        self.assertTrue(wait_for(lambda: os.path.exists(mark), 2), self.read(err))
        self.assertEqual(http_status(port), 200); t0 = time.time()
        self.assertTrue(wait_for(lambda: "lease expired" in self.read(err), 8), self.read(err))
        elapsed = time.time() - t0; self.assertGreater(elapsed, 3.5); self.assertLess(elapsed, 7.5)
        self.assertEqual(p.wait(timeout=5), 0, self.read(err))
    def test_warn_sec_default_and_disable(self):
        for val in ("", "not-a-number"):
            with self.subTest(val=val):
                port = free_port()
                p, err = self.spawn([port], dict(SERVE_LEASE_TEST_SEC=0.8, SERVE_LEASE_WARN_SEC=val, SERVE_LEASE_POLL=0.02,
                                                 SERVE_LEASE_CRASH_SEC=0.05, SERVE_LEASE_DIALOG_SEC=0.05))
                self.assertTrue(self.up(port))
                self.assertTrue(wait_for(lambda: self._warns(err, port), 2), self.read(err))
        for val in ("0", "-5"):
            with self.subTest(val=val):
                port = free_port()
                p, err = self.spawn([port], dict(SERVE_LEASE_TEST_SEC=0.5, SERVE_LEASE_WARN_SEC=val, SERVE_LEASE_POLL=0.02,
                                                 SERVE_LEASE_CRASH_SEC=0.05, SERVE_LEASE_DIALOG_SEC=0.05))
                self.assertTrue(self.up(port))
                self.assertEqual(p.wait(timeout=5), 0, self.read(err))
                self.assertIn("lease expired", self.read(err)); self.assertEqual(self._warns(err, port), [])
    def _fail_env(self, lease, flag):
        site = os.path.join(self.tmp, "sitecustomize.py")
        with open(site, "w") as f:
            f.write("import os\n_o=os.replace\n"
                    "def replace(s,d):\n"
                    " if d==os.environ.get('LEASE_FAIL') and os.path.exists(os.environ.get('LEASE_FAIL_ON')): raise OSError(28,'disk full')\n"
                    " return _o(s,d)\nos.replace=replace\n")
        return dict(PYTHONPATH=self.tmp + os.pathsep + os.environ.get("PYTHONPATH", ""),
                    LEASE_FAIL=lease, LEASE_FAIL_ON=flag)
    def test_write_failure_touch_once_warns_and_stops(self):
        lease, flag = self.lease_path(), os.path.join(self.tmp, "fail")
        p, err = self.spawn([self.port], dict(self._fail_env(lease, flag), SERVE_LEASE_TEST_SEC=0.8, SERVE_LEASE_POLL=0.02,
                                                SERVE_LEASE_WARN_SEC=99, SERVE_LEASE_CRASH_SEC=0.05, SERVE_LEASE_DIALOG_SEC=0.2))
        self.assertTrue(self.up()); open(flag, "w").close(); time.sleep(0.1); os.utime(lease, None); touched = time.time()
        self.assertTrue(wait_for(lambda: p.poll() is not None, 2.2), self.read(err))
        elapsed = time.time() - touched; self.assertGreater(elapsed, 0.5); self.assertLess(elapsed, 1.15)
        self.assertEqual(p.returncode, 0); self.assertEqual(len(self._warns(err)), 1)
        failed = [l for l in self.read(err).splitlines() if "lease write failed" in l]
        self.assertEqual(len(failed), 1); self.assertIn(lease, failed[0]); self.assertNotIn("Traceback", self.read(err))
        self.assertNotIn(os.path.expanduser("~"), failed[0].replace(lease, ""))
    def test_write_failure_removed_lease_still_stops(self):
        lease, flag = self.lease_path(), os.path.join(self.tmp, "fail")
        p, err = self.spawn([self.port], dict(self._fail_env(lease, flag), SERVE_LEASE_TEST_SEC=0.8, SERVE_LEASE_POLL=0.02,
                                                SERVE_LEASE_WARN_SEC=99, SERVE_LEASE_CRASH_SEC=0.05, SERVE_LEASE_DIALOG_SEC=0.2))
        self.assertTrue(self.up()); open(flag, "w").close(); os.unlink(lease); removed = time.time()
        self.assertTrue(wait_for(lambda: p.poll() is not None, 2.2), self.read(err))
        elapsed = time.time() - removed; self.assertGreater(elapsed, 0.5); self.assertLess(elapsed, 1.15)
        self.assertEqual(p.returncode, 0); self.assertEqual(len(self._warns(err)), 1)
if __name__ == "__main__": unittest.main()
