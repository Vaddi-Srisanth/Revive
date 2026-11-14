"""Start one production ASGI worker with privately verified frozen files.

Docker mounts a binary bundle read-only at /run/secrets. Render supplies three
plaintext secret files under /etc/secrets and uses REVIVE_SECRET_ENCODING=base64.
Only the latter is decoded into an owner-only ephemeral directory at runtime.
"""

import os
import platform
import sys
from contextlib import contextmanager
from pathlib import Path
from tempfile import TemporaryDirectory

# Direct script execution adds scripts/, not the repository, to the import path.
ROOT = Path(__file__).resolve().parents[1]
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

from scripts.provision_model import verify_bundle, verify_fixture, write_bundle  # noqa: E402


def production_port(value: str) -> int:
    if not value.isascii() or not value.isdecimal() or not 1 <= int(value) <= 65535:
        raise ValueError("PORT must be an integer from 1 to 65535")
    return int(value)


@contextmanager
def private_runtime(directory: Path, encoding: str):
    """Validate before importing the model loader; never alter mounted secrets."""
    contents = verify_bundle(directory, encoding=encoding)
    if encoding == "binary":
        yield directory.resolve()
        return
    with TemporaryDirectory(prefix="revive-private-") as temporary:
        yield write_bundle(contents, Path(temporary) / "bundle")


def production_host(value: str) -> str:
    if value not in {"0.0.0.0", "127.0.0.1"}:
        raise ValueError("REVIVE_BIND_HOST must be 0.0.0.0 or 127.0.0.1")
    return value


def main() -> int:
    previous = os.environ.get("REVIVE_PRIVATE_DIR")
    try:
        if platform.python_version() != "3.13.3":
            raise ValueError("Production serving requires the pinned Python 3.13.3 runtime")
        port = production_port(os.environ.get("PORT", "10000"))
        host = production_host(os.environ.get("REVIVE_BIND_HOST", "0.0.0.0"))
        verify_fixture(ROOT)
        source = Path(previous or "/run/secrets")
        encoding = os.environ.get("REVIVE_SECRET_ENCODING", "binary")
        with private_runtime(source, encoding) as private_dir:
            os.environ["REVIVE_PRIVATE_DIR"] = str(private_dir)
            # Import only after source verification. Uvicorn owns signal handling.
            import uvicorn

            uvicorn.run(
                "backend.app.production:create_production_app",
                factory=True, host=host, port=port, workers=1,
                access_log=False, server_header=False, proxy_headers=False,
                limit_concurrency=64, backlog=64, timeout_keep_alive=5,
                timeout_graceful_shutdown=20,
            )
    except (ValueError, OSError) as error:
        print(f"REVIVE startup configuration failed: {error}", file=sys.stderr)
        return 1
    finally:
        if previous is None:
            os.environ.pop("REVIVE_PRIVATE_DIR", None)
        else:
            os.environ["REVIVE_PRIVATE_DIR"] = previous
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
