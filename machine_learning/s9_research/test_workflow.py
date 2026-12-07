"""Synthetic tests only; never read the project's real partitions or model."""

import json

import numpy as np
import pandas as pd
import pytest
from sklearn.pipeline import Pipeline

from machine_learning.audit_raw import FEATURES, sha256
from machine_learning.s9_research import workflow as w
from machine_learning.train_model import load_data, partition, probabilities


def fictional(seed=42, size=120):
    rng = np.random.default_rng(seed)
    labels = np.tile([0, 0, 0, 1], size // 4)
    frame = pd.DataFrame({
        "loan_amnt": rng.integers(5000, 15000, size),
        "annual_inc": rng.integers(40000, 100000, size),
        "dti": rng.uniform(5, 20, size) + labels * 10,
        "emp_length": ["5 years"] * size, "home_ownership": ["RENT"] * size,
        "purpose": ["other"] * size,
        "fico_range_low": rng.integers(600, 750, size),
        "delinq_2yrs": rng.integers(0, 3, size),
        "revol_util": rng.uniform(10, 60, size),
        "inq_last_6mths": rng.integers(0, 4, size),
        "open_acc": rng.integers(1, 10, size),
    }, columns=FEATURES)
    frame.loc[::7, "revol_util"] = float("nan")
    return frame, pd.Series(labels)


def csv_fixture(path, seed):
    x, y = fictional(seed)
    x.assign(target=y).to_csv(path, index=False)
    return path


def test_fixed_baseline_forest_and_pca_controls():
    models = w.candidates(include_pca=True, include_stacking=True)
    assert set(models) == {"logistic_s2_recipe", "random_forest", "stacking_logistic_forest",
                           "logistic_scaled_control", "logistic_numeric_pca6"}
    assert models["logistic_s2_recipe"].get_params()["model__C"] == 0.1
    for key, value in w.RF_PARAMS.items():
        assert models["random_forest"].get_params()[f"model__{key}"] == value
    for name in ("logistic_scaled_control", "logistic_numeric_pca6"):
        assert models[name].named_steps["features"].transformers[1][2] == list(w.CATEGORIES)
    pca = models["logistic_numeric_pca6"].get_params()["features__numeric__reduce"]
    assert pca.n_components == 6 and pca.svd_solver == "full"
    assert models["logistic_scaled_control"].get_params()["features__numeric__reduce"] == "passthrough"


def test_stacking_folds_have_disjoint_oof_and_no_validation():
    x, y = fictional()
    stacking = w.candidates(include_stacking=True)["stacking_logistic_forest"]
    predictions = []
    for train, held in stacking.cv.split(x, y):
        assert set(train).isdisjoint(held)
        assert set(train) | set(held) == set(range(len(x)))
        predictions.extend(held)
    assert sorted(predictions) == list(range(len(x)))
    assert stacking.cv.n_splits == 3 and stacking.cv.shuffle and stacking.cv.random_state == 42
    assert not stacking.passthrough and stacking.stack_method == "predict_proba"
    assert all(isinstance(estimator, Pipeline) for _, estimator in stacking.estimators)


def test_training_preprocessing_never_fit_on_validation(monkeypatch):
    dev_x, dev_y = fictional()
    val_x, val_y = fictional(43)
    val_x["loan_amnt"] = 1_000_000
    fits = []
    original_fit = Pipeline.fit

    def checked_fit(self, x, *args, **kwargs):
        if isinstance(x, pd.DataFrame) and "loan_amnt" in x:
            assert x["loan_amnt"].max() < 1_000_000
            fits.append(len(x))
        return original_fit(self, x, *args, **kwargs)

    monkeypatch.setattr(Pipeline, "fit", checked_fit)
    results, indices = w.compare(dev_x, dev_y, val_x, val_y,
                                 include_pca=True, include_stacking=True)
    assert {80, 120}.issubset(fits)
    calibration, selection = partition(val_y)
    assert indices == {"calibration": calibration.tolist(), "selection": selection.tolist()}
    assert set(indices["calibration"]).isdisjoint(indices["selection"])
    for name, scores in results.items():
        for field in ("raw",) if name == "dummy" else ("raw", "calibrated"):
            assert scores[field]["n"] == 60
            assert sum(row["count"] for row in scores[field]["calibration"]) == 60


def test_probabilities_are_repeatable_and_positive_class_is_one():
    x, y = fictional()
    for name in ("logistic_s2_recipe", "random_forest", "stacking_logistic_forest"):
        first = w.candidates(include_stacking=True)[name].fit(x, y)
        second = w.candidates(include_stacking=True)[name].fit(x, y)
        np.testing.assert_array_equal(probabilities(first, x), probabilities(second, x))
        np.testing.assert_array_equal(probabilities(first, x), first.predict_proba(x)[:, list(first.classes_).index(1)])


def test_metrics_calibration_zero_and_one_are_real_scores():
    actual = w.measured_metrics([0, 1], [0, 1])
    assert actual["brier"] == 0 and actual["roc_auc"] == 1
    assert actual["average_precision"] == 1 and actual["expected_calibration_error_10bins"] == 0
    assert actual["calibration"][0]["count"] == actual["calibration"][9]["count"] == 1
    assert actual["calibration"][1]["observed"] is None


@pytest.mark.parametrize("scores", [[float("nan"), .5], [float("inf"), .5], [-.1, .5], [.1, 1.1], [.1]])
def test_metrics_reject_invalid_outputs(scores):
    with pytest.raises(ValueError, match="finite probabilities"):
        w.measured_metrics([0, 1], scores)


def test_feature_schema_rejected_before_fit():
    x, y = fictional()
    with pytest.raises(ValueError, match="eleven-input order"):
        w.compare(x.iloc[:, ::-1], y, x, y)


def test_output_refuses_production_ancestors_overwrite_and_symlinks(tmp_path, monkeypatch):
    root = tmp_path / "artifacts" / "s9-research"
    root.mkdir(parents=True)
    monkeypatch.setattr(w, "OUTPUT_ROOT", root)
    assert w.output_path(root / "new-run") == root / "new-run"
    (root / "existing").mkdir()
    try:
        (root / "alias").symlink_to(tmp_path, target_is_directory=True)
    except OSError:
        pytest.skip("Creating symlinks is unavailable in this Windows account")
    for path in (root, root / "existing", root / "alias", root.parent / "s2-local-2026-11-12",
                 tmp_path / "data", root / ".." / "escaped", root / "nested" / "run"):
        with pytest.raises(ValueError, match="new run directly inside"):
            w.output_path(path)


def test_run_writes_protocol_before_fit_and_reads_only_approved_two_inputs(tmp_path, monkeypatch):
    root = tmp_path / "artifacts" / "s9-research"
    monkeypatch.setattr(w, "OUTPUT_ROOT", root)
    dev = csv_fixture(tmp_path / "fictional_development.csv", 42)
    val = csv_fixture(tmp_path / "fictional_validation.csv", 43)
    hashes = {"development": sha256(dev), "validation": sha256(val), "test": "a" * 64}
    monkeypatch.setattr(w, "training_inputs", lambda _: (dev, val, hashes))
    reads = []

    def checked_load(path, *, authorized):
        assert authorized and path in {dev, val}
        reads.append(path)
        return load_data(path, authorized=True)

    monkeypatch.setattr(w, "load_data", checked_load)
    original_compare = w.compare
    output = root / "synthetic-test-run"

    def checked_compare(*args, **kwargs):
        assert json.loads((output / "protocol.json").read_text())["id"] == w.PROTOCOL
        assert json.loads((output / "run_state.json").read_text())["status"] == "started"
        return original_compare(*args, **kwargs)

    monkeypatch.setattr(w, "compare", checked_compare)
    report = w.run(tmp_path / "fictional-grant.json", output)
    assert reads == [dev, val]
    assert set(report["input_sha256"]) == {"development", "validation"}
    assert not report["models_persisted"] and not report["production_changed"] and not report["holdout_opened"]
    assert json.loads((output / "run_state.json").read_text())["status"] == "completed"
    assert {p.name for p in output.iterdir()} == {"protocol.json", "comparison.json", "validation_indices.json", "run_state.json"}
    with pytest.raises(ValueError, match="new run directly inside"):
        w.run(tmp_path / "fictional-grant.json", output)


def test_input_tamper_blocks_before_fit_or_output(tmp_path, monkeypatch):
    root = tmp_path / "artifacts" / "s9-research"
    monkeypatch.setattr(w, "OUTPUT_ROOT", root)
    dev = csv_fixture(tmp_path / "fictional_development.csv", 42)
    val = csv_fixture(tmp_path / "fictional_validation.csv", 43)
    monkeypatch.setattr(w, "training_inputs", lambda _: (dev, val, {"development": "a" * 64, "validation": sha256(val)}))
    with pytest.raises(ValueError, match="hash mismatch"):
        w.run(tmp_path / "fictional-grant.json", root / "blocked")
    assert not root.exists()


def test_failed_fit_retains_protocol_and_failed_state(tmp_path, monkeypatch):
    root = tmp_path / "artifacts" / "s9-research"
    monkeypatch.setattr(w, "OUTPUT_ROOT", root)
    dev = csv_fixture(tmp_path / "fictional_development.csv", 42)
    val = csv_fixture(tmp_path / "fictional_validation.csv", 43)
    monkeypatch.setattr(w, "training_inputs", lambda _: (dev, val, {"development": sha256(dev), "validation": sha256(val)}))

    def failed(*_, **__):
        raise ValueError("synthetic resource failure")

    monkeypatch.setattr(w, "compare", failed)
    with pytest.raises(ValueError, match="synthetic resource failure"):
        w.run(tmp_path / "fictional-grant.json", root / "failed-run")
    assert json.loads((root / "failed-run" / "run_state.json").read_text())["status"] == "failed"
    assert (root / "failed-run" / "protocol.json").is_file()
    assert not (root / "failed-run" / "comparison.json").exists()


def test_missing_grant_fails_without_opening_any_data(tmp_path, monkeypatch):
    root = tmp_path / "artifacts" / "s9-research"
    monkeypatch.setattr(w, "OUTPUT_ROOT", root)
    with pytest.raises(ValueError, match="approval path"):
        w.run(tmp_path / "not-an-owner-grant.json", root / "blocked")
    assert not root.exists()


def test_no_holdout_input_or_production_model_cli_option():
    import inspect

    source = inspect.getsource(w)
    assert "joblib.load" not in source and "joblib.dump" not in source
    assert 'add_argument("--test' not in source
    assert "evaluate_once" not in source and '"test.csv"' not in source
    for flag in ("--test", "--development", "--validation", "--model"):
        with pytest.raises(SystemExit) as error:
            w.main(["--output", "unused", flag, "never-read"])
        assert error.value.code == 2
