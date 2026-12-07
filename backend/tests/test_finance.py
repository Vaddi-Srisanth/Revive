"""Pure USD finance tests: EMI, debt ratios, repayment totals and invalid numeric inputs."""

import pytest

from backend.app.loan_affordability import (
    combined_burden_pct,
    existing_monthly_debt_from_dti,
    model_dti_pct,
    monthly_emi,
    total_interest,
    total_repaid,
)


def test_reference_finance():
    emi = monthly_emi(15000, 0.12, 36)
    assert emi == pytest.approx(498.214647192767)
    assert total_repaid(15000, 0.12, 36) == pytest.approx(17935.7272989396)
    assert total_interest(15000, 0.12, 36) == pytest.approx(2935.7272989396)
    assert monthly_emi(16000, 0.12, 36) > emi
    assert model_dti_pct(60000, 1000) == 20
    assert existing_monthly_debt_from_dti(60000, 20) == 1000
    assert combined_burden_pct(60000, 1000, emi) == pytest.approx(29.9642929438553)
    assert model_dti_pct(54000, 1000) == pytest.approx(22.2222222222)
    assert combined_burden_pct(54000, 1000, emi) == pytest.approx(33.2936588265)


def test_zero_and_tiny_apr():
    assert monthly_emi(15000, 0, 36) == pytest.approx(15000 / 36)
    assert total_repaid(15000, 0, 36) == 15000
    assert total_interest(15000, 0, 36) == 0
    assert monthly_emi(15000, 1e-20, 36) == pytest.approx(15000 / 36)


@pytest.mark.parametrize("args", [
    (0, 0.12, 36), (-1, 0.12, 36), (15000, -0.1, 36), (15000, 0.12, 0),
    (15000, 0.12, True), (True, 0.12, 36), (15000, float("nan"), 36),
    (float("inf"), 0.12, 36), ("15000", 0.12, 36),
])
def test_invalid_emi(args):
    with pytest.raises(ValueError):
        monthly_emi(*args)


@pytest.mark.parametrize(("function", "args"), [
    (model_dti_pct, (0, 1000)), (model_dti_pct, (60000, -1)),
    (existing_monthly_debt_from_dti, (60000, -1)),
    (combined_burden_pct, (60000, 1000, float("inf"))),
])
def test_invalid_debt_math(function, args):
    with pytest.raises(ValueError):
        function(*args)


@pytest.mark.parametrize("apr", [0, 0.12])
def test_unrepresentable_payment_is_rejected(apr):
    with pytest.raises(ValueError, match="payment.*representable"):
        monthly_emi(5e-324, apr, 36)
