"""Load the approved local bundle and score the exact feature contract."""

import hashlib
import io
import json
from dataclasses import dataclass
from pathlib import Path

import joblib
import pandas as pd
from threadpoolctl import threadpool_limits

from ml.train_model import LABELS, UNITS, environment, probabilities

from .schemas import MODEL_FEATURES

ROOT = Path(__file__).resolve().parents[2]
RUN = ROOT / "artifacts/s2-local-2026-11-12"
AUDIT = ROOT / "data/s1-review-splits/data_audit.json"
MANIFEST_HASH = "4003c53f5f39212cd3a2f2e344d2a0eca67b9a885409b6385ac63dcb41166795"
AUDIT_HASH = "186757535594612b5cc3262c9c906a3a040114b1555907a05dfcb15be7a4b545"


def verified_bytes(path: Path, expected: str) -> bytes:
    data = path.read_bytes()
    if hashlib.sha256(data).hexdigest() != expected:
        raise ValueError("bundle digest mismatch")
    return data


@dataclass
class ModelBundle:
    model: object
    version: str
    support: dict

    def predict(self, features: dict) -> float:
        frame = pd.DataFrame([features], columns=MODEL_FEATURES)
        frame["revol_util"] = frame["revol_util"].astype(float)
        return float(probabilities(self.model, frame)[0])


def load_bundle(run: Path = RUN, audit: Path = AUDIT) -> ModelBundle:
    manifest = json.loads(verified_bytes(run / "model_manifest.json", MANIFEST_HASH))
    required = {
        "schema_version": 1, "features": list(MODEL_FEATURES), "units": UNITS,
        "label_map": LABELS, "positive_class": 1, "term_months": 36,
        "protocol": "revive-s2-v1", "scope": "authorized-local", "frozen": True,
        "model": "logistic", "calibration": "sigmoid", "environment": environment(),
        "artifact": "revive_risk_pipeline.joblib",
    }
    if any(manifest.get(key) != value for key, value in required.items()):
        raise ValueError("invalid model manifest")
    evidence = json.loads(verified_bytes(audit, AUDIT_HASH))
    if evidence["output_sha256"]["development.csv"] != manifest["input_sha256"]["development"]:
        raise ValueError("development support mismatch")
    artifact = verified_bytes(run / required["artifact"], manifest["artifact_sha256"])
    model = joblib.load(io.BytesIO(artifact))
    if (list(model.feature_names_in_) != list(MODEL_FEATURES)
        or len(model.classes_) != 2 or set(model.classes_) != {0, 1}):
        raise ValueError("incompatible fitted model")
    return ModelBundle(model, f"revive-s2-v1-{MANIFEST_HASH[:12]}", evidence["development"])


def limit_native_threads():
    return threadpool_limits(limits=1)
