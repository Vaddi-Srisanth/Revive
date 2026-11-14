"""Local educational assessment API."""

import logging
import os
from contextlib import asynccontextmanager
from math import isfinite
from pathlib import Path
from uuid import uuid4

from fastapi import FastAPI, Request
from fastapi.responses import JSONResponse
from pydantic import ValidationError
from starlette.concurrency import run_in_threadpool
from starlette.requests import ClientDisconnect

from .alternatives import AlternativeSupportUnavailable, compare_amounts
from .evidence import review_evidence
from .inference import UNITS, limit_native_threads, load_bundle
from .policies import APR, BURDEN_GUIDELINE, POLICY_VERSION, assess_affordability
from .schemas import (
    MODEL_FEATURES,
    AmountComparisonRequest,
    AmountComparisonResponse,
    AssessmentRequest,
    AssessmentResponse,
    EvidenceReviewRequest,
    EvidenceReviewResponse,
    EvidenceSummary,
    PolicyCheck,
    Risk,
    Support,
)
from .validation import prepare_evidence, support_checks

MAX_BODY_BYTES = 64 * 1024
TARGET = "historical-chargeoff-among-selected-resolved-36m-funded-loans"
COHORT = "US Lending Club funded, resolved, 36-month loans issued 2011-2014."
LIMITATIONS = [
    COHORT,
    "Restricted educational demonstration. No real lending approval or current applicant validation.",
    "2014 ROC-AUC was 0.642617 with overall underprediction of 1.091 percentage points.",
    "High-risk validation bands were sparse. Observation cutoff and bureau timing remain uncertain.",
    "Historical listed amount may reflect lender adjustment. DTI excludes mortgage and proposed EMI.",
    "Predictions are historical associations. The APR and burden guideline are illustrative.",
]
LOGGER = logging.getLogger(__name__)


def invalid(detail):
    return JSONResponse(status_code=422, content={"detail": detail})


def unavailable():
    return JSONResponse(status_code=503, content={
        "error": {"code": "MODEL_UNAVAILABLE", "message": "Model scoring unavailable."},
    })


def checked_prediction(bundle, features):
    probability = bundle.predict(features)
    if not isfinite(probability) or not 0 <= probability <= 1:
        raise ValueError("invalid probability")
    return probability


def create_app(loader=load_bundle, *, dev_docs=False):
    @asynccontextmanager
    async def lifespan(app):
        with limit_native_threads():
            try:
                bundle = loader()
                if bundle is not None:
                    fixture = Path(__file__).resolve().parents[2] / "samples/applicant_a.json"
                    application = AssessmentRequest.model_validate_json(fixture.read_bytes())
                    features, _, _, missing, _ = prepare_evidence(application)
                    unfamiliar, _ = support_checks(features, bundle.support)
                    if missing or unfamiliar:
                        raise ValueError("unsupported readiness fixture")
                    await run_in_threadpool(checked_prediction, bundle, features)
                app.state.bundle = bundle
            except Exception:
                LOGGER.warning("Trusted model unavailable at startup")
                app.state.bundle = None
            yield

    app = FastAPI(title="REVIVE educational assessment", lifespan=lifespan,
                  docs_url="/docs" if dev_docs else None, redoc_url=None,
                  swagger_ui_oauth2_redirect_url=None,
                  openapi_url="/openapi.json" if dev_docs else None)

    @app.get("/health")
    def health():
        bundle = app.state.bundle
        return {
            "status": "ok" if bundle else "degraded", "service": "revive-api",
            "model_loaded": bundle is not None,
            "model_version": bundle.version if bundle else None,
            "policy_version": POLICY_VERSION,
        }

    @app.get("/api/v1/metadata")
    def metadata():
        bundle = app.state.bundle
        return health() | {
            "target_definition": TARGET, "cohort": COHORT, "supported_term_months": [36],
            "currency": "USD", "model_features": MODEL_FEATURES, "feature_units": UNITS,
            "illustrative_apr": APR,
            "illustrative_max_burden_pct": BURDEN_GUIDELINE,
            "support": bundle.support if bundle else None,
            "support_rules": {
                "unfamiliar_category": "withhold",
                "outside_observed_numeric_range": "warn without clipping",
            },
            "limitations": LIMITATIONS,
        }

    @app.post(
        "/api/v1/assess",
        response_model=AssessmentResponse,
        openapi_extra={"requestBody": {"required": True, "content": {
            "application/json": {"schema": AssessmentRequest.model_json_schema()},
        }}},
    )
    async def assess(request: Request):
        if request.headers.get("content-type", "").split(";", 1)[0].strip().lower() != "application/json":
            return JSONResponse(status_code=415, content={"detail": "Expected application/json."})
        body = bytearray()
        try:
            async for chunk in request.stream():
                if len(chunk) + len(body) > MAX_BODY_BYTES:
                    return JSONResponse(status_code=413, content={"detail": "Payload exceeds 64 KB."})
                body.extend(chunk)
        except ClientDisconnect:
            return JSONResponse(status_code=400, content={"detail": "Request body interrupted."})
        try:
            application = AssessmentRequest.model_validate_json(body)
        except ValidationError as error:
            return invalid([
                {"loc": ["body", *[part for part in item["loc"]
                                   if part in AssessmentRequest.model_fields]],
                 "type": item["type"], "msg": "Invalid assessment input."}
                for item in error.errors(include_input=False, include_context=False, include_url=False)
            ])

        try:
            features, debt, notes, missing, warnings = prepare_evidence(application)
            eligibility, affordability, exceeds = assess_affordability(
                application, debt, notes, bool(missing)
            )
        except (ValueError, OverflowError):
            return invalid([{"loc": ["body"], "type": "finance_range",
                             "msg": "Inputs exceed the supported calculation range."}])

        bundle = app.state.bundle
        unfamiliar, support_warnings = support_checks(features, bundle.support) if bundle else ([], [])
        probability = None
        reasons = []
        if missing:
            reasons.append("REQUIRED_EVIDENCE_MISSING")
        if unfamiliar:
            reasons.append("UNFAMILIAR_CATEGORY")
        if not reasons:
            if bundle is None:
                return unavailable()
            try:
                probability = await run_in_threadpool(checked_prediction, bundle, features)
            except Exception:
                LOGGER.warning("Model scoring failed")
                return unavailable()

        if missing:
            eligibility.checks.append(PolicyCheck(
                code="REQUIRED_EVIDENCE", result="REVIEW",
                explanation="Required assessment evidence is missing.",
            ))
        if support_warnings:
            eligibility.status = "REVIEW"
            eligibility.checks.append(PolicyCheck(
                code="MODEL_SUPPORT", result="REVIEW",
                explanation="Review the development support warnings.",
            ))
        next_action = "CONTINUE_REVIEW"
        if missing:
            next_action = "REQUEST_EVIDENCE"
        elif support_warnings:
            next_action = "REFER_HUMAN"
        elif exceeds:
            next_action = "REASSESS_TERMS"
        return AssessmentResponse(
            assessment_id=uuid4().hex, eligibility=eligibility, affordability=affordability,
            risk=Risk(
                status="AVAILABLE" if probability is not None else "WITHHELD",
                predicted_chargeoff_probability=probability, risk_band=None,
                target_definition=TARGET, model_version=bundle.version if bundle else None,
                reason_codes=reasons,
            ),
            evidence=EvidenceSummary(missing_fields=missing, warnings=warnings),
            support=Support(in_distribution=None, warnings=support_warnings),
            next_action=next_action, limitations=LIMITATIONS,
        )

    @app.post(
        "/api/v1/evidence/priority",
        response_model=EvidenceReviewResponse,
        openapi_extra={"requestBody": {"required": True, "content": {
            "application/json": {"schema": EvidenceReviewRequest.model_json_schema()},
        }}},
    )
    async def evidence_priority(request: Request):
        # A bounded additive route; the S3 assessment handler above is unchanged.
        if request.headers.get("content-type", "").split(";", 1)[0].strip().lower() != "application/json":
            return JSONResponse(status_code=415, content={"detail": "Expected application/json."})
        body = bytearray()
        try:
            async for chunk in request.stream():
                if len(chunk) + len(body) > MAX_BODY_BYTES:
                    return JSONResponse(status_code=413, content={"detail": "Payload exceeds 64 KB."})
                body.extend(chunk)
        except ClientDisconnect:
            return JSONResponse(status_code=400, content={"detail": "Request body interrupted."})
        try:
            review = EvidenceReviewRequest.model_validate_json(body)
        except ValidationError as error:
            known = set(EvidenceReviewRequest.model_fields) | set(AssessmentRequest.model_fields)
            return invalid([
                {"loc": ["body", *[part for part in item["loc"] if part in known]],
                 "type": item["type"], "msg": "Invalid evidence review input."}
                for item in error.errors(include_input=False, include_context=False, include_url=False)
            ])
        bundle = app.state.bundle
        if bundle is None:
            return unavailable()
        if (review.expected_model_version != bundle.version
            or review.expected_policy_version != POLICY_VERSION):
            return JSONResponse(status_code=409, content={"error": {
                "code": "EVIDENCE_CONTEXT_CHANGED",
                "message": "The model or policy version changed. Reassess before reviewing evidence.",
            }})
        try:
            return review_evidence(review, bundle.support, bundle.version)
        except (ValueError, OverflowError):
            return invalid([{"loc": ["body", "application"], "type": "finance_range",
                             "msg": "Inputs exceed the supported calculation range."}])

    @app.post(
        "/api/v1/alternatives",
        response_model=AmountComparisonResponse,
        openapi_extra={"requestBody": {"required": True, "content": {
            "application/json": {"schema": AmountComparisonRequest.model_json_schema()},
        }}},
    )
    async def alternatives(request: Request):
        if request.headers.get("content-type", "").split(";", 1)[0].strip().lower() != "application/json":
            return JSONResponse(status_code=415, content={"detail": "Expected application/json."})
        body = bytearray()
        try:
            async for chunk in request.stream():
                if len(chunk) + len(body) > MAX_BODY_BYTES:
                    return JSONResponse(status_code=413, content={"detail": "Payload exceeds 64 KB."})
                body.extend(chunk)
        except ClientDisconnect:
            return JSONResponse(status_code=400, content={"detail": "Request body interrupted."})
        try:
            comparison = AmountComparisonRequest.model_validate_json(body)
        except ValidationError as error:
            known = set(AmountComparisonRequest.model_fields) | set(AssessmentRequest.model_fields)
            return invalid([
                {"loc": ["body", *[part for part in item["loc"] if part in known]],
                 "type": item["type"], "msg": "Invalid alternative comparison input."}
                for item in error.errors(include_input=False, include_context=False, include_url=False)
            ])
        bundle = app.state.bundle
        if bundle is None:
            return unavailable()
        if (comparison.expected_model_version != bundle.version
            or comparison.expected_policy_version != POLICY_VERSION):
            return JSONResponse(status_code=409, content={"error": {
                "code": "ALTERNATIVES_CONTEXT_CHANGED",
                "message": "The model or policy version changed. Reassess before comparing amounts.",
            }})
        try:
            return compare_amounts(comparison, bundle.support, bundle.version)
        except AlternativeSupportUnavailable:
            return unavailable()
        except (ValueError, OverflowError):
            return invalid([{"loc": ["body", "application"], "type": "finance_range",
                             "msg": "Inputs exceed the supported calculation range."}])

    return app


app = create_app(dev_docs=os.environ.get("REVIVE_DEV_DOCS") == "1")
