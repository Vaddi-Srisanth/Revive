# REVIVE — HOD demonstration and submission guide

**Prepared:** November 14, 2026. **Scope:** preserved S8 demonstration and current local academic startup,
from accepted S7 `de8d13e81d6e063365f7470a91dcc2e2e477d2d5`.
The current verification record is [status.md](../status.md). A guide is not
evidence that a public service or model publication exists.

Start the current application with `python local_execution/run_app.py`, open
`http://127.0.0.1:8000`, and use the same origin in Postman. See the
[code walkthrough](CODE_WALKTHROUGH.md) for an exact feature/function map and
three-minute explanation. The original S8 cloud/container observations below
are historical evidence, not current startup requirements.

## Problem, audience and purpose

A single approval label can hide missing evidence, uncertain historical model
risk and unaffordable repayment assumptions. REVIVE makes these separate:
a real saved model estimates historical charge-off probability, deterministic
rules explain illustrative policy, and financial calculations show monthly
payments and combined obligations. The reviewer can then explore sensitivity,
evidence gaps and smaller financing amounts without inventing approval.

The primary operator is the Credit Risk Evaluator reviewing a fictional case. Faculty assess the prototype, and students develop and demonstrate it. The evaluator manually saves notes and workflow status in local MySQL under `REVIVE-DEMO-A` for Applicant A. The Decision Report uses the current assessment workspace. See the [SDC-I faculty demo](SDC_I_FINAL_REVIEW_DEMO.md).

## What the model takes and returns

The exact 11 model inputs, in frozen order, are:

| Input | Meaning / unit | Fictional Applicant A |
|---|---|---:|
| `loan_amnt` | Listed/proposed amount, USD; historically may be lender-adjusted | 15000 |
| `annual_inc` | Annual income, USD/year | 60000 |
| `dti` | Existing qualifying obligations as percentage points of monthly income | 20 |
| `emp_length` | Employment category | 5 years |
| `home_ownership` | Housing category | RENT |
| `purpose` | Stated purpose category | debt_consolidation |
| `fico_range_low` | Lower FICO range bound | 680 |
| `delinq_2yrs` | Prior two-year delinquency count | 0 |
| `revol_util` | Revolving utilisation, percentage points | 35 |
| `inq_last_6mths` | Prior six-month enquiry count | 1 |
| `open_acc` | Open account count | 6 |

`term_months=36` is fixed request metadata, not a twelfth model feature.
`existing_monthly_debt_usd=1000` is an additional finance/accounting source,
not a twelfth feature. Here monthly income is USD 5,000 and existing DTI is 20%.
The proposed new EMI is excluded from model DTI and included once in combined
burden. Unknown evidence is null; a valid zero is never treated as missing.

The binary target is `Charged Off=1`, `Fully Paid=0` among selected historical
funded, resolved 36-month US Lending Club loans. Class-1 probability is a
historical charge-off estimate for this task, not a current universal default
probability, a precise 12-month default forecast or an approval probability.
Missing required evidence produces WITHHELD/null; it is never zero risk.
Unknown employment and missing utilisation have the frozen supported
preprocessing paths with explicit caveats.

Policy `demo-policy-v1` is separate from model risk. PASS/REVIEW/FAIL describes
illustrative product/evidence/support/affordability checks. PASS is not lender
approval. The finance illustration assumes 36 months, 12% nominal annual
reducing-balance APR, fees excluded and a 40% combined-burden review guideline.
Neither assumption is a regulatory rule or lender quotation.

## Why this model was selected

Development used 2011–2012 loans; 2013 supplied calibration/selection data.
The model and protocol were frozen before the single authorized 2014 final
evaluation. The deployed choice is sigmoid-calibrated Logistic Regression,
not an untrained placeholder and not XGBoost chosen by reputation.

Stored 2013 selection evidence: Logistic Regression Brier **0.104904** and
average precision **0.196685**, versus calibrated XGBoost Brier **0.105258**
and AP **0.192900**. XGBoost did not meet the required improvement margin.
The dummy reference had Brier 0.108095 and AP 0.123260. These are selection
results, not independent final-test results.

The saved 2014 final results concern **162,570** loans:

| Stored measure | Result |
|---|---:|
| ROC-AUC | 0.642617 |
| Average precision (AP) | 0.210428 |
| Brier score | 0.115053 |
| Log loss | 0.386152 |
| Observed charge-off share | 13.726% |
| Mean predicted probability | 12.635% |
| Overall underprediction | 1.091 percentage points |

These show modest discrimination and imperfect calibration. They are copied
from the existing measured-results record, not recomputed in S8. Higher occupied
risk bands had few observations; the two above 40% had 44 and 4 cases. Do not
claim 95% accuracy, protected-group fairness, bank readiness, SHAP explanations
or validation for modern/Indian/rejected applicants. See
[ML_RESEARCH.md](../ML_RESEARCH.md) and [the model card](../machine_learning/model_card.md).
The 2014 holdout remains sealed; no retraining or recalibration is needed for
this demonstration.

## Three working differentiators

1. **Decision Stability Lab (S5):** sends a genuine hypothetical assessment to
   the existing FastAPI endpoint. In default fixed-debt mode an income change
   holds existing monthly payments fixed and the backend derives DTI.
   Explicit-DTI mode replaces the obligations assumption; it does not add the
   inferred debt again. Risk changes are percentage points and describe model
   sensitivity, not causal effects or guaranteed credit improvement.
2. **Evidence Priority (S6):** a versioned deterministic decision-impact policy
   ranks actual blocked financial/risk outputs, support/policy review and
   informational caveats, with reasons and correction actions. It does not
   sample missing FICO/income, claim learned feature importance, or establish
   empirical value-of-information/acquisition superiority. The original
   masked-data research benchmark is deferred / NOT RUN.
3. **Responsible Alternatives and report (S7):** requires explicit positive
   minimum borrowing need and compares at most three supported smaller amounts
   using shared backend finance/policy calculations. Candidate historical risk
   is NOT COMPUTED. Less financing is a tradeoff, not an optimal offer. The
   report assembles only genuine current available results and marks missing,
   stale or unavailable sections honestly; browser printing preserves caveats.

## Complete fictional case and rehearsal

Use [data/samples/applicant_a.json](../data/samples/applicant_a.json), which contains:

```json
{"term_months":36,"loan_amnt":15000,"annual_inc":60000,"dti":20,"existing_monthly_debt_usd":1000,"emp_length":"5 years","home_ownership":"RENT","purpose":"debt_consolidation","fico_range_low":680,"delinq_2yrs":0,"revol_util":35,"inq_last_6mths":1,"open_acc":6}
```

1. Start at Overview. State the US historical/USD/36-month and fictional-only
   scope. Load the clearly labelled fictional demo and inspect the field units.
2. Submit Assessment. Show real risk, separate illustrative policy and finance,
   versions, evidence and limitations. If the backend is unavailable, demonstrate
   its retry message; never substitute rehearsed values as a fresh prediction.
3. Open Stability Lab. Keep existing debt fixed at USD 1,000/month and change
   income to USD 54,000. Explain backend-derived DTI of approximately 22.2222%.
   Compare actual risk and burden with signed percentage-point changes.
4. Open Explore. Explain the genuine complete-evidence/no-invented-gap state.
   Enter explicit minimum need USD 10,000 and request financial comparisons.
   State that candidate risk is not computed.
5. Open Decision Report. Identify timestamps, original risk and whichever
   sections genuinely survived this browser's volatile handoff. Use Print /
   Save as PDF; point out the retained assumptions and research limitations.
6. Demonstrate missing evidence separately: return to Assessment, clear FICO
   and reassess. Risk must remain WITHHELD/null while known finance may remain
   available. Explore should identify the actual FICO blocker. This is a new
   original assessment, so prior sensitivity/alternative sections clear.
7. Clear the workspace. Direct Results/Report navigation without a recoverable
   original must show empty/recovery states and disabled report printing.

The manual workspace uses bounded volatile memory and a 15-minute lease, with
current-source/version guards and latest-section freshness. Full navigation
cannot share ordinary JavaScript variables. Only the exact labelled fictional
original workflow may use its expiring session fallback; manual profiles and
optional sensitivity/evidence/alternatives sections are never serialized there.
Unsupported worker lifetime can lose sections: explain missing sections rather
than claiming successful recovery. Saving a PDF is an explicit browser/user
action; use fictional details in demonstration files.

## Verified prior reference outputs, not fallback predictions

The following are **actual S7 fictional runtime observations from November 14,
2026**, model `revive-s2-v1-4003c53f5f39`, policy `demo-policy-v1`.
They are reference values for parity/rehearsal; the live UI must use actual API
responses or explicitly identified genuine saved fictional results.

Applicant A returned historical charge-off probability **15.53717735807111%**,
EMI **USD 498.214647/month**, combined burden **29.96429294%**, illustrative PASS.
Its fixed-debt USD 54,000 income scenario returned **16.347567248621706%** risk
and approximately **33.29365883%** burden, with unchanged EMI. This is an observed
model response, not a causal interpretation.

With minimum need USD 10,000, the finance-only rows were:

| Amount USD | EMI USD/month | Combined burden | EMI delta USD/month | Burden delta pp |
|---:|---:|---:|---:|---:|
| 15,000 original | 498.214647 | 29.964293% | 0 | 0 |
| 13,500 | 448.393182 | 28.967864% | -49.821465 | -0.996429 |
| 12,000 | 398.571718 | 27.971434% | -99.642929 | -1.992859 |
| 10,000 | 332.143098 | 26.642862% | -166.071549 | -3.321431 |

All returned illustrative PASS, not approval. Alternative risk was not computed.
New S8 execution and deployment observations belong in [status.md](../status.md),
separate from these dated prior checks.

## Submission checklist and separate gates

| Deliverable / decision | Current evidence or required action |
|---|---|
| Source repository | Owner-selected [Revive source](https://github.com/Vaddi-Srisanth/Revive); verified private. Evaluator access requires owner-managed access or a separate visibility decision |
| Accepted S7 source | `de8d13e81d6e063365f7470a91dcc2e2e477d2d5`; preserve full S0–S7 history |
| Local application and optional hosting | Run `python local_execution/run_app.py`; historical S8 container/resource evidence is preserved in [the archived runbook](archive/s8-deployment.md). Review [future hosting](FUTURE_HOSTING.md) before any public release |
| Live HTTPS frontend URL | **NOT DEPLOYED / pending separate owner approval**, provider/payment/private provisioning and external smoke verification |
| Live API readiness/metadata | Same approved HTTPS origin; verify `/readyz`, `/health`, metadata and a real fictional assessment externally after deployment |
| Kaggle Models URL and version | **NOT PUBLISHED**; deferred until nearer November 21, 2026, with separate owner approval |
| Model visibility/license | Public visibility and Apache-2.0 are pending owner decisions; no license or publication approval inferred |
| Model provenance and integrity | Trusted frozen release, manifest/model/audit hash checks; no datasets, evaluation registers or private bytes in source/public static files |
| Scientific results | Existing model card and stored results above; no new holdout evaluation |
| HOD rehearsal | Complete and missing-evidence flows, three differentiators, safe recovery, honest section loss and print preview |
| Browser coverage | Actual S8 Chromium desktop/390px mobile and native Safari desktop/print checks, plus limited Zen 1.24b/Gecko core smoke, are recorded in status; official Firefox, full Gecko, physical mobile/iOS/Android and Windows coverage are NOT RUN |
| Owner review | S8 is already committed locally; current cleanup commit/push/merge, paid host creation, public deployment and Kaggle publication require separate approval |

The live application/API URL proves serving; a Kaggle URL/version proves model
publication. A private source repository URL proves neither. Faculty submission
deadline: **November 21, 2026**.
