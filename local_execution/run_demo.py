"""Start and stop the local faculty demo without owning existing processes."""

import json
import os
import signal
import socket
import subprocess
import sys
import time
from pathlib import Path
from urllib.error import URLError
from urllib.request import ProxyHandler, Request, build_opener

from local_execution.setup_reviews import CONFIG, mysql_command
from local_execution.setup_reviews import main as setup_reviews

ROOT = Path(__file__).resolve().parents[1]
INFERENCE_URL = "http://127.0.0.1:8000"
REVIEW_URL = "http://127.0.0.1:8001"
OPENER = build_opener(ProxyHandler({}))


def port_open(port):
    with socket.socket() as sock:
        sock.settimeout(0.25)
        return sock.connect_ex(("127.0.0.1", port)) == 0


def read_local(url, token=None):
    headers = {"Authorization": f"Bearer {token}"} if token else {}
    try:
        with OPENER.open(Request(url, headers=headers), timeout=2) as response:
            return json.load(response)
    except (OSError, URLError, ValueError):
        return None


def start_python(module):
    # Separate process groups let the launcher signal only the children it owns.
    code = (
        "import runpy, signal, sys; "
        "signal.signal(signal.SIGBREAK, lambda *_: signal.raise_signal(signal.SIGINT)); "
        "runpy.run_module(sys.argv.pop(), run_name='__main__')"
    )
    env = os.environ.copy()
    env.setdefault("OPENBLAS_NUM_THREADS", "1")
    env.setdefault("OMP_NUM_THREADS", "1")
    return subprocess.Popen(
        [sys.executable, "-c", code, module], cwd=ROOT, env=env,
        creationflags=subprocess.CREATE_NEW_PROCESS_GROUP,
    )


def ensure_service(port, module, ready, children):
    if port_open(port):
        if not ready():
            raise RuntimeError(f"Port {port} is busy and did not identify the expected ready service.")
        print(f"Reusing verified service on port {port}.", flush=True)
        return
    child = start_python(module)
    children.append(child)
    for _ in range(100):
        if child.poll() is not None:
            break
        if ready():
            return
        time.sleep(.2)
    raise RuntimeError(f"The service on port {port} did not become ready.")


def stop_child(child):
    if child.poll() is not None:
        return
    try:
        child.send_signal(signal.CTRL_BREAK_EVENT)
        child.wait(timeout=8)
    except (OSError, subprocess.TimeoutExpired):
        child.terminate()
        child.wait(timeout=8)


def main():
    if os.name != "nt":
        raise RuntimeError("This launcher uses Windows MySQL setup.")
    children = []
    database_was_running = port_open(3307)
    try:
        setup_reviews()
        config = json.loads(CONFIG.read_text(encoding="utf-8"))
        token = os.environ.get("REVIVE_REVIEW_ACCESS_TOKEN") or config["access_token"]

        def inference_ready():
            health = read_local(INFERENCE_URL + "/health")
            return (isinstance(health, dict) and health.get("service") == "revive-api"
                    and health.get("model_loaded") is True
                    and read_local(INFERENCE_URL + "/readyz") == {"status": "ready"})

        def reviews_ready():
            return isinstance(read_local(REVIEW_URL + "/api/v1/review-records?limit=1", token), list)

        ensure_service(8000, "local_execution.run_app", inference_ready, children)
        ensure_service(8001, "local_execution.run_reviews", reviews_ready, children)
        print(f"REVIVE: {INFERENCE_URL}/", flush=True)
        print(f"Review Records: {REVIEW_URL}/review-records.html", flush=True)
        print("Press Ctrl+C to stop only the services started by this launcher.", flush=True)
        while all(child.poll() is None for child in children):
            time.sleep(.5)
        raise RuntimeError("A demo service exited.")
    except KeyboardInterrupt:
        print("Stopping launcher-owned demo services.", flush=True)
    finally:
        for child in reversed(children):
            stop_child(child)
        if not database_was_running and CONFIG.is_file():
            password = json.loads(CONFIG.read_text(encoding="utf-8"))["admin_password"]
            if port_open(3307) and mysql_command(password, "SHUTDOWN;").returncode:
                print("The dedicated MySQL server could not be stopped cleanly.", file=sys.stderr)


if __name__ == "__main__":
    main()
