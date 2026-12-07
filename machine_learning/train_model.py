"""Offline S2 fitting and selection, retained for reproducibility and synthetic tests.

The running application uses the already frozen model; it does not call these
training commands. Real fitting requires the existing private authorization.
"""

# HUMAN READING MAP
# This is offline machine-learning/data source, not a browser prediction endpoint.
# Offline S2 fitting and selection, retained for reproducibility and synthetic tests.
# Read the named functions and the guarded CLI at the bottom; importing does not request real training.
# Real data requires the existing authorization; do not reopen the consumed 2014 final holdout.
# The running app uses the separate frozen artifact, which this organization task never rewrites.

import argparse
import json
import platform
import re
from decimal import Decimal
from importlib.metadata import PackageNotFoundError, version
from pathlib import Path
from tempfile import TemporaryDirectory

import joblib
import numpy as np
import pandas as pd
from sklearn.calibration import CalibratedClassifierCV, calibration_curve
from sklearn.compose import ColumnTransformer
from sklearn.dummy import DummyClassifier
from sklearn.frozen import FrozenEstimator
from sklearn.impute import SimpleImputer
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import (
    average_precision_score,
    brier_score_loss,
    log_loss,
    roc_auc_score,
)
from sklearn.model_selection import GridSearchCV, StratifiedKFold, train_test_split
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import OneHotEncoder, StandardScaler
from threadpoolctl import threadpool_limits

from machine_learning.audit_raw import CATEGORIES, FEATURES, LABELS, NUMERIC, sha256
from machine_learning.authorization import (
    output_path,
    reject_holdout_alias,
    training_inputs,
)

SEED = 42
FOLDS = 3
SELECTION_RULE = {
    "require_brier_below_dummy": True,
    "require_ap_above_dummy": True,
    "xgboost_min_brier_gain": "0.001",
    "xgboost_max_ap_loss": "0.01",
}
S1_SPLIT_HASHES = {
    "d1b24e1debf8cb81e4045f9e1e0898e6252206ff68d37a0040f5333366a2d025",
    "af43ae4043b38eec040febb4b52c4cf249f756e9cf9a2b39a2e56d3bae85c678",
    "1b80d5d6f4ec290eadaa5f61294955374e635c1659c52adbd8fb786311c9b868",
}
ARTIFACT = "revive_risk_pipeline.joblib"
PROTOCOL = "revive-s2-v1"
HASH = re.compile(r"[a-f0-9]{64}")
GRIDS = {
    "logistic": {"model__C": [0.1, 1.0, 10.0]},
    "xgboost": {"model__max_depth": [2, 4], "model__n_estimators": [50, 100]},
}
UNITS = dict(zip(FEATURES, [
    "USD", "USD/year", "percentage points", "category", "category", "category",
    "FICO points", "count", "percentage points", "count", "count",
], strict=True))


def environment():
    """Record exact Python and package versions required by the frozen serving contract."""
    # The CPU distribution has no official macOS wheel; record the installed name honestly.
    xgboost_package = "xgboost-cpu"
    try:
        version(xgboost_package)
    except PackageNotFoundError:
        if platform.system() != "Darwin":
            raise
        xgboost_package = "xgboost"
    packages = ("numpy", "pandas", "scipy", "scikit-learn", "joblib", xgboost_package, "threadpoolctl")
    return {"python": platform.python_version(), **{name: version(name) for name in packages}}


def synthetic_input(path: Path) -> Path:
    """Reject real-data paths and known split fingerprints in synthetic fixture mode."""
    path = path.resolve()
    reject_holdout_alias(path)
    real_data = (Path(__file__).resolve().parents[1] / "data").resolve()
    if path.is_relative_to(real_data):
        raise ValueError("real-data gate is closed; provide a synthetic fixture outside data/")
    if sha256(path) in S1_SPLIT_HASHES:
        raise ValueError("real-data gate is closed; known S1 split fingerprint")
    return path


def load_data(path: Path, *, authorized=False):
    """Load the exact feature whitelist and binary target after the caller passes the data gate."""
    frame = pd.read_csv(
        path if authorized else synthetic_input(path), keep_default_na=False,
        na_values={name: [""] for name in (*NUMERIC, *CATEGORIES)},
    )
    if tuple(frame.columns) != (*FEATURES, "target"):
        raise ValueError("input columns must exactly match the feature whitelist and target")
    labels = frame.pop("target")
    if labels.isna().any() or set(labels) != {0, 1}:
        raise ValueError("target must contain both binary classes, with Charged Off encoded as 1")
    frame[list(NUMERIC)] = frame[list(NUMERIC)].apply(pd.to_numeric)
    required = frame.drop(columns=["emp_length", "revol_util"])
    if required.isna().any().any() or np.isinf(frame[list(NUMERIC)].to_numpy(dtype=float)).any():
        raise ValueError("invalid or missing required feature")
    frame["emp_length"] = frame["emp_length"].fillna("Unknown")
    return frame, labels.astype(int)


def partition(labels):
    """Create reproducible, disjoint calibration and selection row positions within validation."""
    return train_test_split(
        np.arange(len(labels)), test_size=0.5, stratify=labels, random_state=SEED
    )


def pipeline(candidate):
    """Keep preprocessing and the estimator together so each training fold learns its own transforms."""
    if candidate == "logistic":
        estimator = LogisticRegression(max_iter=1000, random_state=SEED)
        numeric = StandardScaler()
    else:
        # Only historical XGBoost research needs its native OpenMP library, not the live Logistic demo.
        from xgboost import XGBClassifier

        estimator = XGBClassifier(tree_method="hist", device="cpu", n_jobs=1, random_state=SEED)
        numeric = "passthrough"
    features = ColumnTransformer([
        ("numeric", numeric, [name for name in NUMERIC if name != "revol_util"]),
        ("utilisation", SimpleImputer(strategy="median", add_indicator=True,
                                     keep_empty_features=True), ["revol_util"]),
        ("categorical", OneHotEncoder(handle_unknown="ignore"), list(CATEGORIES)),
    ])
    return Pipeline([("features", features), ("model", estimator)])


def probabilities(model, features):
    """Return the actual class-1 scores and reject unexpected classes or nonfinite outputs."""
    classes = list(model.classes_)
    if len(classes) != 2 or set(classes) != {0, 1}:
        raise ValueError("unexpected model classes")
    values = model.predict_proba(features)[:, classes.index(1)]
    if not np.isfinite(values).all() or ((values < 0) | (values > 1)).any():
        raise ValueError("invalid probability")
    return values


def metrics(labels, scores):
    """Measure discrimination, probabilistic error and calibration counts from genuine scores."""
    observed, predicted = calibration_curve(labels, scores, n_bins=10, strategy="uniform")
    counts = np.bincount(np.maximum(np.ceil(scores * 10).astype(int) - 1, 0), minlength=10)
    return {
        "n": len(labels), "prevalence": float(np.mean(labels)),
        "roc_auc": roc_auc_score(labels, scores),
        "average_precision": average_precision_score(labels, scores),
        "brier": brier_score_loss(labels, scores), "log_loss": log_loss(labels, scores),
        "mean_probability": float(np.mean(scores)),
        "calibration": [
            {"count": int(count), "observed": float(obs), "predicted": float(pred)}
            for count, obs, pred in zip(counts[counts > 0], observed, predicted, strict=True)
        ],
    }


def select_model(results):
    """Apply the declared Brier/AP margins; never choose a model using the final holdout."""
    baseline = results["dummy"]

    def eligible(name):
        score = results[name]["calibrated"]
        return score["brier"] < baseline["brier"] and (
            score["average_precision"] > baseline["average_precision"]
        )

    logistic, xgboost = eligible("logistic"), eligible("xgboost")
    if not logistic:
        return "xgboost" if xgboost else None
    left, right = (results[name]["calibrated"] for name in ("logistic", "xgboost"))
    brier_gain = Decimal(str(left["brier"])) - Decimal(str(right["brier"]))
    ap_loss = Decimal(str(left["average_precision"])) - Decimal(str(right["average_precision"]))
    if (xgboost and brier_gain >= Decimal(SELECTION_RULE["xgboost_min_brier_gain"])
        and ap_loss <= Decimal(SELECTION_RULE["xgboost_max_ap_loss"])):
        return "xgboost"
    return "logistic"


def write_json(path, value):
    """Save reproducible JSON evidence while rejecting NaN and infinite values."""
    path.write_text(json.dumps(value, indent=2, sort_keys=True, allow_nan=False) + "\n",
                    encoding="utf-8")


def train(development, validation, test_sha256, output):
    """Fit only explicitly synthetic inputs through the existing frozen S2 research protocol."""
    return _train(development, validation, test_sha256, output)


def train_authorized(grant, output):
    """Use the approved development/validation paths; keep the final test file sealed."""
    development, validation, hashes = training_inputs(grant)
    return _train(development, validation, hashes['test'], output, approved_hashes=hashes)


def _train(development, validation, test_sha256, output, *, approved_hashes=None):
    """Fit, calibrate and freeze an offline research run without opening the final-test CSV."""
    if not HASH.fullmatch(test_sha256):
        raise ValueError("expected a SHA-256 digest for the sealed synthetic test input")
    authorized = approved_hashes is not None
    if not authorized:
        development, validation = map(synthetic_input, (development, validation))
    hashes = {"development": sha256(development), "validation": sha256(validation),
              "test": test_sha256}
    if authorized and hashes != approved_hashes:
        raise ValueError("approved input hashes changed")
    if len(set(hashes.values())) != 3:
        raise ValueError("split hashes must differ")
    if output.exists():
        raise ValueError("output already exists")
    train_x, train_y = load_data(development, authorized=authorized)
    validation_x, validation_y = load_data(validation, authorized=authorized)
    if sha256(development) != hashes["development"] or sha256(validation) != hashes["validation"]:
        raise ValueError("development or validation input changed during loading")
    # Calibration labels and selection labels are disjoint, even though both are from 2013.
    calibration, selection = partition(validation_y)
    selection_x, selection_y = validation_x.iloc[selection], validation_y.iloc[selection]

    with threadpool_limits(limits=1):
        dummy = DummyClassifier(strategy="prior").fit(train_x, train_y)
        results = {"dummy": metrics(selection_y, probabilities(dummy, selection_x))}
        fitted = {}
        for name, grid in GRIDS.items():
            search = GridSearchCV(
                pipeline(name), grid, scoring="neg_brier_score", n_jobs=1,
                cv=StratifiedKFold(FOLDS, shuffle=True, random_state=SEED), error_score="raise",
            )
            # Full pipelines are fitted inside development folds to avoid preprocessing leakage.
            search.fit(train_x, train_y)
            base = search.best_estimator_
            calibrated = CalibratedClassifierCV(FrozenEstimator(base), method="sigmoid", n_jobs=1)
            calibrated.fit(validation_x.iloc[calibration], validation_y.iloc[calibration])
            fitted[name] = calibrated
            results[name] = {
                "params": search.best_params_,
                "raw": metrics(selection_y, probabilities(base, selection_x)),
                "calibrated": metrics(selection_y, probabilities(calibrated, selection_x)),
            }

    # Use the declared validation rule; this command never opens the sealed 2014 CSV.
    winner = select_model(results)
    output.parent.mkdir(parents=True, exist_ok=True)
    with TemporaryDirectory(dir=output.parent) as temporary:
        pending = Path(temporary) / "run"
        pending.mkdir()
        write_json(pending / "selection_metrics.json", results)
        write_json(pending / "validation_indices.json", {
            "calibration": calibration.tolist(), "selection": selection.tolist(),
        })
        if winner is None:
            pending.rename(output)
            return None
        artifact = pending / ARTIFACT
        joblib.dump(fitted[winner], artifact)
        before = probabilities(fitted[winner], selection_x)
        after = probabilities(joblib.load(artifact), selection_x)
        np.testing.assert_array_equal(before, after)
        write_json(pending / "model_manifest.json", {
            "schema_version": 1, "protocol": PROTOCOL, "frozen": True,
            "scope": "authorized-local" if authorized else "synthetic-only", "model": winner, "features": FEATURES, "units": UNITS,
            "label_map": LABELS, "positive_class": 1, "term_months": 36,
            "selection_rule": SELECTION_RULE, "parameter_grids": GRIDS,
            "development_cv_folds": FOLDS, "validation_calibration_fraction": 0.5,
            "split_years": {"development": [2011, 2012], "validation": [2013], "test": [2014]},
            "missingness": {"emp_length": "Unknown", "revol_util": "train-fold median + indicator"},
            "calibration": "sigmoid", "seed": SEED, "threads": 1, "environment": environment(),
            "input_sha256": hashes, "artifact": ARTIFACT, "artifact_sha256": sha256(artifact),
            "validation_indices_sha256": sha256(pending / "validation_indices.json"),
            "selection_metrics_sha256": sha256(pending / "selection_metrics.json"),
        })
        pending.rename(output)
    return output / "model_manifest.json"


def main():
    """Dispatch an explicitly requested offline training command; serving does not call this CLI."""
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--development", type=Path)
    parser.add_argument("--validation", type=Path)
    parser.add_argument("--test-sha256")
    parser.add_argument("--output", type=Path, required=True)
    mode = parser.add_mutually_exclusive_group(required=True)
    mode.add_argument("--synthetic", action="store_true")
    mode.add_argument("--training-authorization", type=Path)
    args = parser.parse_args()
    output = output_path(args.output)
    inputs = (args.development, args.validation, args.test_sha256)
    if args.synthetic:
        if not all(inputs):
            parser.error("synthetic mode requires development, validation and test digest")
        manifest = train(*inputs, output)
    else:
        if any(inputs):
            parser.error("authorized mode uses only the fixed S1 inputs and audit metadata")
        manifest = train_authorized(args.training_authorization, output)
    if manifest is None:
        parser.exit(2, "No candidate met the selection criteria.\n")
    print(f"Frozen manifest SHA-256: {sha256(manifest)}")


if __name__ == "__main__":
    main()
