"""Guarded historical S2 evaluation and synthetic regression-test support.

The real 2014 evaluation authorization is consumed. Keep its saved results;
normal application work must not rerun the real holdout evaluation command.
"""

# HUMAN READING MAP
# This is offline machine-learning/data source, not a browser prediction endpoint.
# Guarded historical S2 evaluation and synthetic regression-test support.
# Read the named functions and the guarded CLI at the bottom; importing does not request real training.
# Real data requires the existing authorization; do not reopen the consumed 2014 final holdout.
# The running app uses the separate frozen artifact, which this organization task never rewrites.

import argparse
import hashlib
import io
import json
import os
from pathlib import Path
from tempfile import TemporaryDirectory

import joblib
from threadpoolctl import threadpool_limits

from machine_learning.audit_raw import FEATURES, LABELS, sha256
from machine_learning.authorization import (
    HOLDOUT_ID,
    REGISTER,
    S1_DIRECTORY,
    SYNTHETIC_REGISTER,
    evaluate_once,
    grant_record,
    output_path,
    reject_holdout_alias,
)
from machine_learning.train_model import (
    ARTIFACT,
    FOLDS,
    GRIDS,
    HASH,
    PROTOCOL,
    SEED,
    SELECTION_RULE,
    UNITS,
    environment,
    load_data,
    metrics,
    probabilities,
    synthetic_input,
)


def evaluate(manifest_path, manifest_sha256, test_path):
    """Evaluate a trusted synthetic fixture through the guarded evaluation preparation path."""
    return prepare(manifest_path, manifest_sha256, test_path)()


def prepare(manifest_path, manifest_sha256, test_path, *, grant=None):
    """Check the frozen manifest and companion hashes before returning an evaluation action."""
    reject_holdout_alias(manifest_path)
    manifest_bytes = manifest_path.read_bytes()
    if hashlib.sha256(manifest_bytes).hexdigest() != manifest_sha256:
        raise ValueError("manifest hash mismatch")
    manifest = json.loads(manifest_bytes)
    authorized = test_path is None
    scope = "authorized-local" if authorized else "synthetic-only"
    expected = {
        "schema_version": 1, "protocol": PROTOCOL, "frozen": True, "scope": scope,
        "features": list(FEATURES), "units": UNITS, "positive_class": 1, "label_map": LABELS,
        "artifact": ARTIFACT, "term_months": 36, "calibration": "sigmoid",
        "environment": environment(), "seed": SEED, "threads": 1,
        "selection_rule": SELECTION_RULE, "parameter_grids": GRIDS,
        "development_cv_folds": FOLDS, "validation_calibration_fraction": 0.5,
        "split_years": {"development": [2011, 2012], "validation": [2013], "test": [2014]},
        "missingness": {"emp_length": "Unknown", "revol_util": "train-fold median + indicator"},
    }
    if (not isinstance(manifest, dict) or manifest.get("model") not in GRIDS
        or any(manifest.get(key) != value for key, value in expected.items())):
        raise ValueError("invalid frozen model manifest")
    hashes = manifest.get("input_sha256", {})
    if (set(hashes) != {"development", "validation", "test"}
        or any(not isinstance(value, str) or not HASH.fullmatch(value) for value in hashes.values())
        or len(set(hashes.values())) != 3):
        raise ValueError("invalid frozen input hashes")
    if grant is not None and grant["test_sha256"] != hashes["test"]:
        raise ValueError("authorization test hash mismatch")
    if authorized:
        if grant is None:
            raise ValueError("final evaluation authorization required")
        test_path = S1_DIRECTORY / "test.csv"
        if test_path.resolve() != test_path:
            raise ValueError("unexpected final-test path")
    else:
        test_path = synthetic_input(test_path)
    artifact_path = manifest_path.parent / ARTIFACT
    reject_holdout_alias(artifact_path)
    # Verify trusted model bytes before the returned action can deserialize them.
    artifact = artifact_path.read_bytes()
    if hashlib.sha256(artifact).hexdigest() != manifest.get("artifact_sha256"):
        raise ValueError("artifact hash mismatch")
    for name, key in (
        ("validation_indices.json", "validation_indices_sha256"),
        ("selection_metrics.json", "selection_metrics_sha256"),
    ):
        companion = manifest_path.parent / name
        reject_holdout_alias(companion)
        if sha256(companion) != manifest.get(key):
            raise ValueError(f"{name} hash mismatch")
    def execute():
        if sha256(test_path) != hashes["test"]:
            raise ValueError("test hash mismatch")
        features, labels = load_data(test_path, authorized=authorized)
        if sha256(test_path) != hashes["test"]:
            raise ValueError("test changed during evaluation")
        with threadpool_limits(limits=1):
            model = joblib.load(io.BytesIO(artifact))
            scores = probabilities(model, features)
        return {"manifest_sha256": manifest_sha256, "test_sha256": hashes["test"],
                "metrics": metrics(labels, scores)}

    return execute


def publish_metrics(output, report):
    """Publish complete metrics atomically and refuse to overwrite an existing final report."""
    with TemporaryDirectory(prefix=".metrics-", dir=output.parent) as directory:
        pending = Path(directory) / output.name
        with pending.open("x", encoding="utf-8") as handle:
            json.dump(report, handle, indent=2, allow_nan=False)
            handle.flush()
            os.fsync(handle.fileno())
        if output.exists():
            raise FileExistsError(output)
        pending.replace(output)


def main():
    """Use explicit evaluation approval and its single-use register; the real 2014 attempt is consumed."""
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--manifest", type=Path, required=True)
    parser.add_argument("--manifest-sha256", required=True)
    parser.add_argument("--test", type=Path)
    parser.add_argument("--synthetic", action="store_true")
    parser.add_argument("--evaluation-authorization", type=Path, required=True)
    args = parser.parse_args()
    if args.synthetic != (args.test is not None):
        parser.error("provide --test only in synthetic mode")
    manifest = output_path(args.manifest)
    output = output_path(manifest.parent / "final_metrics.json")
    if output.exists():
        parser.error("final metrics already exist")
    purpose = "synthetic-evaluation" if args.synthetic else "final-evaluation"
    grant = grant_record(args.evaluation_authorization, purpose,
                         ("authorization_id", "manifest_sha256", "test_sha256"))
    if grant["manifest_sha256"] != args.manifest_sha256:
        parser.error("authorization manifest hash mismatch")
    if not args.synthetic:
        grant = grant | {"holdout_id": HOLDOUT_ID}
    execute = prepare(manifest, args.manifest_sha256, args.test, grant=grant)

    def publish():
        report = execute()
        publish_metrics(output, report)
        return report

    register = SYNTHETIC_REGISTER if args.synthetic else REGISTER
    if register.parent.resolve() != register.parent or register.resolve() != register:
        raise ValueError("unexpected evaluation register path")
    register.parent.mkdir(parents=True, exist_ok=True)
    # A started attempt consumes the grant even if interrupted, preventing holdout reuse.
    evaluate_once(register, grant, publish)


if __name__ == "__main__":
    main()
