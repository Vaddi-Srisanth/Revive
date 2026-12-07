"""Local owner authorization and output boundaries for S2 commands."""

# HUMAN READING MAP
# This is offline machine-learning/data source, not a browser prediction endpoint.
# Local owner authorization and output boundaries for S2 commands.
# Read the named functions and the guarded CLI at the bottom; importing does not request real training.
# Real data requires the existing authorization; do not reopen the consumed 2014 final holdout.
# The running app uses the separate frozen artifact, which this organization task never rewrites.

import json
import os
import re
from datetime import UTC, datetime
from hashlib import sha256 as digest
from pathlib import Path

from machine_learning.audit_raw import sha256

ROOT = Path(__file__).resolve().parents[1]
ARTIFACTS = ROOT / "artifacts"
S1_DIRECTORY = ROOT / "data" / "s1-review-splits"
APPROVALS = ROOT / "data" / "s2-approvals"
REGISTER = ROOT / "data" / "s2-evaluation-register.jsonl"
SYNTHETIC_REGISTER = ROOT / "artifacts" / "s2-synthetic-register.jsonl"
SOURCE = "https://www.kaggle.com/datasets/wordsforthewise/lending-club"
HOLDOUT_ID = "lendingclub-2014"
GRANT_NAMES = {
    "local-educational-training": "research.json",
    "final-evaluation": "evaluation.json",
    "synthetic-evaluation": "synthetic-evaluation.json",
}
HASH = re.compile(r"[a-f0-9]{64}")


def output_path(path):
    """Keep research outputs inside the ignored artifacts directory and reject path escapes."""
    root = ARTIFACTS.parent.resolve() / ARTIFACTS.name
    absolute = path.absolute()
    resolved = absolute.resolve()
    if (".." in path.parts or root.resolve() != root or resolved == root
        or not absolute.is_relative_to(root) or not resolved.is_relative_to(root)):
        raise ValueError("output must be inside project artifacts/")
    return resolved


def grant_record(path, purpose, required):
    """Read only the expected private approval file and validate its declared purpose."""
    expected = APPROVALS / GRANT_NAMES[purpose]
    if path.absolute() != expected or expected.resolve() != expected:
        raise ValueError("unexpected approval path")
    reject_holdout_alias(expected)
    record = json.loads(expected.read_text(encoding="utf-8"))
    if (not isinstance(record, dict) or record.get("purpose") != purpose
        or any(not isinstance(record.get(key), str) or not record[key].strip()
               for key in ("approved_by", *required))):
        raise ValueError(f"invalid {purpose} authorization")
    return record


def reject_holdout_alias(path):
    """Reject the sealed test path and filesystem aliases before a training input is read."""
    holdout = S1_DIRECTORY / "test.csv"
    if path.resolve() == holdout.resolve() or (
        holdout.is_file() and path.is_file() and path.samefile(holdout)
    ):
        raise ValueError("real-data gate is closed; holdout path is forbidden")


def training_inputs(grant):
    """Authorize only the canonical development and validation files using their audit hashes."""
    record = grant_record(grant, "local-educational-training", ("use_basis", "audit_sha256", "decision_date"))
    if (record.get("source") != SOURCE or record.get("scope") != "retrospective-educational"
        or not HASH.fullmatch(record["audit_sha256"])):
        raise ValueError("invalid research approval scope or source")
    datetime.strptime(record["decision_date"], "%Y-%m-%d")
    directory = S1_DIRECTORY.absolute()
    audit = directory / "data_audit.json"
    if audit.resolve() != audit:
        raise ValueError("unexpected S1 audit path")
    reject_holdout_alias(audit)
    audit_bytes = audit.read_bytes()

    if digest(audit_bytes).hexdigest() != record["audit_sha256"]:
        raise ValueError("S1 audit hash mismatch")
    recorded = json.loads(audit_bytes)["output_sha256"]
    hashes = {role: recorded[f"{role}.csv"] for role in ("development", "validation", "test")}
    if record.get("split_sha256") != hashes:
        raise ValueError("approved split hashes do not match S1 audit")
    if any(not HASH.fullmatch(value) for value in hashes.values()) or len(set(hashes.values())) != 3:
        raise ValueError("invalid S1 split hashes")
    # Only these two paths are returned to training; the test digest is metadata, not input rows.
    development, validation = (directory / f"{role}.csv" for role in ("development", "validation"))
    for role, path in (("development", development), ("validation", validation)):
        reject_holdout_alias(path)
        if path.resolve() != path or sha256(path) != hashes[role]:
            raise ValueError(f"{role} hash or path mismatch")
    return development, validation, hashes


def evaluate_once(register, grant, execute):
    """Consume one authorization even if execution fails or is interrupted."""
    lock = register.with_suffix(".lock")
    try:
        handle = lock.open("x")
    except FileExistsError as error:
        raise ValueError("evaluation register is already locked") from error
    with handle:
        pass
    try:
        previous = register.read_text(encoding="utf-8").splitlines() if register.exists() else []
        try:
            entries = [json.loads(line) for line in previous]
            if any(
                not isinstance(entry, dict)
                or entry.get("status") not in {"started", "failed", "completed"}
                or not isinstance(entry.get("manifest_sha256"), str)
                or not isinstance(entry.get("test_sha256"), str)
                for entry in entries
            ):
                raise ValueError("invalid entry")
        except ValueError as error:
            raise ValueError("malformed evaluation register; owner review required") from error
        if any(
            entry["manifest_sha256"] == grant["manifest_sha256"]
            or (grant.get("holdout_id") is not None
                and (entry.get("holdout_id") == grant["holdout_id"]
                     or entry["test_sha256"] == grant["test_sha256"]))
            for entry in entries
        ):
            raise ValueError("frozen experiment already recorded")

        def append(status):
            entry = {**grant, "status": status, "utc": datetime.now(UTC).isoformat()}
            with register.open("a", encoding="utf-8") as stream:
                stream.write(json.dumps(entry, sort_keys=True) + "\n")
                stream.flush()
                os.fsync(stream.fileno())

        append("started")
        try:
            result = execute()
        except BaseException:
            append("failed")
            raise
        append("completed")
        return result
    finally:
        lock.unlink()
