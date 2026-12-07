"""Non-persistent fictional HTTP smoke check, before sharing an approved live URL.

Accept HTTPS or loopback HTTP only; never send a real applicant or credentials.
This client does not provision files, start a cloud service or publish anything.
"""

import argparse
import json
import math
import sys
import time
import urllib.error
import urllib.request
from pathlib import Path
from urllib.parse import urlsplit
from uuid import uuid4

ROOT = Path(__file__).resolve().parents[1]
MAX_RESPONSE = 256 * 1024


class NoRedirects(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        raise ValueError("Unexpected redirect; use the final approved HTTPS origin")


def check_origin(value: str) -> str:
    parsed = urlsplit(value)
    if (parsed.username is not None or parsed.password is not None or parsed.query or parsed.fragment
            or parsed.path not in {"", "/"} or not parsed.hostname):
        raise ValueError("Provide only the approved origin, without credentials or a path")
    if parsed.scheme != "https" and not (
        parsed.scheme == "http" and parsed.hostname in {"127.0.0.1", "localhost", "::1"}
    ):
        raise ValueError("HTTPS is required except for loopback-only local checks")
    return value.rstrip("/")


def smoke(origin: str, *, timeout: float = 12) -> dict:
    origin = check_origin(origin)
    if not math.isfinite(timeout) or not 0 < timeout <= 60:
        raise ValueError("Timeout must be greater than zero and at most 60 seconds")
    opener = urllib.request.build_opener(NoRedirects())

    def request(path, body=None):
        data = None if body is None else json.dumps(body).encode()
        req = urllib.request.Request(origin + path, data=data, headers={
            "Accept": "application/json", **({"Content-Type": "application/json"} if body else {}),
        })
        with opener.open(req, timeout=timeout) as response:
            if response.status != 200 or response.headers.get("Content-Type", "").split(";", 1)[0].strip().lower() != "application/json":
                raise ValueError("The service did not return a successful JSON response")
            content = response.read(MAX_RESPONSE + 1)
            if len(content) > MAX_RESPONSE:
                raise ValueError("Service response exceeds the verification limit")
            value = json.loads(content)
            if not isinstance(value, dict):
                raise ValueError("The service returned an unsupported JSON response")
            return value

    started = time.perf_counter()
    ready, health, metadata = request("/readyz"), request("/health"), request("/api/v1/metadata")
    if ready != {"status": "ready"}:
        raise ValueError("Application readiness verification failed")
    if not health.get("model_loaded") or health.get("status") != "ok":
        raise ValueError("Trusted model is not ready")
    if (metadata.get("model_version") != health.get("model_version")
            or metadata.get("policy_version") != health.get("policy_version")
            or metadata.get("currency") != "USD" or metadata.get("supported_term_months") != [36]
            or metadata.get("illustrative_apr") != 0.12
            or metadata.get("illustrative_max_burden_pct") != 40):
        raise ValueError("Unexpected model, units or illustrative policy context")
    applicant = json.loads((ROOT / "data/samples/applicant_a.json").read_text())
    applicant["request_id"] = uuid4().hex
    before = time.perf_counter()
    result = request("/api/v1/assess", applicant)
    elapsed = time.perf_counter() - before
    risk = result.get("risk", {})
    if not isinstance(risk, dict):
        raise ValueError("Unsupported historical risk response")
    probability = risk.get("predicted_chargeoff_probability")
    if (risk.get("status") != "AVAILABLE" or type(probability) not in (int, float)
            or not math.isfinite(probability) or not 0 <= probability <= 1
            or risk.get("model_version") != health.get("model_version")):
        raise ValueError("The fictional assessment did not return genuine available model output")
    missing = request("/api/v1/assess", {**applicant, "fico_range_low": None, "request_id": uuid4().hex})
    missing_risk = missing.get("risk")
    if (not isinstance(missing_risk, dict) or missing_risk.get("status") != "WITHHELD"
            or missing_risk.get("predicted_chargeoff_probability") is not None):
        raise ValueError("Missing FICO did not preserve the WITHHELD contract")
    context = {"application": applicant, "assessment_id": result["assessment_id"],
               "expected_model_version": health["model_version"],
               "expected_policy_version": health["policy_version"]}
    evidence = request("/api/v1/evidence/priority", {**context, "request_id": uuid4().hex})
    alternatives = request("/api/v1/alternatives", {**context, "request_id": uuid4().hex,
                            "minimum_financing_need_usd": 10000, "max_candidates": 3})
    if (evidence.get("prediction_not_run") is not True
            or alternatives.get("prediction_not_run") is not True
            or alternatives.get("risk_comparison_status") != "NOT_COMPUTED"
            or len(alternatives.get("alternatives", [])) != 3):
        raise ValueError("Evidence or finance-only alternative contract failed")
    return {"origin": origin, "readiness": ready, "health": health,
            "fictional_assessment": result, "missing_fico_assessment": missing,
            "evidence": evidence, "alternatives": alternatives,
            "warm_assessment_seconds": elapsed,
            "smoke_seconds": time.perf_counter() - started}


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--origin", required=True)
    parser.add_argument("--timeout", type=float, default=12)
    args = parser.parse_args()
    try:
        result = smoke(args.origin, timeout=args.timeout)
    except (ValueError, OSError, KeyError, TypeError, urllib.error.HTTPError):
        print("REVIVE readiness verification failed; check local status, private provisioning and approved origin.", file=sys.stderr)
        return 1
    print(json.dumps(result, indent=2, allow_nan=False))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
