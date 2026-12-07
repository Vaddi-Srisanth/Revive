"""Synthetic runtime-compatibility checks; no real model or holdout is opened."""

import pytest

from backend.app import model_loading

RECORDED = {"python": "3.13.3", "numpy": "2.5.4", "xgboost-cpu": "3.2.0"}
MACOS_RUNTIME = {"python": "3.13.3", "numpy": "2.5.4", "xgboost": "3.2.0"}


def test_exact_legacy_environment_remains_supported(monkeypatch):
    monkeypatch.setattr(model_loading.platform, "system", lambda: "Linux")
    assert model_loading.compatible_runtime_environment(RECORDED, dict(RECORDED))


def test_macos_same_version_distribution_alias_does_not_mutate_manifest(monkeypatch):
    monkeypatch.setattr(model_loading.platform, "system", lambda: "Darwin")
    before = dict(RECORDED)
    assert model_loading.compatible_runtime_environment(RECORDED, MACOS_RUNTIME)
    assert RECORDED == before


@pytest.mark.parametrize("system", ["Linux", "Windows"])
def test_other_operating_systems_cannot_use_distribution_alias(monkeypatch, system):
    monkeypatch.setattr(model_loading.platform, "system", lambda: system)
    assert not model_loading.compatible_runtime_environment(RECORDED, MACOS_RUNTIME)


@pytest.mark.parametrize("runtime", [
    MACOS_RUNTIME | {"xgboost": "3.2.1"},
    MACOS_RUNTIME | {"python": "3.13.9"},
    MACOS_RUNTIME | {"numpy": "changed"},
    MACOS_RUNTIME | {"xgboost-cpu": "3.2.0"},
    MACOS_RUNTIME | {"unexpected-package": "1"},
    {"python": "3.13.3", "xgboost": "3.2.0"},
    None,
])
def test_macos_alias_rejects_any_other_runtime_difference(monkeypatch, runtime):
    monkeypatch.setattr(model_loading.platform, "system", lambda: "Darwin")
    assert not model_loading.compatible_runtime_environment(RECORDED, runtime)


def test_wrong_historical_version_is_not_normalized(monkeypatch):
    monkeypatch.setattr(model_loading.platform, "system", lambda: "Darwin")
    assert not model_loading.compatible_runtime_environment(
        RECORDED | {"xgboost-cpu": "3.1.0"}, MACOS_RUNTIME,
    )


def test_logistic_application_import_does_not_require_native_xgboost():
    """Simulate an unavailable native XGBoost import in a clean interpreter."""
    import subprocess
    import sys
    from pathlib import Path

    code = """
import sys
sys.modules['xgboost'] = None
from backend.app.main import create_app
from backend.app.model_loading import load_bundle
from machine_learning.train_model import pipeline
assert create_app and load_bundle
assert pipeline('logistic').named_steps['model'].__class__.__name__ == 'LogisticRegression'
try:
    pipeline('xgboost')
except ModuleNotFoundError:
    pass
else:
    raise AssertionError('The optional XGBoost branch should require its dependency')
"""
    completed = subprocess.run(
        [sys.executable, "-c", code], cwd=Path(__file__).resolve().parents[2],
        capture_output=True, text=True, timeout=30,
    )
    assert completed.returncode == 0, completed.stderr
