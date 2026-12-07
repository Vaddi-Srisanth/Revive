"""Load the approved local bundle and score the exact feature contract."""

# HUMAN READING MAP
# START HERE for the single trusted serving model loader and predict method.
# load_bundle checks manifest, runtime and audit identity, then verifies artifact bytes before Joblib can execute them.
# ModelBundle.predict receives eleven ordered fields and returns the real class-one probability.
# The private artifacts stay outside the frontend allowlist; no browser key or supplied model upload is used.

import hashlib
import io
import json
import platform
from dataclasses import dataclass
from pathlib import Path

import joblib
import pandas as pd
from threadpoolctl import threadpool_limits

from machine_learning.train_model import LABELS, UNITS, environment, probabilities

from .schemas import MODEL_FEATURES

ROOT = Path(__file__).resolve().parents[2]
RUN = ROOT / "artifacts/s2-local-2026-11-12"
AUDIT = ROOT / "data/s1-review-splits/data_audit.json"
MANIFEST_HASH = "4003c53f5f39212cd3a2f2e344d2a0eca67b9a885409b6385ac63dcb41166795"
AUDIT_HASH = "186757535594612b5cc3262c9c906a3a040114b1555907a05dfcb15be7a4b545"


def verified_bytes(path: Path, expected: str) -> bytes:
    """Check the expected SHA-256 before any file bytes are trusted."""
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
        # Preserve the saved eleven-feature order; preprocessing stays inside the frozen pipeline.
        frame = pd.DataFrame([features], columns=MODEL_FEATURES)
        frame["revol_util"] = frame["revol_util"].astype(float)
        return float(probabilities(self.model, frame)[0])


def compatible_runtime_environment(recorded: dict, runtime: dict) -> bool:
    """Allow only the documented macOS XGBoost distribution-name alias at version 3.2.0."""
    if not isinstance(recorded, dict) or not isinstance(runtime, dict):
        return False
    if recorded == runtime:
        return True
    if platform.system() != "Darwin":
        return False
    if (recorded.get("xgboost-cpu") != "3.2.0" or "xgboost" in recorded
            or runtime.get("xgboost") != "3.2.0" or "xgboost-cpu" in runtime):
        return False
    # Every other Python/package pin must still match the untouched frozen manifest exactly.
    expected = {key: value for key, value in recorded.items() if key != "xgboost-cpu"}
    expected["xgboost"] = "3.2.0"
    return expected == runtime


def load_bundle(run: Path = RUN, audit: Path = AUDIT) -> ModelBundle:
    """Verify manifest, runtime, support audit and model digest before deserializing the frozen pipeline."""
    manifest = json.loads(verified_bytes(run / "model_manifest.json", MANIFEST_HASH))
    required = {
        "schema_version": 1, "features": list(MODEL_FEATURES), "units": UNITS,
        "label_map": LABELS, "positive_class": 1, "term_months": 36,
        "protocol": "revive-s2-v1", "scope": "authorized-local", "frozen": True,
        "model": "logistic", "calibration": "sigmoid",
        "artifact": "revive_risk_pipeline.joblib",
    }
    if (any(manifest.get(key) != value for key, value in required.items())
            or not compatible_runtime_environment(manifest.get("environment"), environment())):
        raise ValueError("invalid model manifest")
    # The private audit supplies development support, never borrower rows or a new fit.
    evidence = json.loads(verified_bytes(audit, AUDIT_HASH))
    if evidence["output_sha256"]["development.csv"] != manifest["input_sha256"]["development"]:
        raise ValueError("development support mismatch")
    artifact = verified_bytes(run / required["artifact"], manifest["artifact_sha256"])
    # Joblib can execute code: deserialize only after every trusted byte/runtime check above.
    model = joblib.load(io.BytesIO(artifact))
    if (list(model.feature_names_in_) != list(MODEL_FEATURES)
        or len(model.classes_) != 2 or set(model.classes_) != {0, 1}):
        raise ValueError("incompatible fitted model")
    return ModelBundle(model, f"revive-s2-v1-{MANIFEST_HASH[:12]}", evidence["development"])


def limit_native_threads():
    """Keep native numeric libraries bounded to one thread during local serving."""
    return threadpool_limits(limits=1)
