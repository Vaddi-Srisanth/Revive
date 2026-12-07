"""Development/validation-only experiments. No production model or holdout reads."""

# HUMAN READING MAP
# This is offline machine-learning/data source, not a browser prediction endpoint.
# Development/validation-only experiments. No production model or holdout reads.
# Read the named functions and the guarded CLI at the bottom; importing does not request real training.
# Real data requires the existing authorization; do not reopen the consumed 2014 final holdout.
# The running app uses the separate frozen artifact, which this organization task never rewrites.

import argparse
import json
from datetime import UTC, datetime
from pathlib import Path
from time import perf_counter

import numpy as np
from sklearn.calibration import CalibratedClassifierCV
from sklearn.compose import ColumnTransformer
from sklearn.decomposition import PCA
from sklearn.dummy import DummyClassifier
from sklearn.ensemble import RandomForestClassifier, StackingClassifier
from sklearn.frozen import FrozenEstimator
from sklearn.impute import SimpleImputer
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import (
    average_precision_score,
    brier_score_loss,
    log_loss,
    roc_auc_score,
)
from sklearn.model_selection import StratifiedKFold
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import OneHotEncoder, StandardScaler
from threadpoolctl import threadpool_limits

from machine_learning.audit_raw import CATEGORIES, FEATURES, NUMERIC, sha256
from machine_learning.authorization import APPROVALS, training_inputs
from machine_learning.train_model import (
    environment,
    load_data,
    partition,
    pipeline,
    probabilities,
)

ROOT = Path(__file__).resolve().parents[2]
OUTPUT_ROOT = ROOT / "artifacts" / "s9-research"
PROTOCOL = "revive-s9-development-validation-v1"
SEED = 42
RF_PARAMS = {
    "n_estimators": 100, "max_depth": 8, "min_samples_leaf": 20,
    "max_features": "sqrt", "n_jobs": 1, "random_state": SEED,
}


def output_path(path: Path) -> Path:
    """Only a new direct descendant of the private S9 artifact directory is writable."""
    absolute = path.absolute()
    resolved = absolute.resolve()
    root = OUTPUT_ROOT.absolute()
    if (".." in path.parts or root.resolve() != root or absolute != resolved
            or resolved.parent != root or resolved == root or resolved.exists()):
        raise ValueError("output must be a new run directly inside artifacts/s9-research/")
    return resolved


def candidates(*, include_pca: bool = False, include_stacking: bool = False) -> dict:
    """Fixed recipes, with preprocessing fit separately inside every estimator."""
    logistic = pipeline("logistic").set_params(model__C=0.1)
    forest = pipeline("logistic").set_params(
        model=RandomForestClassifier(**RF_PARAMS), features__numeric="passthrough",
    )
    models = {"logistic_s2_recipe": logistic, "random_forest": forest}
    if include_stacking:
        models["stacking_logistic_forest"] = StackingClassifier(
            estimators=[("logistic", logistic), ("forest", forest)],
            final_estimator=LogisticRegression(C=1.0, max_iter=1000, random_state=SEED),
            cv=StratifiedKFold(n_splits=3, shuffle=True, random_state=SEED),
            stack_method="predict_proba", passthrough=False, n_jobs=1,
        )
    if include_pca:
        for name, reduction in (("logistic_scaled_control", "passthrough"),
                                ("logistic_numeric_pca6", PCA(n_components=6, svd_solver="full"))):
            # Matched arms differ only in PCA. Category one-hots never enter PCA.
            numeric = Pipeline([
                ("impute", SimpleImputer(strategy="median", add_indicator=True,
                                        keep_empty_features=True)),
                ("scale", StandardScaler()), ("reduce", reduction),
            ])
            features = ColumnTransformer([
                ("numeric", numeric, list(NUMERIC)),
                ("categorical", OneHotEncoder(handle_unknown="ignore"), list(CATEGORIES)),
            ])
            models[name] = Pipeline([
                ("features", features),
                ("model", LogisticRegression(C=0.1, max_iter=1000, random_state=SEED)),
            ])
    return models


def measured_metrics(labels, scores) -> dict:
    """Fixed ten equal-width bins, including empty bins; never an accuracy claim."""
    labels = np.asarray(labels, dtype=int)
    scores = np.asarray(scores, dtype=float)
    if (labels.ndim != 1 or scores.shape != labels.shape or set(labels) != {0, 1}
            or not np.isfinite(scores).all() or ((scores < 0) | (scores > 1)).any()):
        raise ValueError("metrics require both binary classes and finite probabilities")
    bins = np.minimum((scores * 10).astype(int), 9)
    calibration = []
    ece = 0.0
    for index in range(10):
        selected = bins == index
        count = int(np.sum(selected))
        observed = float(np.mean(labels[selected])) if count else None
        predicted = float(np.mean(scores[selected])) if count else None
        if count:
            ece += count / len(labels) * abs(observed - predicted)
        calibration.append({
            "lower": index / 10, "upper": (index + 1) / 10, "count": count,
            "observed": observed, "predicted": predicted,
        })
    return {
        "n": len(labels), "positive_count": int(np.sum(labels)),
        "prevalence": float(np.mean(labels)), "mean_probability": float(np.mean(scores)),
        "roc_auc": float(roc_auc_score(labels, scores)),
        "average_precision": float(average_precision_score(labels, scores)),
        "brier": float(brier_score_loss(labels, scores)),
        "log_loss": float(log_loss(labels, scores)),
        "mean_prediction_minus_observed_pp": float(100 * (np.mean(scores) - np.mean(labels))),
        "expected_calibration_error_10bins": float(ece), "calibration": calibration,
    }


def compare(development_x, development_y, validation_x, validation_y, *,
            include_pca=False, include_stacking=False):
    """All base fitting is pre-2013; calibration and selection rows are disjoint."""
    if tuple(development_x.columns) != FEATURES or tuple(validation_x.columns) != FEATURES:
        raise ValueError("feature columns must exactly match the frozen eleven-input order")
    # These reused 2013 reporting rows are exploratory evidence, not a new untouched test set.
    calibration, selection = partition(validation_y)
    selection_x, selection_y = validation_x.iloc[selection], validation_y.iloc[selection]
    results = {}
    with threadpool_limits(limits=1):
        dummy = DummyClassifier(strategy="prior").fit(development_x, development_y)
        results["dummy"] = {"raw": measured_metrics(selection_y, probabilities(dummy, selection_x))}
        for name, model in candidates(include_pca=include_pca,
                                      include_stacking=include_stacking).items():
            started = perf_counter()
            model.fit(development_x, development_y)
            calibrated = CalibratedClassifierCV(FrozenEstimator(model), method="sigmoid", n_jobs=1)
            calibrated.fit(validation_x.iloc[calibration], validation_y.iloc[calibration])
            results[name] = {
                "raw": measured_metrics(selection_y, probabilities(model, selection_x)),
                "calibrated": measured_metrics(selection_y, probabilities(calibrated, selection_x)),
                "elapsed_seconds": perf_counter() - started,
            }
    return results, {"calibration": calibration.tolist(), "selection": selection.tolist()}


def protocol(*, include_pca=False, include_stacking=False) -> dict:
    """Record fixed design before fitting. No post-hoc winner replaces production."""
    return {
        "id": PROTOCOL, "seed": SEED, "threads": 1, "features": list(FEATURES),
        "development_years": [2011, 2012], "validation_years": [2013],
        "holdout": "2014 remains sealed; no holdout file or evaluation register read/written",
        "calibration": "sigmoid on S2 seed42 stratified 50% of 2013",
        "evaluation": "remaining disjoint 50% of 2013; exploratory reused selection data",
        "logistic_s2_recipe": {"C": 0.1, "max_iter": 1000, "random_state": SEED},
        "random_forest": RF_PARAMS, "pca_requested": include_pca,
        "pca_control": "Matched all-numeric impute/scale LR with/without six numeric PCs",
        "stacking": {
            "requested": include_stacking,
            "base_estimators": ["logistic_s2_recipe", "random_forest"],
            "meta_estimator": {"model": "LogisticRegression", "C": 1.0,
                               "max_iter": 1000, "random_state": SEED},
            "OOF": "3 shuffled stratified development-only folds, seed42; NOT chronological OOF",
            "pipeline_fit": "Full preprocessing+base model refit within each development fold",
            "primary_temporal_boundary": "All OOF/meta fitting is2011-12; only calibration/evaluation is2013",
            "justification": "Bounded two-model comparison; test whether OOF combination improves calibration/discrimination",
            "caveat": "Feature-only splits omit dates; no row-order chronology is inferred",
        },
        "production_selection": "NONE; experimental estimates never selectable by the API",
        "limitations": [
            "S2 selected Logistic C on this 2013 selection set; these are exploratory comparisons.",
            "No independent new test cohort, confidence intervals or significance test.",
            "Historical funded/resolved US 36-month loans; no approval or causal claim.",
            "No hyperparameter search or post-hoc parameter changes in this fixed S9 run.",
        ],
    }


def write_json(path: Path, value: dict) -> None:
    """Atomically publish private aggregate records, with no model serialization."""
    temporary = path.with_suffix(path.suffix + ".pending")
    temporary.write_text(json.dumps(value, indent=2, sort_keys=True, allow_nan=False) + "\n")
    temporary.chmod(0o600)
    temporary.replace(path)


def run(grant: Path, output: Path, *, include_pca=False, include_stacking=False) -> dict:
    """Canonical approved inputs only; create aggregate records, never model binaries."""
    output = output_path(output)
    development, validation, approved_hashes = training_inputs(grant)
    # The authorization helper reads hashes/metadata only for the sealed role.
    # Only these two canonical files reach the loader, never a caller-supplied CSV.
    inputs = {"development": development, "validation": validation}
    expected = {role: approved_hashes[role] for role in inputs}
    for role, path in inputs.items():
        if sha256(path) != expected[role]:
            raise ValueError("approved development/validation hash mismatch")
    dev_x, dev_y = load_data(development, authorized=True)
    val_x, val_y = load_data(validation, authorized=True)
    for role, path in inputs.items():
        if sha256(path) != expected[role]:
            raise ValueError("development/validation changed while loading")
    declared = protocol(include_pca=include_pca, include_stacking=include_stacking)
    # Publish the declared protocol before any fit. An interrupted run stays visible
    # and cannot silently be overwritten or retried under the same output name.
    output.parent.mkdir(parents=True, exist_ok=True)
    output.mkdir(mode=0o700)
    write_json(output / "protocol.json", declared)
    write_json(output / "run_state.json", {"status": "started", "utc": datetime.now(UTC).isoformat()})
    try:
        results, indices = compare(dev_x, dev_y, val_x, val_y,
                                   include_pca=include_pca, include_stacking=include_stacking)
    except BaseException:
        write_json(output / "run_state.json", {"status": "failed", "utc": datetime.now(UTC).isoformat()})
        raise
    report = {
        "protocol": declared, "scope": "authorized-experimental-only", "utc": datetime.now(UTC).isoformat(),
        "environment": environment(), "input_sha256": expected,
        "development_n": len(dev_y), "validation_n": len(val_y), "results": results,
        "workflow_sha256": sha256(Path(__file__)), "models_persisted": False,
        "production_changed": False, "holdout_opened": False,
    }
    write_json(output / "comparison.json", report)
    write_json(output / "validation_indices.json", indices)
    write_json(output / "run_state.json", {"status": "completed", "utc": datetime.now(UTC).isoformat()})
    return report


def main(argv=None) -> int:
    """Run optional private development/validation experiments without changing the live model."""
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--research-authorization", type=Path, default=APPROVALS / "research.json")
    parser.add_argument("--output", required=True, type=Path)
    parser.add_argument("--include-pca", action="store_true")
    parser.add_argument("--include-stacking", action="store_true")
    args = parser.parse_args(argv)
    try:
        report = run(args.research_authorization, args.output, include_pca=args.include_pca,
                     include_stacking=args.include_stacking)
    except (ValueError, OSError, KeyError) as error:
        parser.exit(2, f"S9 experimental research blocked: {error}\n")
    print(f"S9 experimental comparison completed on {report['development_n']} development and "
          f"{report['validation_n']} validation rows. No production model or holdout changed.")
    return 0
