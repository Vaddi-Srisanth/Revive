"""Pure USD loan calculations: monthly EMI, existing DTI, repayment cost and combined burden."""

# HUMAN READING MAP
# START HERE for deterministic money calculations, independent of the ML prediction.
# monthly_emi computes reducing-balance payments; model_dti_pct concerns existing obligations only.
# combined_burden_pct adds proposed EMI to existing debt once and converts annual income to monthly units.
# Validate finite ranges first; keep full precision internally and round only when displaying.

from math import expm1, isfinite, log1p


def _number(value: float, name: str, *, positive: bool = False) -> None:
    if (
        type(value) not in (int, float)
        or not isfinite(value)
        or value < 0
        or (positive and value == 0)
    ):
        qualifier = "positive" if positive else "nonnegative"
        raise ValueError(f"{name} must be finite and {qualifier}")


def _finite_result(value: float) -> float:
    if not isfinite(value):
        raise ValueError("result exceeds the representable numeric range")
    return value


def monthly_emi(principal: float, nominal_apr: float, months: int) -> float:
    """Return the monthly reducing-balance payment in USD, excluding fees."""
    _number(principal, "principal", positive=True)
    _number(nominal_apr, "nominal_apr")
    if type(months) is not int or months <= 0:
        raise ValueError("months must be a positive integer")

    # APR is a fraction (0.12 means 12%); payments use a monthly reducing balance.
    monthly_rate = nominal_apr / 12
    if monthly_rate == 0:
        payment = principal / months
    else:
        payment_factor = monthly_rate / -expm1(-months * log1p(monthly_rate))
        payment = principal * payment_factor
    if not isfinite(payment) or payment <= 0:
        raise ValueError("monthly payment is not representable as a positive finite number")
    return payment


def total_repaid(principal: float, nominal_apr: float, months: int) -> float:
    """Return the total repaid in USD over the loan term, excluding fees."""
    payment = monthly_emi(principal, nominal_apr, months)
    return principal if nominal_apr == 0 else _finite_result(max(principal, payment * months))


def total_interest(principal: float, nominal_apr: float, months: int) -> float:
    """Return illustrative interest in USD: total repaid minus the principal."""
    return total_repaid(principal, nominal_apr, months) - principal


def model_dti_pct(annual_income: float, existing_monthly_debt: float) -> float:
    """Return qualifying existing debt as percentage points of monthly income."""
    _number(annual_income, "annual_income", positive=True)
    _number(existing_monthly_debt, "existing_monthly_debt")
    return _finite_result(existing_monthly_debt / annual_income * 1200)


def existing_monthly_debt_from_dti(annual_income: float, dti_pct: float) -> float:
    """Convert DTI percentage points and annual USD income into existing USD debt per month."""
    _number(annual_income, "annual_income", positive=True)
    _number(dti_pct, "dti_pct")
    return _finite_result(dti_pct / 1200 * annual_income)


def combined_burden_pct(
    annual_income: float, existing_monthly_debt: float, proposed_emi: float
) -> float:
    """Return percentage points of monthly income including the proposed payment."""
    _number(proposed_emi, "proposed_emi")
    # Existing DTI excludes the proposed payment; add the new EMI exactly once here.
    existing_pct = model_dti_pct(annual_income, existing_monthly_debt)
    return _finite_result(existing_pct + proposed_emi / annual_income * 1200)
