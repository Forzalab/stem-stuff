"""Lease supervisor for local `serve.py <port>` runs (TQ-E8F07C / TQ-EDB40E). serve.py's __main__ calls strip_args() before
PORT/BANK, then supervise() first; it forks once: the parent supervises (lock, lease, warning, expiry, dialog, restarts,
cleanup) and never returns; the child returns and runs serve.py unchanged. SERVE_LEASE=0 skips it; importers never call it.
Test env overrides: SERVE_LEASE_TEST_SEC, SERVE_LEASE_POLL, SERVE_LEASE_DIALOG_SEC, SERVE_LEASE_CRASH_SEC, SERVE_LEASE_DIR,
SERVE_LEASE_WARN_SEC (default 600 s, capped at lease/4; <=0 disables; empty/bad = default). SERVE_LEASE_NOTIFY_CMD: if set
and not blank, notify() also runs shlex.split(cmd) + [text] (no shell, timeout 5 s, stdin/stdout/stderr dropped, all errors
ignored; direct child only killed, so the command must not start long-lived children). Unset = leave notify() unchanged.
"""
import atexit, fcntl, math, os, re, shlex, shutil, signal, stat, subprocess, sys, threading, time, uuid
DEFAULT_LEASE, MIN_LEASE, MAX_LEASE, MAX_RESTARTS = 7200, 1800, 8 * 3600, 3
_lease_sec = None
def strip_args(argv):
    """Strip every `--lease <Nm|Nh>` from argv[1:] in place (30m..8h; stash seconds in _lease_sec); bad -> exit 2."""
    global _lease_sec
    _lease_sec, out, i = None, [argv[0]], 1
    while i < len(argv):
        if argv[i] != "--lease":
            out.append(argv[i]); i += 1; continue
        val = argv[i + 1] if i + 1 < len(argv) else None
        m = re.fullmatch(r"(\d+)([mh])", val or "")
        sec = int(m.group(1)) * (60 if m.group(2) == "m" else 3600) if m else 0
        if not (MIN_LEASE <= sec <= MAX_LEASE):
            sys.stderr.write(f"serve.py: --lease must be between 30m and 8h, got {val!r}\n"); sys.exit(2)
        _lease_sec, i = sec, i + 2
    argv[:] = out
def _usable(d, mode=0o700):
    try:
        if not os.path.isdir(d):
            os.makedirs(d, mode=mode)
            try: os.chmod(d, mode)
            except OSError: pass
        return os.access(d, os.W_OK | os.X_OK)
    except OSError: return False
def lease_dir():
    """Forced SERVE_LEASE_DIR, else /run/serve-lease (1777), else $XDG_RUNTIME_DIR/serve-lease, else /tmp/serve-lease-<uid>."""
    forced = os.environ.get("SERVE_LEASE_DIR")
    if forced:
        os.makedirs(forced, exist_ok=True); return forced
    xdg = os.environ.get("XDG_RUNTIME_DIR")
    for d, mode in (("/run/serve-lease", 0o1777), (os.path.join(xdg, "serve-lease") if xdg else None, 0o700),
                    (f"/tmp/serve-lease-{os.getuid()}", 0o700)):
        if d and _usable(d, mode): return d
    return f"/tmp/serve-lease-{os.getuid()}"
def _lock(path, port):
    """Exclusive flock for the supervisor's whole life; busy -> message + exit 1, never fork/touch the lease."""
    fd = os.open(path, os.O_RDWR | os.O_CREAT, 0o644)
    try: fcntl.flock(fd, fcntl.LOCK_EX | fcntl.LOCK_NB)
    except OSError:
        try: pid = os.pread(fd, 64, 0).decode(errors="replace").strip() or "?"
        except OSError: pid = "?"
        os.close(fd)
        sys.stderr.write(f"serve.py: port {port} already supervised by pid {pid}\nserve.py: port {port} is already in use\n")
        sys.exit(1)
    os.ftruncate(fd, 0); os.write(fd, f"{os.getpid()}\n".encode()); return fd
def notify(text, dialog=None, dialog_text=None, stderr=True):
    """Send one NOTICE: (a) stderr one line when stderr=True, (b) journal via `logger -t serve-lease <text>` if logger
    exists (errors ignored), (c) optional .dialog file (dialog_text or text). Seat mail can be added here later."""
    if stderr: sys.stderr.write(text + "\n"); sys.stderr.flush()
    exe = shutil.which("logger")
    if exe:
        try:
            subprocess.run([exe, "-t", "serve-lease", text], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL,
                           timeout=5, check=False)
        except (OSError, subprocess.SubprocessError): pass
    if dialog:
        body = dialog_text or text
        try:
            _atomic_write(dialog, body + ("" if body.endswith("\n") else "\n"))
        except OSError: pass
    raw = os.environ.get("SERVE_LEASE_NOTIFY_CMD")
    if raw and raw.strip():
        try:
            subprocess.run(shlex.split(raw) + [text], stdin=subprocess.DEVNULL, stdout=subprocess.DEVNULL,
                           stderr=subprocess.DEVNULL, timeout=5, check=False)
        except Exception: pass  # noqa: BLE001 (missing cmd, bad quotes, non-zero, timeout: all ignored)
def _atomic_write(path, text):
    """Write via a unique temp file in the same dir, then os.replace; never leaves a temp file on error.
    Existing mode is kept (new files get open's 0o666 & ~umask); default encoding/newline translation as before."""
    tmp = os.path.join(os.path.dirname(path) or ".",
                       f".{os.path.basename(path)}.{os.getpid()}.{threading.get_ident()}.{uuid.uuid4().hex}.tmp")
    try:
        try: mode = stat.S_IMODE(os.stat(path).st_mode)
        except OSError: mode = None
        fd = os.open(tmp, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o666)
        try:
            with os.fdopen(fd, "w") as f:
                fd = None
                f.write(text)
        finally:
            if fd is not None:
                try: os.close(fd)
                except OSError: pass
        if mode is not None: os.chmod(tmp, mode)
        os.replace(tmp, path)
    finally:
        try: os.unlink(tmp)
        except OSError: pass
def _write_lease(path, expires):
    try:
        _atomic_write(path, f"expires={expires:.6f}\n")
        return os.stat(path).st_mtime_ns
    except OSError: return None
def _warn_lease_write(port, lease_path):
    sys.stderr.write(f"serve.py :{port} lease write failed: {lease_path}\n"); sys.stderr.flush()
def _unlink(*paths):
    for p in paths:
        try: os.unlink(p)
        except OSError: pass
def _fenv(name, default):
    try: return float(os.environ.get(name) or default)
    except ValueError: return default
def _term(pid):
    try: os.kill(pid, signal.SIGTERM)
    except OSError: pass
def _wait_dead(pid, grace):
    end = time.time() + grace
    while time.time() < end:
        try: got = os.waitpid(pid, os.WNOHANG)
        except ChildProcessError: return 0
        if got[0]: return got[1]
        time.sleep(0.02)
    try: os.kill(pid, signal.SIGKILL)
    except OSError: pass
    try: return os.waitpid(pid, 0)[1]
    except ChildProcessError: return 0
def _monitor(pid, lease_path, expires, mtime_ns, lease, poll, port, warn):
    """Watch child: reap/return (status, expired); poll lease mtime/expiry; pre-warn once/period; expiry -> SIGTERM then SIGKILL after 10s."""
    next_poll, warned = time.time() + poll, False
    while True:
        got = os.waitpid(pid, os.WNOHANG)
        if got[0]: return got[1], False
        now = time.time()
        if now >= next_poll:
            next_poll = now + poll
            try: mt = os.stat(lease_path).st_mtime_ns
            except OSError: mt = None
            if mt != mtime_ns:
                expires = time.time() + lease; warned = False
                written = _write_lease(lease_path, expires)
                if written is None:
                    mtime_ns = mt; _warn_lease_write(port, lease_path)
                else: mtime_ns = written
            now = time.time()
            if now > expires: _term(pid); return _wait_dead(pid, 10), True
            if warn > 0 and not warned and expires - now <= warn:
                warned = True
                notify(f"serve.py :{port} stops at {time.strftime('%H:%M', time.localtime(expires))} "
                       f"(in {max(1, math.ceil((expires - now) / 60))} min). Keep it: touch {lease_path}. Not needed: do nothing.")
        time.sleep(min(max(poll, 0.02), 0.2))
def _wait_accept(path, dialog_sec, poll):
    end, step = time.time() + dialog_sec, min(max(poll, 0.02), 0.2)
    while time.time() < end:
        if os.path.exists(path): return True
        time.sleep(min(step, max(0, end - time.time())))
    return os.path.exists(path)
def _exit_code(status):
    return os.WEXITSTATUS(status) if os.WIFEXITED(status) else (128 + os.WTERMSIG(status) if os.WIFSIGNALED(status) else 1)
def _die_with_parent(sup):
    """Linux: SIGTERM this child when the supervisor dies, even by SIGKILL (no new orphan, Dec 19 leak). No-op elsewhere."""
    try:
        import ctypes
        ctypes.CDLL(None, use_errno=True).prctl(1, signal.SIGTERM)   # 1 = PR_SET_PDEATHSIG
    except Exception:  # noqa: BLE001 (non-Linux / no libc)
        return
    if os.getppid() != sup:   # supervisor already gone before prctl took effect
        os._exit(0)


def supervise():
    """Fork once: supervisor parent never returns; child returns and runs serve.py's startup code unchanged."""
    if os.environ.get("SERVE_LEASE") == "0": return
    port = int(sys.argv[1]) if len(sys.argv) > 1 else 5567
    raw = os.environ.get("SERVE_LEASE_TEST_SEC")
    if raw not in (None, ""): lease, label = float(raw), f"{float(raw):g}s"
    else:
        lease = _lease_sec if _lease_sec is not None else DEFAULT_LEASE
        label = f"{lease // 3600}h" if lease % 3600 == 0 else f"{lease // 60}m"
    poll, dialog_sec, crash_sec = (_fenv("SERVE_LEASE_POLL", 10.0), _fenv("SERVE_LEASE_DIALOG_SEC", 900.0),
                                   _fenv("SERVE_LEASE_CRASH_SEC", 60.0))
    warn_sec = _fenv("SERVE_LEASE_WARN_SEC", 600.0)
    warn_sec = 0 if warn_sec <= 0 else min(warn_sec, lease / 4)
    d = lease_dir()
    lease_path, lock_path = os.path.join(d, str(port)), os.path.join(d, f"{port}.lock")
    dialog_path, accept_path = lease_path + ".dialog", lease_path + ".accept"
    lock_fd, sup_pid = _lock(lock_path, port), os.getpid()
    argv, cwd, env = list(sys.argv), os.getcwd(), os.environ.copy()
    _unlink(dialog_path, accept_path); cleaned = [False]
    def cleanup():
        if os.getpid() != sup_pid or cleaned[0]: return
        cleaned[0] = True; _unlink(lease_path, dialog_path, accept_path, lock_path)
        try: os.close(lock_fd)
        except OSError: pass
    class _Stop(Exception): pass
    stopping = [False]
    def on_signal(signum, frame):
        if not stopping[0]: stopping[0] = True; raise _Stop(signum)
    registered, child, restarts = [False], 0, 0
    try:
        while True:
            expires = time.time() + lease; mtime_ns = _write_lease(lease_path, expires)
            if mtime_ns is None: _warn_lease_write(port, lease_path)
            sys.stderr.write(f"serve.py :{port} expires {time.strftime('%H:%M', time.localtime(expires))} "
                             f"({label}). Renew: touch {lease_path}\n")
            sys.stderr.flush(); sys.stdout.flush()
            sup = os.getpid(); pid = os.fork()
            if pid == 0:
                _die_with_parent(sup)
                try: os.close(lock_fd)
                except OSError: pass
                signal.signal(signal.SIGTERM, signal.SIG_DFL); signal.signal(signal.SIGINT, signal.default_int_handler)
                sys.argv[:] = argv
                try: os.chdir(cwd)
                except OSError: pass
                os.environ.clear(); os.environ.update(env); return
            if not registered[0]:
                registered[0] = True; atexit.register(cleanup)
                signal.signal(signal.SIGTERM, on_signal); signal.signal(signal.SIGINT, on_signal)
            child, started = pid, time.time()
            status, expired = _monitor(child, lease_path, expires, mtime_ns, lease, poll, port, warn_sec)
            child, lived = 0, time.time() - started
            if lived < crash_sec:
                code = _exit_code(status)
                notify(f"serve.py :{port} child crashed on start (exit {code})", stderr=False)
                cleanup(); raise SystemExit(code)
            if restarts >= MAX_RESTARTS:
                notify(f"serve.py :{port} restart limit reached ({MAX_RESTARTS}/24h); hard stop")
                cleanup(); raise SystemExit(0)
            why = "lease expired" if expired else f"child exited (status {status})"
            body = f"serve.py :{port} {why} after {lived:.1f}s (lease {label}).\naccept: touch {accept_path} within 15 min\n"
            notify(f"serve.py :{port} {why}; restart? accept: touch {accept_path} within 15 min", dialog=dialog_path, dialog_text=body)
            if _wait_accept(accept_path, dialog_sec, poll):
                _unlink(accept_path, dialog_path); restarts += 1; continue
            cleanup(); raise SystemExit(0)
    except _Stop as stop:
        if child: _term(child); _wait_dead(child, 10)
        cleanup(); raise SystemExit(128 + (stop.args[0] if stop.args else 0))
