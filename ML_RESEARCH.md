# REVIVE — ML Research Protocol and Dataset Contract

**Document ID:** REVIVE-ML-001 | **Version:** 1.0 | **As of:** 2026-11-11  
**Research status:** S1 audit and S2 frozen model/evaluation completed; see the S2 measured-results addendum and [status.md](status.md) for current evidence. Sections 1–13 preserve the original research protocol and its review gates.
**Evidence classes:** **[AUDITED]** user-uploaded aggregate reports; **[SOURCE-DEFINED]** lending-field definitions reviewed in prior research; **[PROPOSED]** experimental design; **[UNVERIFIED]** demands new raw-dataset inspection or trained output.

## 1. Scientific claim, scope and estimand

Core task is **retrospective binary classification of Lending Club charge-off versus fully repaid**, among loans that have observed terminal `loan_status` and belong to a specified historical 36-month origination cohort. This is **not** the probability that an arbitrary applicant will default next month or in exactly 12 months; not a regulatory approval model; and not evidence about repayment among rejected applicants.

**Target:** `y = 1` if exact status `Charged Off`, `y = 0` if exact status `Fully Paid`. Exclude all other statuses in the first experiment; report exclusions and resulting potential **right-censoring/resolved-only selection bias**. Note a charge-off is an accounting status, not necessarily complete absence of recoveries. Never use `loan_status` as feature.

**Prediction stage:** Underwriting-style **pre-pricing** review after relevant applicant and bureau facts are available. No feature from after loan performance begins; no lender-assigned rate or grade. `loan_amnt` may be the listed amount after a credit department reduction: it is a **documented approximation** to a proposed underwriting amount, not verified identical to original request.

## 2. Primary sources and data lineage

**Original user-held dataset:** Kaggle Lending Club 2007–2018 accepted/rejected loans (`wordsforthewise/lending-club`), compressed original outside this planning pack. Do not publish, upload to Git, or redistribute raw records until dataset usage terms are reviewed. No full dataset included in this archive.

**Uploaded reports inspected to prepare this pack:**
- `REVIVE_X_Dataset_Report.zip`: `dataset_profile.json`, `dataset_dictionary.csv`, samples; profiles from chunked scan of entire CSV archives.
- `cohort_audit.csv`: 100 rows of `year × term_months × loan_status` counts.
- `feature_audit.csv`: 12-field missingness across all standard resolved loans.
- `REVIVE_Feature_Quality.csv`: 44 year × feature rows focused on 2011–2014 36-month resolved loans.
- Professor's `ML-MODEL-DEPLOYMENT.pdf` plus teaching `train_model.py`/`main.py`: pipeline→Joblib→FastAPI→Postman; **teaching baseline is churn KNN, not loan outcome evidence**.

Do **not** refer to a sample as a representative draw of the complete cohort: prior accepted sample was stratified by year and status rather than proportionally sampled.

### 2.1 Audited aggregate counts

| Source | Rows | Notes |
|---|---:|---|
| Accepted archive | 2,260,701 | Includes 33 unknown/non-standard rows requiring raw confirmation |
| Rejected archive | 27,648,741 | 9 columns, no subsequent repayment labels |
| Fully Paid | 1,076,751 | Across accepted archive |
| Charged Off | 268,559 | Across accepted archive |
| Current | 878,317 | Especially concentrated in recent years |
| All standard resolved | 1,345,310 | Fully Paid + Charged Off only, across terms/years |

**Chosen [PROPOSED] primary cohort:** 36-month originations `issue_d` year 2011–2014 and standard resolved status; `n = 320,563`.

| Year | Fully Paid | Charged Off | Total | Charged-off share |
|---|---:|---:|---:|---:|
| 2011 | 12,602 | 1,499 | 14,101 | 10.63% |
| 2012 | 37,567 | 5,903 | 43,470 | 13.58% |
| 2013 | 88,044 | 12,378 | 100,422 | 12.33% |
| 2014 | 140,255 | 22,315 | 162,570 | 13.73% |
| Total | 278,468 | 42,095 | 320,563 | 13.13% |

These percentages are **historical cohort charge-off shares**, not population prevalence of all applicants or estimates of true probability for rejected applications.

### 2.2 Audit findings in selected cohort [AUDITED]

- 11 model candidate features examined; 9 have no reported nulls under audit's `.isna()` test.
- `emp_length` missing 16,925 / 320,563 ≈ 5.28%; categorical `Unknown` branch, do not assign 0 years.
- `revol_util` missing 181 / 320,563 ≈ 0.056%; impute from **training-only median**, with missingness indicator.
- Audit found 0 nonpositive `annual_inc`, 0 negative `dti`, 0 `fico_range_low` outside 300–850 on selected cohort using the checked rules.
- Does **not** establish uniqueness, detailed outlier distributions, loan amount support, categorical vocabularies, source license, complete time-of-decision provenance, actual dataset observation date, or absence of all sentinel strings/infinite numeric values.

## 3. Final initial feature shortlist (11 columns)

| Feature | Type | Semantic unit | At predicted stage | Treatment |
|---|---|---|---|---|
| `loan_amnt` | numeric | USD listed/proposed amount | Amount on recorded loan listing; may be adjusted by lender | Keep with caveat; distribution/support audit |
| `annual_inc` | numeric | USD/year | Borrower reported | Require positive and finite; outlier study |
| `dti` | numeric | percentage points; `20` = 20% | Existing-debt ratio per Lending Club definition | Never substitute affordability after new loan |
| `emp_length` | category | original strings (`< 1 year`, `10+ years`, etc.) | Applicant attribute | Impute `Unknown` and one-hot |
| `home_ownership` | category | `RENT`, `MORTGAGE`, `OWN`, etc. | Applicant/bureau | Training vocab, `unknown` handling |
| `purpose` | category | e.g., `debt_consolidation` | Applicant stated | One-hot after whitelist |
| `fico_range_low` | numeric | FICO score lower bound | Bureau information | Validate 300–850; no invented FICO |
| `delinq_2yrs` | numeric count | prior delinquencies | Bureau historical | Nonnegative count |
| `revol_util` | numeric | percentage points; can exceed 100 historically | Bureau historical | Training median + missing flag; avoid blind 100% cap |
| `inq_last_6mths` | numeric count | enquiries | Bureau historical | Nonnegative count |
| `open_acc` | numeric count | open accounts | Bureau historical | Nonnegative count |

**`term`** is held fixed at 36 months for this model and retained in request metadata; do not place a constant feature in the initial model. **Excluded:** `int_rate`, `grade`, `sub_grade`, `installment`, `funded_amnt`, `funded_amnt_inv`, `verification_status` (initial version), `out_prncp`, `total_pymnt`, `total_rec_*`, `last_pymnt_d`, `recoveries`, `collection_recovery_fee`, `last_fico_range_*`, `settlement_*`, `hardship_*`, IDs, geography and employer names. `issue_d` is used for split/cohort only, never prediction feature.

### 3.1 Data provenance gate before claiming underwriting availability

Time-of-decision is an explicit **assumption** partly supported by field definitions, not established by a missingness test. Verify against original Lending Club data dictionary/field list and note `loan_amnt` may have changed before posting. Credit reports need to be available at review time. If any proposed feature is found post-decision or ill-defined, eliminate it from model+API+UI+tests together. No alternative model may secretly require rate/grade.

## 4. Mandatory raw-data audit still to run (do not silently skip)

1. Verify `issue_d` parsing (e.g., `Jan-2014`) and archive observation cutoff; establish early originations' status maturity and full unresolved denominators by year and term. The selected cohort has terminal statuses, **not proof that no unresolved loans existed**.
2. Check per-year min/median/P01/P99/max for income, debt ratio, amount, FICO, counts, utilisation; distinguish extreme but genuine values, invalid strings, unit anomalies and sentinel values; define training-only clipping **if justified**.
3. Inspect categorical levels by year, blank strings, whitespace, `n/a`, zero codes, `emp_length` unexpected values; generate reproducible vocabulary and `UNKNOWN` mapping.
4. Check duplicates using trustworthy identifiers **only if available and appropriate**; never rely on `member_id` (100% missing in full profile). Record deduplication policy.
5. Confirm how `dti` excludes the current/proposed loan and maybe mortgage debt per original source. Test `annual_inc` and `dti` unit conversions with synthetic invariant cases.
6. Verify dataset/source licence, usage restrictions, publication rights and source snapshot date; keep source records out of public repo and log outputs.
7. Select reasonable observed-feature support boundaries based only on development data, not arbitrary guesses; add OOD/unsupported scenario flag.
8. Produce a machine-readable `data_audit.json` recording counts and exclusions; hash raw input files and selected training table.

## 5. Cohorts, splitting, imputation and leakage control

**Primary fixed chronological benchmark [PROPOSED]:**
- **Development/train:** issue years **2011–2012**: 57,571 loans. Within this period use reproducible CV or internal temporal holdout for hyperparameter search; ensure supervised transforms fitted only on training folds.
- **Validation and calibration:** issue year **2013**: 100,422 loans. Use this year to choose operating threshold, evaluate calibration, and freeze model/policy settings; if fitting calibrator here, report that results on 2013 are no longer fully unbiased validation.
- **Untouched out-of-time test:** issue year **2014**: 162,570 loans. Never use to select features, model family, hyperparameters, calibration method, or thresholds.

Note unusual size skew (57k train vs 100k validation vs 162k test), and historical distribution shift. This is a deliberate conservative temporal benchmark, not necessarily the highest achievable performance. If it underfits, define a **secondary** pre-registered protocol (e.g., 2011–2013 development with an internal earlier validation and 2014 test) before looking at final-test metrics. Never covertly switch protocols to optimise the 2014 score.

**No random train/test mixing as primary performance evidence.** May run a random split as a clearly secondary diagnostic only. Preserve 2011/2012/2013/2014 cohort counts and target prevalence in reports.

**Pipeline:** numeric imputation from training folds only (median for genuine missing); categorical `Unknown` and `OneHotEncoder(handle_unknown='ignore')`; optional numeric scaler for Logistic Regression. XGBoost native handling or shared preprocessing contract, with consistent feature ordering. All preprocessing, chosen fitted model and probability calibration must be serialisable together or wrapped in a versioned artifact that the API loads in one controlled operation. Do not fit imputer/scaler/encoder on test or validation before splitting. Treat string `Unknown` and missingness differently from `< 1 year`.

**Calibration:** evaluate raw scores and Brier/reliability; prefer sigmoid/isotonic only based on validation/development evidence and sample sizes. Calibration data cannot overlap model fitting unless cross-validated calibration is appropriately implemented. Record calibrator version and positive class (`1`). Avoid calling uncalibrated XGBoost output a well-calibrated default probability.

**Class imbalance:** ~13% in selected cohort. Avoid choosing winner by accuracy; do not SMOTE before splitting; if experimenting with sample weights/resampling, apply only within training folds, then calibrate on population-like data and report impact.

## 6. Model experiments and selection rule

| Candidate | Why | Model-selection evidence |
|---|---|---|
| Dummy prevalence / constant score | Sanity baseline | Brier, average precision prevalence reference |
| Logistic Regression | Explainable benchmark | Calibrated performance, stability, deployment simplicity |
| XGBoost | Tabular nonlinear challenger | Same holdout and feature contract; measured improvement vs complexity |
| Random Forest (optional) | Extra baseline if time | Not required for launch |

**Metrics:** ROC-AUC; average precision (PR-AUC as AP and explicitly label); Brier; log loss; reliability curves and calibration-in-the-large; confusion matrix, precision/recall, false-positive/false-negative rates at **validation-selected** risk threshold; by-year and by missingness cohort slices; bootstrap uncertainty intervals where feasible (sample units loan records; note potential borrower repeats). Record class counts and positive-class mapping.

**Model selection:** predefine whether to prioritise out-of-time calibration plus discrimination. Suggested rule: exclude models that fail reproducibility/leakage/contract tests; among eligible models favour calibrated Brier + AP with defensible complexity. Do not state a numeric winning target before training.

**Explainability:** Logistic Regression coefficients (after documented encoding) as baseline; SHAP for tree models only if library compatibility, latency and correct background/reference are tested. Explain influences on **model output**, not causal reasons or policy denial. For probabilities, SHAP log-odds vs probability scale must be disclosed.

## 7. Research experiment: Decision Stability

**Manipulations permitted:** annual income shock -5/-10/-20%, different supported `loan_amnt` values, consistent existing-debt computation, and optional valid credit-history changes explicitly labelled hypothetical. Preserve borrower constants; never automatically alter FICO simply due to income change.

**Dependence:** original model DTI is prior obligations / income, not proposed new EMI. If applicant provides only annual income and DTI, infer `existing_monthly_debt = dti/100 * annual_inc/12` for scenarios, then hold this debt constant while income changes and recompute `dti`. The applicant's recorded historical DTI interpretation may differ from real product obligations; this is a demo assumption, disclosed. Compute combined burden using simulated new-loan EMI separately.

**Report:** `baseline_p`, `scenario_p`, `delta_pp = 100 * (scenario_p - baseline_p)`, rule status before/after, policy-flip indicator, affordability-flip threshold (for deterministic rules), change summary, within-support warning. Never invent p-values or monotonicity. A stability range from chosen scenarios is not a confidence interval. Measure flip rates on held-out 2014 cases without using the test set for design changes.

### S5 implementation boundary — November 13, 2026

The paragraph above preserves the original proposed research experiment; it is
not permission to reopen evaluation data. The current owner-approved S5 slice
uses fictional runtime cases and synthetic regression tests only. The proposed
held-out 2014 stability experiment is **deferred / NOT RUN**; the holdout, frozen
pipeline, S2 methodology and measured-results addendum remain unchanged.

The lab changes only loan amount, annual income and explicitly hypothetical
existing DTI. By default it holds baseline API-returned monthly debt fixed;
explicit DTI mode instead derives replacement obligations from scenario income.
It does not automatically alter bureau/category evidence. The exact original
DTI/debt pair is retained for zero-change and loan-only scenarios, respecting
S3's accepted consistency tolerance. Outcomes come from the existing `/assess`
route; frontend arithmetic constructs inputs or presents returned-value
accounting/differences, never an independent risk or EMI model. An individual
comparison demonstrates model sensitivity, not causal effects, statistical
significance, portfolio flip rates or a new model-performance evaluation.

## 8. Research experiment: Evidence Priority

**Problem:** which missing *existing* credit/bureau input most affects uncertainty in assessment? The v1 product is sensitivity-ranked evidence acquisition, **not formal economic Expected Value of Information** unless credible utility/cost model exists.

**Procedure:** intentionally mask one or multiple known fields in development/validation/held-out cases; fit conditional feature-value distributions using train data only or transparent realistic restricted candidate values; compute effect of revealing each actual hidden feature value on model output/policy status; compare random, most-missing, global importance, and ranked predicted-impact selection policies. Missing financial facts do not equal zero. Evaluate calibration/error/coverage among automatically assessed cases as function of number or cost of fields requested. Distinguish scored provisional cases from requests withheld for missing critical data.

**Caveats:** conditional imputations are assumptions and may extrapolate to impossible feature combinations. Rank must have evidence, not merely hardcoded field names. Repeating these simulations for each applicant is computationally bounded/cached; enforce performance budgets.

### S6 implementation boundary — November 14, 2026

Section 8 above preserves the original proposed sensitivity-acquisition research
experiment. The owner-approved current S6 implementation instead uses a named,
deterministic decision-impact policy derived from existing backend completeness,
support and affordability rules. Its priority order distinguishes blocked risk
and financial outputs, nonblocking support/policy review, and informational
preprocessing notes, with explicit reasons and stable ties. It does not sample
missing FICO/income/debt values, run model predictions for candidate completions,
assign feature-importance weights or estimate quantitative acquisition benefit.

Exact ordering tests and fictional browser/API cases verify functional behavior;
they do not establish superiority over random/naive acquisition, reduced risk,
causal benefit or formal value of information. The masked-data benchmark is
**deferred / NOT RUN**. No 2014 holdout is reopened, no training/reference
distribution is fitted, and no model, S2 methodology, stored metric or measured
results addendum is changed. A future sensitivity-ranked method would require
separate authorization, a declared protocol and actual evaluation evidence.

## 9. Research experiment: Responsible Alternatives

**Rate:** fixed *illustrative* **12% nominal annual, monthly reducing-balance**, not flat/add-on interest. Monthly rate `r=0.12/12`. `EMI = P*r*(1+r)^n / ((1+r)^n-1)` and zero-interest branch `P/n`. `total_interest = n * EMI - P` (exclude other fees).

**v1 supported:** 36-month amount candidates within observed dataset support, bounded by minimum meaningful financing need and product constraints; do not return $0 as trivial answer. Keep a single pricing assumption across options. Sort by documented objectives (e.g., satisfying illustrative max combined burden of 40%, meeting user minimum need, lower total cost). Show descriptive model what-if probabilities alongside EMI; **never assume lower amount mechanically lowers charge-off risk**.

**24-/60-month comparisons:** only payment/cost illustrations, **no trained-risk estimate** until independently trained/validated per tenor. Loan term is not a model feature in primary model.

**Input controls:** prevent loan amount/term changes that yield unsupported model scenarios; no guarantee a lender would price or approve these terms. Validate mathematical invariants and ranking rationality using test cases.

### S7 implementation boundary — November 14, 2026

Section 9 above preserves the original proposed research experiment. The current
owner-approved S7 implementation is finance-only for alternative amounts: it
reuses server finance, preparation, support and illustrative policy definitions,
requires an explicit positive minimum borrowing need, and generates a bounded
deterministic set of supported smaller amounts. No candidate model inference,
interpolation, guessed probability or assumed risk improvement is performed.
Alternative risk is labelled not computed, not falsely presented as a missing-
evidence WITHHELD prediction. Genuine original and available S5 model outputs
remain separately identified in the decision report.

Candidate costs/burden are mathematical illustrations under the unchanged
36-month, 12% nominal annual reducing-balance and 40% review assumptions, not
bank quotations, financially optimal recommendations, causal effects or actual
approval. The report assembles existing outputs and their provenance; it does
not generate new scientific evidence or audit certification. No holdout is
reopened, model/reference distribution fitted, frozen artifact changed or S2
metric/methodology revised. The original research protocol and measured-results
addendum remain preserved.

## 10. Fairness, accepted/rejected and limitations

- Accepted-funded labels only: no outcome for **27,648,741 rejected records**; rejected != default. Accepted vs rejected score scales/fields differ; rejected `Risk_Score` ~66.9% missing, so do not naïvely align with accepted FICO. Do **descriptive** overlap and missingness analysis only; no raw count-derived approval rate without matched observation coverage.
- Evaluate calibration and errors across available income bands, FICO bands, missingness and other supportable slices, but **do not claim protected-characteristic fairness**; protected group labels for Indian population aren't available.
- Historical US USD FICO model **cannot be validated for India** by relabelling currency or credit system. Keep USD, US historical context, date range, and cohort disclosure visible.
- Resolved-only right-censoring, temporal shift, historical accepted-only selection, original versus listed loan amount, unverifiable income updates, rare categorical levels and OOD scenarios must appear in model card/report.
- Model outcomes are observational associations; nothing in this dataset alone establishes beneficial causal effects of requested interventions.

## 11. Reproducibility and required artifact manifest

Required after training (not present at planning stage):
```
artifacts/
  revive_risk_pipeline.joblib         # fitted preprocessor+model+calibrator or equivalent vetted bundle
  model_manifest.json                 # sha256, python/sklearn/xgboost versions, classes=[0,1], features,
                                      # cohort, target, training date, source hash, calibrator, metrics location
  metrics.json                        # validation and untouched-test metrics, denominators
  calibration.csv                     # binned reliability data
  data_audit.json                     # filters, missingness, outliers, counts, raw hashes
  model_card.md                       # scope, training population, limitations, prohibited claims
```
Keep binary artifacts, large data and potentially sensitive rows out of Git unless size/license/security reviewed. Training script must reproduce artifacts on fresh environment with pinned dependencies and fixed random seeds. Joblib/pickle can execute arbitrary code; **never load untrusted artifacts**, and treat the deployment artifact as a trusted build product.

## 12. Hard scientific gates

- [ ] Confirm source license and exact raw schema/observation cutoff.
- [ ] Audit outliers, blank/sentinel values, duplicate policy, supported feature ranges by selected cohort.
- [ ] Validate feature timing and final DTI definition; note `loan_amnt` limitation.
- [ ] Verify exact 2011–14 cohort population and exclusions from raw rows; no missing data silently dropped.
- [ ] Implement chronological split + train-only preprocessing and calibration separation.
- [ ] Train and compare baselines before asserting chosen algorithm.
- [ ] Freeze threshold and parameters without consulting 2014 final-test metrics.
- [ ] Report calibrated held-out performance honestly; no invented success rates.
- [ ] Validate stability scenarios and evidence ranking on real held-out cases.
- [ ] Produce reproducible model manifest; guard against artifacts from incompatible versions.

## 13. Useful references to verify in project bibliography

- Kaggle dataset: `https://www.kaggle.com/datasets/wordsforthewise/lending-club` (confirm exact archive lineage and license).
- scikit-learn probability calibration: `https://scikit-learn.org/stable/modules/calibration.html`.
- scikit-learn Pipeline: `https://scikit-learn.org/stable/modules/generated/sklearn.pipeline.Pipeline.html`.
- XGBoost Python documentation: `https://xgboost.readthedocs.io/`.
- UCI credit-card default dataset (independent temporal extension): `https://archive.ics.uci.edu/dataset/350/default+of+credit+card+clients`.
- RBI Digital Lending Directions 2025: consult official RBI text for general context; our 40% affordability rule is **not** represented as mandated by RBI.

## S2 measured results — 2026-11-12

The frozen sigmoid-calibrated Logistic Regression model met the 2013 selection
criteria. Its 2013 selection Brier score was 0.104904 against 0.108095 for the
dummy, and AP was 0.196685 against 0.123260. Calibrated XGBoost scored
0.105258 Brier and 0.192900 AP, so it did not meet the improvement margin.

| Partition | Loans | Observed | Mean predicted | ROC-AUC | AP | Brier | Log loss |
|---|---:|---:|---:|---:|---:|---:|---:|
| 2013 selection | 50,211 | 12.326% | 12.341% | 0.646597 | 0.196685 | 0.104904 | 0.359068 |
| 2014 final | 162,570 | 13.726% | 12.635% | 0.642617 | 0.210428 | 0.115053 | 0.386152 |

The final run showed modest discrimination and overall underprediction of
1.091 percentage points. The two occupied risk bands above 40% had 44 and
4 observations. These findings concern funded, resolved 36-month Lending Club
loans. The observation cutoff is unknown, listed amounts may reflect lender
adjustments, and decision-stage bureau timing is unverified. The owner
approved a restricted educational demonstration. API support rules and
illustrative affordability policy are deployment assumptions. See
[the model card](machine_learning/model_card.md).

## Faculty submission roadmap

Deadline: November 21, 2026. The submission requires a verifiable Kaggle Models URL and version. The live prediction API URL is separate. See docs/s3.5-academic.md.

Publish only the approved frozen sigmoid-calibrated Logistic Regression release after separate approval. Its Kaggle Models URL and version are publication evidence. Random Forest, stacking and PCA are optional exploratory research outside the submission critical path. The existing evaluation and model remain frozen.


## S9 isolated experimental research boundary — November 14, 2026

The owner now authorizes separate experimental comparisons of a Logistic
Regression baseline, Random Forest, justified/feasible stacking and optional
controlled PCA. Earlier deferrals describe the submission critical path, not a
production model change. The frozen S2 protocol, manifest, original measured
results above and consumed 2014 final holdout remain unchanged.

Use only approved, hash-verified 2011–2012 development and 2013 validation data,
with the exact eleven features/target and documented source-use authorization.
Lock experiment parameters/seeds before results. Fit imputers, encoders, scaling,
PCA and estimators only on their permitted training partitions. All base/meta
fitting remains in 2011–2012; the existing seed-42 stratified halves of 2013
provide disjoint sigmoid calibration and selection evaluation. These halves
are not claimed to be chronological within 2013. Stacking uses genuine
out-of-fold predictions from three shuffled stratified development-only folds,
with preprocessing refit inside each fold; it does not fit the meta-model on
self-fitted base probabilities. This preserves the development-versus-validation
year boundary, not chronological OOF within development, whose feature-only
split files do not retain dates. Repeated use of the
already studied 2013 cohort makes these exploratory validation comparisons,
not a new independent final-test claim or proof of population improvement.

Record ROC-AUC, average precision, Brier and calibration with sample counts,
parameters, seeds, input hashes, runtime versions and limitations. PCA is an
explicit optional experiment rather than an assumed improvement; do not conflate
it with feature importance. Report unavailable data or infeasible experiments
honestly. Details and actual run artifacts belong to the isolated
[research workflow](machine_learning/s9_research/README.md) and status.md.

Experimental estimators/artifacts remain private, separate from serving bundles
and disconnected from the live frontend/API. S9 never retrains, replaces or makes
selectable the frozen production Logistic Regression model. No experiment may
read/reopen the 2014 holdout, change audit/approval/evaluation records, modify
saved S2 metrics or publish model bytes. Kaggle publication remains a separately
approved provenance deliverable; it is not an inference service.


### S9 measured exploratory validation comparison — 2026-11-14

The isolated fixed-protocol run used 57,571 development rows from 2011–2012
and the existing 2013 partition of 100,422 rows. Its disjoint seed-42 calibration
and selection halves each contain 50,211 rows. Base/meta estimators and all
preprocessing/PCA fit only on development; sigmoid calibration used only the
calibration half. The selection half was already studied in S2, so these results
are exploratory reused-validation comparisons. The consumed 2014 holdout was
not opened. The one-thread Python 3.13.3 run completed in about 12.1 seconds.

| Experimental candidate, sigmoid calibrated | ROC-AUC | Average precision | Brier | ECE10 |
|---|---:|---:|---:|---:|
| Fresh Logistic S2 recipe | 0.646458789 | 0.196548694 | 0.104909741 | 0.002094400 |
| Random Forest | 0.644638906 | 0.191799423 | 0.105144026 | 0.006306945 |
| Logistic + Forest stacking | 0.648863027 | 0.197448866 | 0.104933936 | 0.006245151 |
| Matched scaled-numeric Logistic control | 0.646420319 | 0.196602828 | 0.104910799 | 0.002028044 |
| Matched numeric PCA6 Logistic | 0.629334656 | 0.185516401 | 0.105576153 | 0.000612417 |

ECE10 is an equal-width ten-bin absolute calibration diagnostic on the probability
scale, with bin counts/rates retained in the private aggregate record. It is
sensitive to binning and does not alone establish better calibration. Both raw
and calibrated metrics, log loss, fixed hyperparameters/seeds, package versions,
input hashes and workflow digest are recorded in ignored
`artifacts/s9-research/2026-11-14-fixed-v1/comparison.json` and its companion
protocol/partition records. No row-level predictions or model binaries are saved.

These are actual exploratory reused-validation measurements, not independent
final-test evidence. Stacking improved ROC-AUC/AP in this run but had worse Brier
and ECE10 than the fresh Logistic baseline. Random Forest was worse on all four
reported measures. Numeric PCA6 had worse discrimination and Brier than its
matched control despite a smaller binned ECE10; ECE alone is not evidence of an
overall improvement. No candidate establishes an overall production improvement,
and none is promoted or made selectable. No uncertainty interval or significance
test was computed; small differences must not be described as significant.

The archived frozen S2 selection reference remains separate: ROC-AUC
0.646596615, AP 0.196684996, Brier 0.104903533. The fresh experimental recipe
refit is not exact reproduction parity with that archived result; the reason for
the small difference has not been established. It does not modify or invalidate
the verified frozen serving artifact, and no 2014 evaluation was repeated.
