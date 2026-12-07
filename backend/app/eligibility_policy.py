"""Illustrative affordability policy, independent of charge-off predictions."""

# HUMAN READING MAP
# START HERE for the illustrative policy assumptions, not bank approval.
# APR is a fraction (0.12); BURDEN_GUIDELINE is percentage points (40).
# assess_affordability returns structured checks separately from the historical model risk.
# Missing evidence or excessive burden requests review; neither proves inability to repay.

from .loan_affordability import combined_burden_pct, monthly_emi
from .schemas import Affordability, AssessmentRequest, Eligibility, PolicyCheck

# Demonstration assumptions, not a lender quote or regulatory approval threshold.
APR = 0.12
BURDEN_GUIDELINE = 40
POLICY_VERSION = "demo-policy-v1"


def assess_affordability(request: AssessmentRequest, debt, notes, evidence_missing):
    """Calculate known finances and illustrative policy; PASS is not actual loan approval."""
    emi = None if request.loan_amnt is None else monthly_emi(request.loan_amnt, APR, 36)
    burden = None
    if emi is not None and debt is not None and request.annual_inc is not None:
        burden = combined_burden_pct(request.annual_inc, debt, emi)
    exceeds = burden is not None and burden > BURDEN_GUIDELINE
    # Missing finance remains unknown and asks for review; it is not assumed affordable.
    review = burden is None or exceeds or evidence_missing
    check = PolicyCheck(
        code="AFFORDABILITY",
        result="SKIPPED" if burden is None else "REVIEW" if exceeds else "PASS",
        explanation="Illustrative 40% combined-obligation guideline.",
    )
    return (
        Eligibility(status="REVIEW" if review else "PASS",
                    policy_version=POLICY_VERSION, checks=[check]),
        Affordability(
            illustrative_apr=APR, term_months=36, emi_usd=emi,
            existing_monthly_debt_usd=debt, combined_burden_pct=burden,
            assumptions=["12% nominal APR, reducing balance, fees excluded.", *notes],
        ),
        exceeds,
    )
