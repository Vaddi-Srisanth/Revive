"""Synthetic training and authorization tests; no frozen production model or real holdout is refitted."""

import json
from pathlib import Path

import pandas as pd
import pytest

from machine_learning.audit_raw import FEATURES
from machine_learning.evaluate import evaluate
from machine_learning.train_model import (
    SEED,
    load_data,
    partition,
    pipeline,
    sha256,
    train,
)


def fixture(path: Path, seed: int, size: int = 80) -> Path:
    rows = []
    for index in range(size):
        label = int((index + seed) % 4 == 0)
        rows.append([
            12000, 50000 + index, 10 + label * 30, "Unknown", "RENT",
            "other", 700, 0, None if index % 3 == 0 else 20, 0, 5, label,
        ])
    pd.DataFrame(rows, columns=[*FEATURES, "target"]).to_csv(path, index=False)
    return path


@pytest.mark.parametrize("system,cpu_present,expected", [
    ("Darwin", True, "xgboost-cpu"),
    ("Darwin", False, "xgboost"),
    ("Linux", True, "xgboost-cpu"),
    ("Windows", True, "xgboost-cpu"),
])
def test_environment_records_the_actual_installed_distribution(monkeypatch, system, cpu_present,
                                                              expected):
    from importlib.metadata import PackageNotFoundError

    from machine_learning import train_model

    def installed_version(name):
        if name == "xgboost-cpu" and not cpu_present:
            raise PackageNotFoundError(name)
        return "3.2.0" if name in {"xgboost", "xgboost-cpu"} else "synthetic-version"

    monkeypatch.setattr(train_model.platform, "system", lambda: system)
    monkeypatch.setattr(train_model, "version", installed_version)
    actual = train_model.environment()
    assert actual[expected] == "3.2.0"
    assert ({"xgboost", "xgboost-cpu"} - {expected}).isdisjoint(actual)


@pytest.mark.parametrize("system", ["Linux", "Windows"])
def test_missing_cpu_distribution_outside_macos_is_not_silently_substituted(monkeypatch, system):
    from importlib.metadata import PackageNotFoundError

    from machine_learning import train_model

    def missing_distribution(_name):
        raise PackageNotFoundError("synthetic-missing-package")

    monkeypatch.setattr(train_model.platform, "system", lambda: system)
    monkeypatch.setattr(train_model, "version", missing_distribution)
    with pytest.raises(PackageNotFoundError):
        train_model.environment()


def test_partition_is_disjoint_and_reproducible():
    labels = [0, 0, 0, 1] * 20
    calibration, selection = partition(labels)
    assert len(calibration) == len(selection) == 40
    assert set(calibration).isdisjoint(selection)
    assert sum(labels[index] for index in calibration) == 10
    assert tuple(map(list, partition(labels))) == (list(calibration), list(selection))


def test_schema_and_missingness(tmp_path):
    path = fixture(tmp_path / "synthetic.csv", SEED)
    features, labels = load_data(path)
    assert list(features) == list(FEATURES)
    assert set(labels) == {0, 1}
    model = pipeline("logistic")
    model.fit(features.iloc[:40], labels.iloc[:40])
    new = features.iloc[40:].copy()
    new["purpose"] = "unseen"
    new["revol_util"] = float("nan")
    assert model.predict_proba(new).shape == (40, 2)
    pd.read_csv(path).drop(columns="dti").to_csv(path, index=False)
    with pytest.raises(ValueError, match="columns"):
        load_data(path)


def test_fold_preprocessing_and_target_validation(tmp_path):
    path = fixture(tmp_path / "synthetic.csv", SEED)
    features, labels = load_data(path)
    features.loc[:39, "revol_util"] = 12
    features.loc[40:, "revol_util"] = 21
    model = pipeline("logistic").fit(features.iloc[:40], labels.iloc[:40])
    imputer = model.named_steps["features"].named_transformers_["utilisation"]
    assert imputer.statistics_[0] == 12
    frame = pd.read_csv(path)
    frame.loc[0, "target"] = 2
    frame.to_csv(path, index=False)
    with pytest.raises(ValueError, match="target"):
        load_data(path)


def test_frozen_round_trip_and_hash_guards(tmp_path, monkeypatch):
    development = fixture(tmp_path / "development.csv", 0)
    validation = fixture(tmp_path / "validation.csv", 1)
    test = fixture(tmp_path / "test.csv", 2)
    from sklearn.impute import SimpleImputer

    validation_rows = pd.read_csv(validation)
    validation_rows["revol_util"] = 21
    validation_rows.to_csv(validation, index=False)
    original_fit = SimpleImputer.fit
    fit_sizes = []

    def check_fit(self, features, *args, **kwargs):
        assert not (features == 21).any().any()
        fit_sizes.append(len(features))
        return original_fit(self, features, *args, **kwargs)

    monkeypatch.setattr(SimpleImputer, "fit", check_fit)
    output = tmp_path / "output"
    manifest = train(development, validation, sha256(test), output)
    assert min(fit_sizes) < 80 and max(fit_sizes) == 80
    metadata = json.loads(manifest.read_text())
    assert metadata["selection_rule"]["xgboost_min_brier_gain"] == "0.001"
    assert metadata["selection_rule"]["xgboost_max_ap_loss"] == "0.01"
    digest = sha256(manifest)
    report = evaluate(manifest, digest, test)
    assert report["metrics"]["average_precision"] > 0.25
    assert report["metrics"]["n"] == 80
    def unexpected_load(*args, **kwargs):
        pytest.fail("Joblib loaded before validation")

    monkeypatch.setattr("machine_learning.evaluate.joblib.load", unexpected_load)
    companion = output / "validation_indices.json"
    original_companion = companion.read_bytes()
    companion.write_bytes(original_companion + b"tamper")
    with pytest.raises(ValueError, match="validation_indices.json hash"):
        evaluate(manifest, digest, test)
    companion.write_bytes(original_companion)
    with pytest.raises(ValueError, match="manifest hash"):
        evaluate(manifest, "0" * 64, test)
    artifact = output / "revive_risk_pipeline.joblib"
    original_artifact = artifact.read_bytes()
    artifact.write_bytes(original_artifact + b"tamper")
    with pytest.raises(ValueError, match="artifact hash"):
        evaluate(manifest, digest, test)
    artifact.write_bytes(original_artifact)
    test.write_bytes(test.read_bytes() + b"tamper")
    with pytest.raises(ValueError, match="test hash"):
        evaluate(manifest, digest, test)


def test_selection_uses_inclusive_decimal_margins():
    from machine_learning.train_model import select_model

    results = {
        "dummy": {"brier": 0.25, "average_precision": 0.25},
        "logistic": {"calibrated": {"brier": 0.15, "average_precision": 0.36}},
        "xgboost": {"calibrated": {"brier": 0.149, "average_precision": 0.35}},
    }
    assert select_model(results) == "xgboost"
    results["xgboost"]["calibrated"]["average_precision"] = 0.3499
    assert select_model(results) == "logistic"
    results["logistic"]["calibrated"]["brier"] = 0.25
    results["xgboost"]["calibrated"]["brier"] = 0.25
    assert select_model(results) is None


def test_real_data_path_rejected_before_opening():
    from machine_learning.train_model import synthetic_input

    with pytest.raises(ValueError, match="real-data gate"):
        synthetic_input(Path("data/s1-review-splits/test.csv"))


def test_output_escape(tmp_path, monkeypatch):
    from machine_learning import authorization

    monkeypatch.setattr(authorization, "ARTIFACTS", tmp_path / "artifacts")
    assert authorization.output_path(tmp_path / "artifacts" / "run").name == "run"
    for path in (tmp_path / "outside", tmp_path / "artifacts" / ".." / "outside"):
        with pytest.raises(ValueError, match="artifacts"):
            authorization.output_path(path)
    assert not (tmp_path / "artifacts").exists()


def test_register_consumes_authorization(tmp_path):
    from machine_learning.authorization import evaluate_once

    register = tmp_path / "register.jsonl"
    grant = {"manifest_sha256": "a" * 64, "test_sha256": "b" * 64, "authorization_id": "review"}
    assert evaluate_once(register, grant, lambda: {"ok": True}) == {"ok": True}
    with pytest.raises(ValueError, match="already"):
        evaluate_once(register, grant, lambda: pytest.fail("duplicate executed"))
    assert [json.loads(line)["status"] for line in register.read_text().splitlines()] == [
        "started", "completed",
    ]


def test_training_grant_never_reads_test(tmp_path, monkeypatch):
    from machine_learning import authorization

    paths = {role: tmp_path / f"{role}.csv" for role in ("development", "validation", "test")}
    for role in ("development", "validation"):
        paths[role].write_text(role)
    hashes = {role: sha256(paths[role]) for role in ("development", "validation")}
    hashes["test"] = "a" * 64
    audit = tmp_path / "data_audit.json"
    audit.write_text(json.dumps({"output_sha256": {f"{role}.csv": h for role, h in hashes.items()}}))
    monkeypatch.setattr(authorization, "S1_DIRECTORY", tmp_path)
    approvals = tmp_path / "approvals"
    approvals.mkdir()
    monkeypatch.setattr(authorization, "APPROVALS", approvals)
    grant = approvals / "research.json"
    grant.write_text(json.dumps({
        "purpose": "local-educational-training", "approved_by": "synthetic owner",
        "use_basis": "fictional test", "audit_sha256": sha256(audit),
        "source": authorization.SOURCE, "scope": "retrospective-educational",
        "decision_date": "2026-11-12", "split_sha256": hashes,
    }))
    assert authorization.training_inputs(grant) == (
        paths["development"], paths["validation"], hashes,
    )
    paths["test"].write_text("sealed fictional holdout")
    paths["development"].unlink()
    paths["development"].hardlink_to(paths["test"])
    with pytest.raises(ValueError, match="holdout path"):
        authorization.training_inputs(grant)
    paths["development"].unlink()
    paths["development"].write_text("validation")
    with pytest.raises(ValueError, match="development hash"):
        authorization.training_inputs(grant)


@pytest.mark.parametrize(("logistic", "boosted", "winner"), [
    ((.2, .4), (.25, .4), "logistic"),
    ((.2, .25), (.2, .4), "xgboost"),
    ((.25, .4), (.2, .25), None),
    ((.2, .4), (.199, .39), "xgboost"),
    ((.2, .4), (.19901, .4), "logistic"),
    ((.2, .4), (.19, .38999), "logistic"),
    ((.2, .4), (.21, .5), "logistic"),
])
def test_selection_branches(logistic, boosted, winner):
    from machine_learning.train_model import select_model

    def score(pair):
        return dict(zip(("brier", "average_precision"), pair, strict=True))

    assert select_model({
        "dummy": score((.25, .25)),
        "logistic": {"calibrated": score(logistic)},
        "xgboost": {"calibrated": score(boosted)},
    }) == winner


def test_reversed_positive_class():
    import numpy as np

    from machine_learning.train_model import probabilities

    class Reversed:
        classes_ = [1, 0]

        def predict_proba(self, features):
            return np.array([[.7, .3], [.2, .8]])

    assert probabilities(Reversed(), None).tolist() == [.7, .2]


def test_authorized_training_and_evaluation(tmp_path, monkeypatch):
    import shutil
    import sys

    from sklearn.calibration import CalibratedClassifierCV

    from machine_learning import authorization, train_model
    from machine_learning import evaluate as evaluation

    data = tmp_path / "inputs"
    data.mkdir()
    development = fixture(data / "development.csv", 0)
    validation = fixture(data / "validation.csv", 1)
    sealed = fixture(tmp_path / "sealed.csv", 2)
    hashes = {path.name: sha256(path) for path in (development, validation)}
    hashes["test.csv"] = sha256(sealed)
    audit = data / "data_audit.json"
    audit.write_text(json.dumps({"output_sha256": hashes}))
    approvals = tmp_path / "approvals"
    approvals.mkdir()
    monkeypatch.setattr(authorization, "APPROVALS", approvals)
    training_grant = approvals / "research.json"
    training_grant.write_text(json.dumps({
        "purpose": "local-educational-training", "approved_by": "test owner",
        "use_basis": "synthetic fixture", "audit_sha256": sha256(audit),
        "source": authorization.SOURCE, "scope": "retrospective-educational",
        "decision_date": "2026-11-12",
        "split_sha256": {name.removesuffix(".csv"): digest for name, digest in hashes.items()},
    }))
    output = tmp_path / "artifacts" / "run"
    monkeypatch.setattr(authorization, "ARTIFACTS", output.parent)
    monkeypatch.setattr(authorization, "S1_DIRECTORY", data)
    monkeypatch.setattr(evaluation, "S1_DIRECTORY", data)
    register = tmp_path / "register.jsonl"
    monkeypatch.setattr(evaluation, "REGISTER", register)
    observed = {"calibration": [], "selection": []}
    original_fit = CalibratedClassifierCV.fit
    original_metrics = train_model.metrics

    def calibration_spy(self, features, labels, *args, **kwargs):
        observed["calibration"].append(set(labels.index))
        return original_fit(self, features, labels, *args, **kwargs)

    def selection_spy(labels, scores):
        observed["selection"].append(set(labels.index))
        return original_metrics(labels, scores)

    monkeypatch.setattr(CalibratedClassifierCV, "fit", calibration_spy)
    monkeypatch.setattr(train_model, "metrics", selection_spy)
    train_args = ["train", "--training-authorization", str(training_grant), "--output", str(output)]
    monkeypatch.setattr(sys, "argv", [*train_args, "--development", str(sealed)])
    with pytest.raises(SystemExit):
        train_model.main()
    assert not output.exists()
    monkeypatch.setattr(sys, "argv", train_args)
    train_model.main()
    manifest = output / "model_manifest.json"
    assert len(observed["calibration"]) == 2 and len(observed["selection"]) == 5
    indices = json.loads((output / "validation_indices.json").read_text())
    assert all(rows == set(indices["calibration"]) for rows in observed["calibration"])
    assert all(rows == set(indices["selection"]) for rows in observed["selection"])
    assert not observed["calibration"][0] & observed["selection"][0]
    assert not (data / "test.csv").exists()

    sealed.rename(data / "test.csv")
    final_grant = approvals / "evaluation.json"
    final_grant.write_text(json.dumps({
        "purpose": "final-evaluation", "approved_by": "test reviewer",
        "authorization_id": "final-1", "manifest_sha256": sha256(manifest),
        "test_sha256": hashes["test.csv"],
    }))

    def run(grant, location):
        monkeypatch.setattr(sys, "argv", [
            "evaluate", "--manifest", str(location), "--manifest-sha256", sha256(location),
            "--evaluation-authorization", str(grant),
        ])
        evaluation.main()

    with pytest.raises(ValueError, match="approval path"):
        run(training_grant, manifest)
    assert not register.exists() and not (output / "final_metrics.json").exists()
    original = manifest.read_bytes()
    manifest.write_bytes(original + b"tamper")
    with pytest.raises(SystemExit):
        run(final_grant, manifest)
    assert not register.exists() and not (output / "final_metrics.json").exists()
    manifest.write_bytes(original)
    run(final_grant, manifest)
    copied = output.parent / "copied"
    shutil.copytree(output, copied, ignore=shutil.ignore_patterns("final_metrics.json"))
    (data / "test.csv").unlink()
    with pytest.raises(ValueError, match="already recorded"):
        run(final_grant, copied / manifest.name)
    assert not (copied / "final_metrics.json").exists()


def test_no_winner_keeps_evidence_without_artifact(tmp_path, monkeypatch):
    from machine_learning import train_model

    paths = [fixture(tmp_path / f"{index}.csv", index) for index in range(3)]
    monkeypatch.setattr(train_model, "select_model", lambda results: None)
    output = tmp_path / "run"
    assert train(*paths[:2], sha256(paths[2]), output) is None
    assert {path.name for path in output.iterdir()} == {
        "selection_metrics.json", "validation_indices.json",
    }


@pytest.mark.parametrize("root_link", [False, True])
def test_artifact_link_escape(tmp_path, monkeypatch, root_link):
    import os
    import subprocess

    from machine_learning import authorization

    root = tmp_path / "artifacts"
    outside = tmp_path / "outside"
    outside.mkdir()
    link = root if root_link else root / "redirect"
    if not root_link:
        root.mkdir()
    monkeypatch.setattr(authorization, "ARTIFACTS", root)
    junction = False
    try:
        link.symlink_to(outside, target_is_directory=True)
    except OSError:
        if os.name != "nt":
            raise
        result = subprocess.run(
            ["cmd", "/c", "mklink", "/J", str(link), str(outside)], capture_output=True
        )
        if result.returncode:
            pytest.skip("this environment cannot create a Windows symlink or junction")
        junction = True
    try:
        with pytest.raises(ValueError, match="artifacts"):
            authorization.output_path(link / "run")
        assert not list(outside.iterdir())
    finally:
        if junction:
            link.rmdir()
        else:
            link.unlink()


def test_real_holdout_cannot_be_reused_with_another_manifest(tmp_path):
    from machine_learning.authorization import evaluate_once

    register = tmp_path / "register.jsonl"
    grant = {"manifest_sha256": "a" * 64, "test_sha256": "b" * 64,
             "holdout_id": "lendingclub-2014", "authorization_id": "first"}
    evaluate_once(register, grant, lambda: None)
    with pytest.raises(ValueError, match="already"):
        evaluate_once(register, grant | {"manifest_sha256": "c" * 64},
                      lambda: pytest.fail("holdout was reopened"))


def test_interrupted_report_is_not_published(tmp_path, monkeypatch):
    from machine_learning import evaluate as evaluation

    def interrupted(report, handle, **kwargs):
        handle.write("{")
        raise KeyboardInterrupt

    monkeypatch.setattr(evaluation.json, "dump", interrupted)
    with pytest.raises(KeyboardInterrupt):
        evaluation.publish_metrics(tmp_path / "final_metrics.json", {})
    assert not list(tmp_path.iterdir())


def test_malformed_register_fails_closed(tmp_path):
    from machine_learning.authorization import evaluate_once

    register = tmp_path / "register.jsonl"
    register.write_text('{"status":')
    with pytest.raises(ValueError, match="register"):
        evaluate_once(register, {"manifest_sha256": "a" * 64},
                      lambda: pytest.fail("evaluation executed"))
    assert register.read_text() == '{"status":'
    assert not register.with_suffix(".lock").exists()


def test_approval_path_checked_before_open(tmp_path, monkeypatch):
    from machine_learning import authorization

    monkeypatch.setattr(authorization, "APPROVALS", tmp_path / "approvals", raising=False)
    with pytest.raises(ValueError, match="approval path"):
        authorization.grant_record(tmp_path / "test.csv", "final-evaluation", ())
