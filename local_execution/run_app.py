"""Run the complete local REVIVE application: python local_execution/run_app.py."""

# HUMAN READING MAP
# START HERE when running REVIVE: python local_execution/run_app.py.
# Use the prepared native Python environment; do not run the offline training CLI for a demonstration.
# One local process serves HTML and FastAPI, with loopback binding and request access logging disabled.

import argparse
import platform
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

from local_execution.setup_local import verify_native_environment  # noqa: E402

LOCAL_ENV = ROOT / ".venv-revive"


def local_port(value: str) -> int:
    """Reject invalid ports before starting a server."""
    if not value.isascii() or not value.isdecimal() or not 1 <= int(value) <= 65535:
        raise argparse.ArgumentTypeError("port must be an integer from 1 to 65535")
    return int(value)


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--port", type=local_port, default=8000,
                        help="Local port (default: 8000)")
    args = parser.parse_args(argv)
    # Prefer the dedicated native setup environment; no manual activation is required.
    # A foreign/incomplete environment fails clearly rather than being replaced.
    try:
        if (LOCAL_ENV.exists() or LOCAL_ENV.is_symlink()) and Path(sys.prefix).resolve() != LOCAL_ENV.resolve():
            interpreter = verify_native_environment(LOCAL_ENV)
            return subprocess.run([str(interpreter), str(Path(__file__).resolve()), "--port", str(args.port)],
                                  cwd=ROOT, check=False).returncode
    except (OSError, ValueError, subprocess.SubprocessError) as error:
        print(f"REVIVE could not use its local environment: {error}", file=sys.stderr)
        return 1
    if platform.python_version() != "3.13.3":
        print("REVIVE requires Python 3.13.3 to match the frozen model environment.", file=sys.stderr)
        return 1

    try:
        import uvicorn
    except ImportError:
        print("REVIVE dependencies are missing. Run python local_execution/setup_local.py first.", file=sys.stderr)
        return 1

    print(f"REVIVE: http://127.0.0.1:{args.port}/ (Ctrl+C to stop)", flush=True)
    # One process serves the UI and API. The application verifies and loads the
    # trusted local model once during startup; no export or network is needed.
    uvicorn.run("backend.app.web_app:create_web_app", factory=True,
                host="127.0.0.1", port=args.port, workers=1,
                access_log=False, server_header=False, proxy_headers=False,
                limit_concurrency=64, backlog=64)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
