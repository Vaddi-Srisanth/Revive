"""Bounded finance-only comparisons of smaller requested loan amounts.

Every payment, burden, policy and cost calculation uses the existing S3 helpers.
No candidate model predictions, optimisation, refinancing or loan offers occur.
"""

# HUMAN READING MAP
# START HERE for bounded smaller-amount comparisons using unchanged term and rate.
# candidate_amounts respects original amount, declared minimum need and observed amount support.
# compare_amounts computes finance-only rows and costs; it never runs candidate ML inference.

from decimal import ROUND_CEILING, ROUND_FLOOR, Decimal, localcontext
from math import isfinite

from .eligibility_policy import APR, POLICY_VERSION, assess_affordability
from .input_validation import prepare_evidence, support_checks
from .loan_affordability import total_interest, total_repaid
from .schemas import (
    AmountComparisonDelta,
    AmountComparisonOption,
    AmountComparisonRequest,
    AmountComparisonResponse,
    AssessmentRequest,
    PolicyCheck,
)

ASSUMPTIONS = [
    "36 months; 12% nominal annual APR, monthly reducing balance; fees excluded. "
    "This rate is an assumption, not a lender quotation.",
    "Only the requested loan amount changes. Annual income, existing DTI/debt "
    "source, bureau facts and all other original inputs remain unchanged.",
    "Candidates are 90% and 80% of the original amount rounded down to cents, "
    "plus the greater of stated minimum need and observed loan minimum rounded "
    "up to cents. Duplicates are removed; supported smaller amounts meeting the "
    "stated need are shown largest first, up to the requested bound.",
    "Differences use unrounded server calculations. USD payment differences are "
    "per month; combined-burden differences are percentage points.",
]
LIMITATIONS = [
    "Alternative historical risk is NOT COMPUTED. These finance-only rows do "
    "not imply lower charge-off risk or a causal repayment benefit. The original "
    "assessment risk, including WITHHELD, remains separate.",
    "No amount is a bank-approved offer, guarantee of approval or financially "
    "optimal recommendation. Less borrowing also means less financing supplied.",
    "The 40% combined-burden guideline and PASS/REVIEW are illustrative policy "
    "findings, not actual lending decisions.",
    "Observed model support comes from historical US funded, resolved 36-month "
    "loans issued in 2011-2014. Staying inside an amount range does not validate "
    "this model for present-day applicants or establish complete population support.",
]
_CENT = Decimal("0.01")


class AlternativeSupportUnavailable(Exception):
    """Required trusted amount-support metadata is unavailable or malformed."""


def _loan_bounds(support: dict) -> tuple[float, float]:
    numeric = support.get("numeric")
    if not isinstance(numeric, dict):
        raise AlternativeSupportUnavailable
    bounds = numeric.get("loan_amnt")
    if not isinstance(bounds, dict):
        raise AlternativeSupportUnavailable
    minimum, maximum = bounds.get("min"), bounds.get("max")
    if any(type(value) not in (int, float) or not isfinite(value)
           for value in (minimum, maximum)):
        raise AlternativeSupportUnavailable
    if minimum < 0 or maximum <= 0 or minimum > maximum:
        raise AlternativeSupportUnavailable
    return minimum, maximum


def candidate_amounts(
    original: float, minimum_need: float, bounds: tuple[float, float], maximum: int
) -> list[tuple[str, str, float]]:
    """Generate at most three unique, supported cent-denominated smaller amounts."""
    lower, upper = (Decimal(str(value)) for value in bounds)
    requested, need = Decimal(str(original)), Decimal(str(minimum_need))
    selections = [
        ("amount_90pct", "90% of original requested amount", requested * Decimal("0.90"), ROUND_FLOOR),
        ("amount_80pct", "80% of original requested amount", requested * Decimal("0.80"), ROUND_FLOOR),
        ("minimum_need", "Smallest observed-support comparison meeting stated need",
         max(need, lower), ROUND_CEILING),
    ]
    unique = {}
    # Float inputs have finite magnitudes of at most roughly 309 decimal digits.
    # A private context keeps rounding bounded without altering other requests.
    with localcontext() as context:
        context.prec = 400
        for option_id, label, value, rounding in selections:
            if value > upper:
                continue
            amount = value.quantize(_CENT, rounding=rounding)
            if not (amount > 0 and lower <= amount <= upper and need <= amount < requested):
                continue
            unique.setdefault(amount, (option_id, label, float(amount)))
    return [unique[value] for value in sorted(unique, reverse=True)[:maximum]]


def _delta(before: float | None, after: float | None) -> float | None:
    # A missing financial value cannot yield a meaningful numeric change.
    return None if before is None or after is None else after - before


def _option(
    application: AssessmentRequest,
    option_id: str,
    label: str,
    support: dict,
    bounds: tuple[float, float],
    baseline: AmountComparisonOption | None = None,
) -> AmountComparisonOption:
    features, debt, notes, missing, _warnings = prepare_evidence(application)
    eligibility, affordability, _exceeds = assess_affordability(
        application, debt, notes, bool(missing)
    )
    _unfamiliar, warnings = support_checks(features, support)
    if missing:
        eligibility.checks.append(PolicyCheck(
            code="REQUIRED_EVIDENCE", result="REVIEW",
            explanation="Required assessment evidence is missing.",
        ))
    if warnings:
        eligibility.status = "REVIEW"
        eligibility.checks.append(PolicyCheck(
            code="MODEL_SUPPORT", result="REVIEW",
            explanation="Review the development support warnings.",
        ))
    amount = application.loan_amnt
    interest = None if amount is None else total_interest(amount, APR, 36)
    repaid = None if amount is None else total_repaid(amount, APR, 36)
    values = {
        "loan_amnt_usd": amount, "emi_usd": affordability.emi_usd,
        "combined_burden_pp": affordability.combined_burden_pct,
        "total_interest_usd": interest, "total_repaid_usd": repaid,
    }
    before = values if baseline is None else {
        "loan_amnt_usd": baseline.loan_amnt, "emi_usd": baseline.emi_usd,
        "combined_burden_pp": baseline.combined_burden_pct,
        "total_interest_usd": baseline.total_interest_usd,
        "total_repaid_usd": baseline.total_repaid_usd,
    }
    return AmountComparisonOption(
        option_id=option_id, label=label, loan_amnt=amount,
        emi_usd=affordability.emi_usd, existing_monthly_debt_usd=debt,
        combined_burden_pct=affordability.combined_burden_pct,
        total_interest_usd=interest, total_repaid_usd=repaid, eligibility=eligibility,
        loan_amount_supported=None if amount is None else bounds[0] <= amount <= bounds[1],
        missing_fields=missing, support_warnings=warnings,
        assumptions=affordability.assumptions,
        tradeoffs=[
            "The original requested amount is preserved as the comparison reference, not a lender offer."
            if option_id == "original" else
            "This smaller amount supplies less financing than originally requested while meeting "
            "the stated minimum borrowing need.",
            "Any lower payment or interest follows the fixed-rate arithmetic. No historical-risk, "
            "actual-creditworthiness or approval improvement is inferred.",
        ],
        delta=AmountComparisonDelta(**{key: _delta(before[key], value) for key, value in values.items()}),
        policy_changed=False if baseline is None else eligibility.status != baseline.eligibility.status,
    )


def compare_amounts(
    request: AmountComparisonRequest, support: dict, model_version: str
) -> AmountComparisonResponse:
    """Compare unchanged baseline finances with only supported smaller loan amounts."""
    bounds = _loan_bounds(support)
    original = request.application
    baseline = _option(original, "original", "Original requested amount", support, bounds)
    alternatives = []
    reasons = []
    if original.loan_amnt is None:
        reasons.append("The original loan amount is unknown. Enter it and reassess before "
                       "generating smaller-amount comparisons.")
    else:
        selections = candidate_amounts(original.loan_amnt, request.minimum_financing_need_usd,
                                       bounds, request.max_candidates)
        for option_id, label, amount in selections:
            # Changing loan amount cannot alter income, DTI/debt evidence or bureau facts.
            candidate = original.model_copy(update={"loan_amnt": amount})
            alternatives.append(_option(candidate, option_id, label, support, bounds, baseline))
        if not alternatives:
            reasons.append("No smaller positive cent-denominated amount within observed loan "
                           "support meets the stated minimum borrowing need under these bounded rules.")
    incomplete = baseline.combined_burden_pct is None
    if incomplete:
        reasons.append("Combined debt burden is unavailable because financial evidence is incomplete. "
                       "Any available payment and cost comparisons are partial illustrations; "
                       "do not treat them as affordability recommendations or assume zero obligations.")
    if baseline.loan_amount_supported is False:
        reasons.append("The original requested amount is outside observed loan-amount support. "
                       "Its finance calculation is retained with a support warning; generated "
                       "amounts are still restricted to the observed amount range.")
    status = "INCOMPLETE" if incomplete else "AVAILABLE" if alternatives else "NO_VALID_ALTERNATIVES"
    return AmountComparisonResponse(
        model_version=model_version, assessment_policy_version=POLICY_VERSION,
        assessment_id=request.assessment_id, request_id=request.request_id,
        minimum_financing_need_usd=request.minimum_financing_need_usd,
        max_candidates=request.max_candidates, comparison_status=status,
        baseline=baseline, alternatives=alternatives, no_valid_alternatives=not alternatives,
        reasons=reasons, assumptions=ASSUMPTIONS, limitations=LIMITATIONS,
    )
