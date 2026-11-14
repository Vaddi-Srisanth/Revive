"""Verify/export only the approved private serving bytes; never deserialize.

``export`` writes three files outside the repository. Base64 is transport
encoding for Render's plaintext secret-file UI, not encryption or publication.
Nothing is downloaded, uploaded, archived or read from borrower datasets.
"""

import argparse
import base64
import binascii
import hashlib
import shutil
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
MODEL_NAME = "revive_risk_pipeline.joblib"
APPROVED_HASHES = {
    MODEL_NAME: "0725261c57d40547ce3d603632f16c1ecb0593e6de5638d48304295b70fc04b5",
    "model_manifest.json": "4003c53f5f39212cd3a2f2e344d2a0eca67b9a885409b6385ac63dcb41166795",
    "data_audit.json": "186757535594612b5cc3262c9c906a3a040114b1555907a05dfcb15be7a4b545",
}
FIXTURE_HASH = "b441451ae09b83e48ad5e174425e0c79680458d945bea36efdeedfac0103bf31"
MAX_FILE_BYTES = 1024 * 1024


def _read(path: Path) -> bytes:
    """Bound file reads and keep failures free of private paths/content."""
    if not path.is_file():
        raise ValueError(f"Required private file is unavailable: {path.name}")
    try:
        with path.open("rb") as handle:
            value = handle.read(MAX_FILE_BYTES + 1)
    except OSError as error:
        raise ValueError(f"Required private file is unreadable: {path.name}") from error
    if len(value) > MAX_FILE_BYTES:
        raise ValueError(f"Private file exceeds the serving limit: {path.name}")
    return value


def _verify(value: bytes, name: str) -> bytes:
    if hashlib.sha256(value).hexdigest() != APPROVED_HASHES[name]:
        raise ValueError(f"Approved private file digest mismatch: {name}")
    return value


def verify_fixture(root: Path = ROOT) -> None:
    """Verify only the public fictional readiness fixture, without model loading."""
    try:
        value = (root / "samples/applicant_a.json").read_bytes()
    except OSError as error:
        raise ValueError("Fictional readiness fixture is unavailable") from error
    if hashlib.sha256(value).hexdigest() != FIXTURE_HASH:
        raise ValueError("Fictional readiness fixture digest mismatch")


def verify_bundle(directory: Path, *, encoding: str = "binary") -> dict[str, bytes]:
    """Return exactly three hash-verified byte strings, with no unpickling."""
    if encoding not in {"binary", "base64"}:
        raise ValueError("Private model encoding must be binary or base64")
    contents = {}
    for name in APPROVED_HASHES:
        source_name = name + ".b64" if name == MODEL_NAME and encoding == "base64" else name
        value = _read(directory / source_name)
        if name == MODEL_NAME and encoding == "base64":
            try:
                # Dashboard copy/paste may add a final newline; no other whitespace.
                value = base64.b64decode(value.strip(b"\r\n"), validate=True)
            except (binascii.Error, ValueError) as error:
                raise ValueError("Private model base64 encoding is invalid") from error
        contents[name] = _verify(value, name)
    return contents


def local_bundle(root: Path = ROOT) -> dict[str, bytes]:
    """Read only the canonical frozen serving files, never any split CSV."""
    verify_fixture(root)
    model_root = root / "artifacts/s2-local-2026-11-12"
    paths = {
        MODEL_NAME: model_root / MODEL_NAME,
        "model_manifest.json": model_root / "model_manifest.json",
        "data_audit.json": root / "data/s1-review-splits/data_audit.json",
    }
    return {name: _verify(_read(path), name) for name, path in paths.items()}


def write_bundle(contents: dict[str, bytes], destination: Path, *, encoding: str = "binary") -> Path:
    """Create an owner-only new directory; refuse overwrites and repository output."""
    if encoding not in {"binary", "base64"}:
        raise ValueError("Private model encoding must be binary or base64")
    if set(contents) != set(APPROVED_HASHES):
        raise ValueError("Only the three approved serving files may be exported")
    checked = {name: _verify(value, name) for name, value in contents.items()}
    destination = destination.absolute()
    if destination.resolve().is_relative_to(ROOT.resolve()):
        raise ValueError("Private serving output must be outside the repository")
    if destination.exists() or destination.is_symlink():
        raise ValueError("Private serving output must be a new directory")
    destination.mkdir(mode=0o700)
    try:
        for name, value in checked.items():
            if name == MODEL_NAME and encoding == "base64":
                name += ".b64"
                value = base64.b64encode(value) + b"\n"
            with (destination / name).open("xb") as handle:
                handle.write(value)
            (destination / name).chmod(0o400)
    except BaseException:
        shutil.rmtree(destination)
        raise
    return destination


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    commands = parser.add_subparsers(dest="command", required=True)
    export = commands.add_parser("export", help="Privately export approved bytes outside the repository")
    export.add_argument("--output-dir", type=Path, required=True)
    export.add_argument("--encoding", choices=("binary", "base64"), default="binary")
    verify = commands.add_parser("verify", help="Check a mounted or plaintext-secret serving bundle")
    verify.add_argument("--private-dir", type=Path, required=True)
    verify.add_argument("--encoding", choices=("binary", "base64"), default="binary")
    args = parser.parse_args(argv)
    try:
        if args.command == "export":
            write_bundle(local_bundle(), args.output_dir, encoding=args.encoding)
        else:
            verify_fixture()
            verify_bundle(args.private_dir, encoding=args.encoding)
    except (ValueError, OSError) as error:
        print(f"Private serving bundle check failed: {error}", file=sys.stderr)
        return 1
    print("Verified exactly three approved private serving files; no model was deserialized.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
