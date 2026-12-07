"""Bounded evidence priorities from existing decision dependencies, without inference.

Priority is an explicit policy: blocking evidence first, then review findings,
then supported missing-value caveats. Within a tier, unavailable financial
outputs precede risk-only blockers. Remaining ties use the frozen feature order
and issue code. These are not model-importance or value-of-information scores.
"""

# HUMAN READING MAP
# START HERE for explicit evidence dependency rules and deterministic ordering.
# review_evidence lists affected outputs, reasons and next actions; prediction_not_run stays true.
# This is operational decision impact, not empirical feature importance or measured optimal value of information.

from typing import Any

from .eligibility_policy import POLICY_VERSION, assess_affordability
from .input_validation import prepare_evidence, support_checks
from .schemas import MODEL_FEATURES, EvidenceReviewRequest, EvidenceReviewResponse

NAMES = {
    "loan_amnt": "Loan amount",
    "annual_inc": "Annual income",
    "dti": "Existing-obligation DTI / debt source",
    "emp_length": "Employment length",
    "home_ownership": "Home ownership",
    "purpose": "Loan purpose",
    "fico_range_low": "FICO lower bound",
    "delinq_2yrs": "Delinquencies in two years",
    "revol_util": "Revolving utilisation",
    "inq_last_6mths": "Credit inquiries in six months",
    "open_acc": "Open credit accounts",
    "combined_burden_pct": "Combined debt burden",
}
FIELD_ORDER = {field: index for index, field in enumerate(MODEL_FEATURES)}
PRIORITY_ORDER = {"BLOCKING": 0, "REVIEW": 1, "INFORMATIONAL": 2}
FINANCIAL_OUTPUTS = {"EMI", "COMBINED_BURDEN"}
REQUIREMENTS = [
    "This is a deterministic decision-impact policy, not feature importance, measured "
    "uncertainty reduction or economic value of information.",
    "Blocking issues precede review findings, then informational caveats. Within a tier, "
    "more unavailable financial outputs come first; remaining ties use the fixed model "
    "feature order, then issue code.",
    "READY means the required evidence is present and categories are supported. This "
    "route does not run a prediction; use an actual assessment for historical risk.",
    "Known zero obligations and counts are valid. Debt or DTI may be derived only from "
    "the supplied financial evidence under the existing assessment rules.",
]
LIMITATIONS = [
    "Missing evidence is not high credit risk. Providing evidence does not guarantee "
    "illustrative policy PASS or actual lender approval.",
    "Historical model scope: US funded, resolved, 36-month loans issued in 2011-2014; "
    "not validated for present-day applicants or rejected loans.",
    "Priorities describe current output dependencies and support rules. No masked-data "
    "acquisition benchmark, causal effect or quantitative impact estimate is claimed.",
    "The 12% nominal reducing-balance APR and 40% combined-burden guideline remain "
    "illustrative; fees are excluded.",
]


def _effects(*pairs: tuple[str, str]) -> list[dict[str, str]]:
    return [{"output": output, "effect": effect} for output, effect in pairs]


def _issue(
    field: str, code: str, issue: str, priority: str, reason: str,
    affected: list[dict[str, str]], action: str, source: str, correction: str | None = None,
) -> dict[str, Any]:
    return {
        "field": field,
        "evidence_name": NAMES[field],
        "issue_code": code,
        "issue": issue,
        "priority": priority,
        "reason": reason,
        "affected_outputs": affected,
        "next_action": action,
        "source": source,
        "correction_field": correction or field,
    }


def _sort_key(item: dict[str, Any]) -> tuple[int, int, int, str]:
    # Stable policy ordering explains operational urgency; it is not learned feature importance.
    unavailable_financial = sum(
        effect["output"] in FINANCIAL_OUTPUTS and effect["effect"] == "UNAVAILABLE"
        for effect in item["affected_outputs"]
    )
    return (
        PRIORITY_ORDER[item["priority"]],
        -unavailable_financial,
        len(FIELD_ORDER) if item["issue_code"] == "AFFORDABILITY_REVIEW"
        else FIELD_ORDER[item["field"]],
        item["issue_code"],
    )


def review_evidence(
    request: EvidenceReviewRequest, support: dict, model_version: str
) -> EvidenceReviewResponse:
    """Reuse exact S3 normalisation/policy/support; never call the frozen predictor.

    The caller validates model/policy context and request size before entering.
    Finance range failures deliberately propagate to the route's 422 response.
    """
    application = request.application
    features, debt, notes, missing, _warnings = prepare_evidence(application)
    eligibility, affordability, exceeds = assess_affordability(
        application, debt, notes, bool(missing)
    )
    unfamiliar, support_warnings = support_checks(features, support)
    if support_warnings:
        eligibility.status = "REVIEW"
    items = []
    for field in missing:
        affected = _effects(("HISTORICAL_RISK", "WITHHELD"))
        if field == "loan_amnt":
            affected += _effects(("EMI", "UNAVAILABLE"), ("COMBINED_BURDEN", "UNAVAILABLE"))
            reason = "Loan amount is required for historical risk and the proposed payment; " \
                "without that payment, combined debt burden cannot be calculated."
            action = "Enter the known fictional loan amount in USD, then reassess."
        elif field == "annual_inc":
            affected += _effects(("COMBINED_BURDEN", "UNAVAILABLE"))
            reason = "Annual income is required for historical risk and the monthly-income " \
                "denominator of combined debt burden; it may also unlock DTI or debt derivation."
            action = "Enter verified fictional annual income in USD per year, then reassess."
        elif field == "dti":
            affected += _effects(("COMBINED_BURDEN", "UNAVAILABLE"))
            reason = "The current financial evidence does not determine model DTI. " \
                "Historical risk is withheld and combined burden needs income plus a " \
                "known existing-obligation source."
            action = "Provide annual income and either known qualifying monthly debt or " \
                "existing DTI. Reuse a supplied source when it becomes derivable; exclude " \
                "mortgage and proposed EMI, and never assume zero debt."
        else:
            reason = "This required model input is unknown, so historical risk is withheld " \
                "and the existing evidence-completeness rule requires illustrative policy review."
            action = "Return to Assessment and enter only a known fictional value for " \
                f"{NAMES[field].lower()}. Do not guess missing evidence."
        affected += _effects(("ILLUSTRATIVE_ELIGIBILITY", "REVIEW"))
        financial = field in {"loan_amnt", "annual_inc", "dti"}
        items.append(_issue(
            field,
            "MISSING_FINANCIAL_EVIDENCE" if financial else "MISSING_REQUIRED_EVIDENCE",
            "Required financial evidence is unavailable." if financial
            else "Required model evidence is missing.",
            "BLOCKING", reason, affected, action, "evidence-completeness",
            "debt-mode" if field == "dti" else None,
        ))
    for field in MODEL_FEATURES:
        if field in unfamiliar:
            items.append(_issue(
                field, "UNSUPPORTED_CATEGORY", "The supplied category is outside model support.",
                "BLOCKING", "The existing support rule withholds historical risk for an "
                "unfamiliar category and requires illustrative policy review. This does not "
                "mean the applicant has high credit risk.",
                _effects(("HISTORICAL_RISK", "WITHHELD"), ("ILLUSTRATIVE_ELIGIBILITY", "REVIEW")),
                "Check the fictional source category and supported metadata. Correct only "
                "a factual error; if the value is genuinely unsupported, retain it and seek review.",
                "model-support",
            ))
        if f"{field}: outside observed development range." in support_warnings:
            items.append(_issue(
                field, "OUTSIDE_OBSERVED_RANGE", "The value is outside observed development support.",
                "REVIEW", "The existing numeric support rule flags interpretation and "
                "illustrative eligibility for review. It does not clip the input or "
                "automatically withhold an otherwise valid prediction.",
                _effects(("HISTORICAL_RISK", "CAVEAT"), ("ILLUSTRATIVE_ELIGIBILITY", "REVIEW")),
                "Check the units and known fictional value. Correct factual errors only; "
                "do not alter a genuine value merely to fit the development range.",
                "model-support",
            ))
    if exceeds:
        policy_issue = _issue(
            "loan_amnt", "AFFORDABILITY_REVIEW",
            "Known financial inputs exceed the illustrative burden guideline.", "REVIEW",
            "The server-calculated combined burden exceeds the illustrative 40% review "
            "guideline. This is an existing policy finding, not an invented evidence gap "
            "or a model-risk threshold.",
            _effects(("COMBINED_BURDEN", "REVIEW"), ("ILLUSTRATIVE_ELIGIBILITY", "REVIEW")),
            "Check that income and qualifying existing obligations are accurate. If they "
            "are, retain the evidence and seek human review; no loan alternative is generated here.",
            "affordability-policy", "loan_amnt",
        )
        policy_issue["evidence_name"] = "Combined debt burden"
        items.append(policy_issue)
    if application.emp_length is None and "emp_length" not in unfamiliar:
        items.append(_issue(
            "emp_length", "EMPLOYMENT_UNKNOWN", "Employment length uses the supported Unknown category.",
            "INFORMATIONAL", "The existing model permits Unknown employment length. "
            "This caveat does not by itself withhold risk or block affordability.",
            _effects(("HISTORICAL_RISK", "CAVEAT")),
            "Provide a known fictional employment length if available; otherwise keep "
            "Unknown. Missing history is not zero years.", "evidence-completeness",
        ))
    if application.revol_util is None:
        items.append(_issue(
            "revol_util", "UTILISATION_IMPUTED", "Revolving utilisation uses fitted development imputation.",
            "INFORMATIONAL", "The frozen pipeline supports a missing utilisation value "
            "using its fitted development imputation. No guessed utilisation or quantitative "
            "impact is assigned by this evidence policy.",
            _effects(("HISTORICAL_RISK", "CAVEAT")),
            "Provide known fictional revolving utilisation if available; otherwise retain "
            "the missing-value caveat rather than inventing a value.", "evidence-completeness",
        ))
    ordered = sorted(items, key=_sort_key)
    ordered = [dict(item, priority_rank=index) for index, item in enumerate(ordered, start=1)]
    if any(item["priority"] == "BLOCKING" for item in ordered):
        status = "NEEDS_EVIDENCE"
    elif any(item["priority"] == "REVIEW" for item in ordered):
        status = "NEEDS_REVIEW"
    elif ordered:
        status = "INFORMATIONAL"
    else:
        status = "SUFFICIENT"
    return EvidenceReviewResponse(
        model_version=model_version, assessment_policy_version=POLICY_VERSION,
        assessment_id=request.assessment_id, request_id=request.request_id,
        evidence_status=status,
        risk_evidence_status="WITHHELD" if missing or unfamiliar else "READY",
        affordability_status="COMPLETE" if affordability.combined_burden_pct is not None
        else "INCOMPLETE",
        eligibility_status=eligibility.status,
        emi_available=affordability.emi_usd is not None,
        combined_burden_available=affordability.combined_burden_pct is not None,
        required_evidence_present=9 - len(missing), missing_fields=missing,
        items=ordered, requirements=REQUIREMENTS, limitations=LIMITATIONS,
    )
