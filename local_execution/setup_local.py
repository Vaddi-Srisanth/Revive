"""Prepare a native local environment and import only the trusted private bundle.

Run ``python local_execution/setup_local.py`` with Python 3.13.3. The ZIP is supplied
privately by the owner; this script never downloads a model or deserializes it.
"""

# HUMAN READING MAP
# START HERE for first installation, before the run_app command.
# The owner supplies only the trusted private serving ZIP. Read and verify its approved files before writing.
# Native environment creation is OS-aware; incompatible existing work is preserved rather than silently replaced.
# The --check path verifies existing pins and file hashes offline without deserializing the model.

import argparse
import hashlib
import json
import os
import platform
import re
import stat
import subprocess
import sys
import venv
import zipfile
import zlib
from importlib.metadata import PackageNotFoundError, version
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
LOCAL_ENV = ROOT / ".venv-revive"
PYTHON_VERSION = "3.13.3"
MODEL_NAME = "revive_risk_pipeline.joblib"
BUNDLE_NAMES = frozenset({MODEL_NAME, "model_manifest.json", "data_audit.json"})
MAX_FILE_BYTES = 1024 * 1024
MAX_ARCHIVE_BYTES = 4 * MAX_FILE_BYTES

if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))


def environment_python(directory: Path, *, windows: bool | None = None) -> Path:
    """Use the native virtual-environment layout on Windows or macOS/Linux."""
    windows = os.name == "nt" if windows is None else windows
    return directory / "Scripts" / "python.exe" if windows else directory / "bin" / "python"


def verify_native_environment(directory: Path) -> Path:
    """Reject copied/foreign environments instead of reusing or deleting them."""
    message = ("The existing .venv-revive is incomplete or incompatible. Preserve it "
               "and use a new native Python 3.13.3 environment; do not copy a Windows .venv.")
    interpreter = environment_python(directory)
    if directory.is_symlink() or not (directory / "pyvenv.cfg").is_file() or not interpreter.is_file():
        raise ValueError(message)
    probe = ("import json,platform,sys; print(json.dumps({"
             "'python':platform.python_version(),'system':platform.system(),"
             "'machine':platform.machine(),'prefix':sys.prefix}))")
    try:
        result = subprocess.run([str(interpreter), "-c", probe], check=True,
                                capture_output=True, text=True, timeout=15)
        found = json.loads(result.stdout)
        if (found["python"] != PYTHON_VERSION or found["system"] != platform.system()
                or found["machine"].lower() != platform.machine().lower()
                or Path(found["prefix"]).resolve() != directory.resolve()):
            raise ValueError(message)
    except (OSError, subprocess.SubprocessError, ValueError, KeyError, TypeError):
        raise ValueError(message) from None
    return interpreter


def local_environment(*, create: bool) -> Path | None:
    """Create only a new dedicated environment; existing directories are never replaced."""
    if LOCAL_ENV.exists() or LOCAL_ENV.is_symlink():
        return verify_native_environment(LOCAL_ENV)
    if not create:
        return None
    print("Creating native .venv-revive with Python 3.13.3…", flush=True)
    try:
        # POSIX Python builds may locate libpython relative to their executable:
        # retain the native interpreter link instead of copying that executable.
        # Windows keeps normal copy mode, which does not require symlink privileges.
        venv.EnvBuilder(with_pip=True, symlinks=os.name != "nt").create(LOCAL_ENV)
    except (OSError, subprocess.SubprocessError) as error:
        raise ValueError("Could not create .venv-revive. Check Python 3.13.3/venv and preserve any partial environment.") from error
    return verify_native_environment(LOCAL_ENV)


def read_private_zip(path: Path) -> dict[str, bytes]:
    """Read exactly three bounded files in memory; never extract a ZIP path."""
    if not path.is_file():
        raise ValueError("Private model ZIP is missing. Place REVIVE_PRIVATE_MODEL.zip beside README.md or use --bundle PATH.")
    if path.stat().st_size > MAX_ARCHIVE_BYTES:
        raise ValueError("Private model ZIP exceeds the 4 MiB import limit.")
    try:
        with zipfile.ZipFile(path) as archive:
            entries = archive.infolist()
            if len(entries) != 3 or {item.filename for item in entries} != BUNDLE_NAMES:
                raise ValueError("Private model ZIP must contain exactly the three approved flat file names, with no extras or duplicates.")
            contents = {}
            for item in entries:
                kind = stat.S_IFMT(item.external_attr >> 16)
                if item.is_dir() or kind not in {0, stat.S_IFREG} or item.flag_bits & 1:
                    raise ValueError("Private model ZIP cannot contain directories, links, special files or encrypted entries.")
                if item.compress_type not in {zipfile.ZIP_STORED, zipfile.ZIP_DEFLATED}:
                    raise ValueError("Use a standard stored/deflated private ZIP, without alternative compression formats.")
                if item.file_size > MAX_FILE_BYTES:
                    raise ValueError("A private model ZIP file exceeds the 1 MiB import limit.")
                with archive.open(item) as stream:
                    value = stream.read(MAX_FILE_BYTES + 1)
                if len(value) > MAX_FILE_BYTES:
                    raise ValueError("A private model ZIP file exceeds the 1 MiB import limit.")
                contents[item.filename] = value
            return contents
    except (zipfile.BadZipFile, NotImplementedError, RuntimeError, EOFError, zlib.error):
        raise ValueError("Private model ZIP is damaged or uses an unsupported format; request the trusted owner bundle.") from None


def verified_bundle(contents: dict[str, bytes]) -> dict[str, bytes]:
    """Reuse production trust pins and runtime rules, without calling its loader."""
    # This import occurs only after setup has installed the pinned ML dependencies.
    from backend.app.model_loading import (
        AUDIT_HASH,
        MANIFEST_HASH,
        compatible_runtime_environment,
        environment,
    )

    if set(contents) != BUNDLE_NAMES:
        raise ValueError("Only the three approved serving files may be imported.")
    expected = {"model_manifest.json": MANIFEST_HASH, "data_audit.json": AUDIT_HASH}
    for name, digest in expected.items():
        if hashlib.sha256(contents[name]).hexdigest() != digest:
            raise ValueError(f"Trusted SHA-256 verification failed for {name}; no files were imported.")
    manifest = json.loads(contents["model_manifest.json"])
    digest = manifest.get("artifact_sha256")
    if (manifest.get("artifact") != MODEL_NAME or not isinstance(digest, str)
            or not re.fullmatch(r"[a-f0-9]{64}", digest)
            or hashlib.sha256(contents[MODEL_NAME]).hexdigest() != digest):
        raise ValueError("Trusted model SHA-256 verification failed; no files were imported.")
    if not compatible_runtime_environment(manifest.get("environment"), environment()):
        raise ValueError("Installed packages do not match the frozen model. Run setup with Python 3.13.3 and the pinned requirements.")
    return contents


def serving_paths(root: Path = ROOT) -> dict[str, Path]:
    """The importer has no option for datasets, approvals or evaluation records."""
    return {MODEL_NAME: root / "artifacts/s2-local-2026-11-12" / MODEL_NAME,
            "model_manifest.json": root / "artifacts/s2-local-2026-11-12/model_manifest.json",
            "data_audit.json": root / "data/s1-review-splits/data_audit.json"}


def safe_target(path: Path, root: Path) -> None:
    """Do not follow a symlink into another private directory or overwrite its files."""
    if not path.resolve().is_relative_to(root.resolve()):
        raise ValueError("Private bundle destination escapes the project; no files were imported.")
    for item in (path, *path.parents):
        if item == root:
            break
        if item.is_symlink():
            raise ValueError("Private bundle destination contains a symlink; no files were imported.")


def import_private_bundle(contents: dict[str, bytes], *, root: Path = ROOT) -> None:
    """Preflight every hash/target before writing; identical existing files are left untouched."""
    contents = verified_bundle(contents)
    targets = serving_paths(root)
    missing = []
    for name, path in targets.items():
        safe_target(path, root)
        if path.exists():
            if not path.is_file() or path.stat().st_size > MAX_FILE_BYTES or path.read_bytes() != contents[name]:
                raise ValueError(f"Existing {name} differs from the trusted bundle. It was preserved; review it before setup.")
        else:
            missing.append((path, contents[name]))
    for path, value in missing:
        # New private directories/files are owner-readable; no existing permissions are changed.
        parents = []
        parent = path.parent
        while not parent.exists():
            parents.append(parent)
            parent = parent.parent
        for directory in reversed(parents):
            directory.mkdir(mode=0o700)
        safe_target(path, root)
        descriptor = os.open(path, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600)
        with os.fdopen(descriptor, "wb") as handle:
            handle.write(value)
        path.chmod(0o400)


def check_existing_bundle(*, root: Path = ROOT) -> None:
    """Offline check: no pip invocation, ZIP import, file writes or deserialization."""
    contents = {}
    for name, path in serving_paths(root).items():
        safe_target(path, root)
        if not path.is_file() or path.stat().st_size > MAX_FILE_BYTES:
            raise ValueError("Installed private bundle is missing or oversized. Run setup with the trusted private ZIP.")
        contents[name] = path.read_bytes()
    verified_bundle(contents)


def install_requirements() -> None:
    """Install only pinned wheels from official PyPI, keeping certificate verification enabled."""
    print("Installing the pinned requirements from official PyPI…", flush=True)
    subprocess.run([sys.executable, "-m", "pip", "--isolated", "--disable-pip-version-check",
                    "install", "--index-url", "https://pypi.org/simple", "--only-binary=:all:",
                    "-r", str(ROOT / "requirements.txt")], cwd=ROOT, check=True)
    subprocess.run([sys.executable, "-m", "pip", "--isolated", "--disable-pip-version-check", "check"],
                   cwd=ROOT, check=True)


def check_dependencies() -> None:
    """Check exact applicable package pins offline, including backend dependencies."""
    from packaging.requirements import Requirement

    for path in (ROOT / "backend/requirements.txt", ROOT / "machine_learning/requirements.txt"):
        for line in path.read_text().splitlines():
            line = line.strip()
            if not line or line.startswith("#"):
                continue
            requirement = Requirement(line)
            if requirement.marker and not requirement.marker.evaluate():
                continue
            try:
                found = version(requirement.name)
            except PackageNotFoundError:
                raise ValueError(f"Missing pinned dependency {requirement.name}. Run setup with the trusted private ZIP.") from None
            if not requirement.specifier.contains(found, prereleases=True):
                raise ValueError(f"Installed {requirement.name} does not match the pinned requirements. Run setup again.")


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--bundle", type=Path, default=ROOT / "REVIVE_PRIVATE_MODEL.zip",
                        help="Owner-supplied private ZIP; default: REVIVE_PRIVATE_MODEL.zip in the project root")
    parser.add_argument("--check", action="store_true", help="Verify existing installed files offline, without pip or writes")
    args = parser.parse_args(argv)
    if platform.python_version() != PYTHON_VERSION:
        print("REVIVE setup requires Python 3.13.3 exactly. Install that version first; no Python or version pins were changed.", file=sys.stderr)
        return 1
    try:
        args.bundle = args.bundle.expanduser()
        # Reject a missing or malformed archive before creating an environment or contacting PyPI.
        if not args.check:
            read_private_zip(args.bundle)
        # Relaunch in the dedicated native environment so no activation/copying is needed.
        interpreter = local_environment(create=not args.check)
        if interpreter is not None and Path(sys.prefix).resolve() != LOCAL_ENV.resolve():
            command = [str(interpreter), str(Path(__file__).resolve())]
            command += ["--check"] if args.check else ["--bundle", str(args.bundle.absolute())]
            return subprocess.run(command, cwd=ROOT, check=False).returncode
        if args.check:
            check_dependencies()
            check_existing_bundle(root=ROOT)
        else:
            install_requirements()
            check_dependencies()
            import_private_bundle(read_private_zip(args.bundle), root=ROOT)
        print("REVIVE setup verified the pinned environment and all three trusted private files. No model was deserialized.")
        print("Start the application: python local_execution/run_app.py")
        return 0
    except ImportError:
        print("REVIVE dependencies are missing. Run python local_execution/setup_local.py with Python 3.13.3 and the trusted private ZIP.", file=sys.stderr)
    except subprocess.CalledProcessError:
        print("REVIVE dependency installation/check failed. Check your network, Python 3.13.3 and available pinned wheels; TLS verification was not disabled.", file=sys.stderr)
    except (OSError, ValueError, subprocess.SubprocessError) as error:
        print(f"REVIVE setup failed: {error}", file=sys.stderr)
    except KeyboardInterrupt:
        print("REVIVE setup cancelled. Existing private files were not overwritten.", file=sys.stderr)
        return 130
    return 1


if __name__ == "__main__":
    raise SystemExit(main())
