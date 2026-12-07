# S1 source and feature review

The planning pack identifies the Wordsforthewise Lending Club archive as the
candidate source. Verify the exact archive version, permitted use, source
dictionary and observation cutoff with the ML owner. The Q4 filename identifies
origination coverage and does not establish when outcomes were observed.

| Field | Meaning at intended review stage | Evidence or concern |
|---|---|---|
| loan_amnt | Listed loan principal in USD | Listing may follow lender adjustment. The original requested amount is unverified. |
| annual_inc | Applicant annual income in USD | Confirm source timing and reporting convention. |
| dti | Existing obligations as percentage points of monthly income | Excludes proposed EMI. Historical mortgage and obligation conventions require confirmation. |
| emp_length | Employment-length category | Preserve source categories. Map documented blank/sentinel inputs to Unknown. |
| home_ownership | Housing category | Verify source categories and timing. |
| purpose | Loan-purpose category | Verify source categories and timing. |
| fico_range_low | Lower bound of application-time FICO band | Verify timing. Later FICO fields are excluded. |
| delinq_2yrs | Prior two-year delinquency count | Verify lookback and bureau snapshot timing. |
| revol_util | Revolving utilization in percentage points | Parse an optional percent sign, allow values above 100, and preserve missing for S2. |
| inq_last_6mths | Prior six-month inquiry count | Verify bureau snapshot timing. |
| open_acc | Open credit-line count | Verify bureau snapshot timing. |

The source loan ID is used only for local duplicate diagnostics. Hashes are
temporary and never exported. An absent ID prevents a conclusive duplicate
assessment for that row. Repeated predictor values alone cannot identify a
duplicate loan. The audit uses no 2014 outcome-feature associations and learns
no thresholds. Funded and resolved-only selection, outcome maturity and the
historical population restrict later claims.

## Verified raw-audit reconciliation (2026-11-15)

The existing, unmodified `machine_learning/audit_raw.py` was run against the identified
archive (SHA-256 `b412cf8d26e30a6302cd5665f03d772987368ff15404e6987a5f910a0981da20`;
see `docs/data-provenance.md`). All documented figures reproduced exactly:

| Benchmark | Documented | Measured |
|---|---|---|
| Raw accepted rows | 2,260,701 | 2,260,701 |
| Selected cohort total | 320,563 | 320,563 |
| 2011 (dev) Fully Paid / Charged Off | 12,602 / 1,499 | 12,602 / 1,499 |
| 2012 (dev) | 37,567 / 5,903 | 37,567 / 5,903 |
| 2013 (validation) | 88,044 / 12,378 | 88,044 / 12,378 |
| 2014 (holdout) | 140,255 / 22,315 | 140,255 / 22,315 |
| Rejected rows (aggregate count only) | 27,648,741 | 27,648,741 |

The rejected-row figure is a count-only streamed measurement
(`data/audit/supplementary_aggregates.json`, local and gitignored); the approved
audit tool audits the accepted member only. Counts above are **verified data
facts**; the feature-timing questions in the table above remain **unresolved
source-timing questions** and are unchanged by this audit.

## Per-year quality-audit findings (verified)

Across the selected 2011–2014 cohort, the only non-empty quality counters are:

| Issue year | `emp_length:missing` | `revol_util:missing` |
|---|---|---|
| 2011 | 555 | 7 |
| 2012 | 1,729 | 41 |
| 2013 | 4,995 | 56 |
| 2014 | 9,646 | 77 |

All other per-year, per-feature counters — invalid numerics, unexpected
sentinels, whitespace anomalies — were **zero** in the reported checks. These
checks support the documented parsing and validity rules for the 11 fields;
they do not establish decision-time availability or resolve the pending
feature-timing and source-definition review. `revol_util` values above 100 exist and are
preserved as legitimate (development-fold max 104.4). Missingness semantics
stay as defined for S2 (train-only median imputation with explicit flagging;
`emp_length` absent → Unknown).

## Duplicate-audit and issue-date summary

- Duplicate audit: **0 repeated IDs, 0 missing IDs, 0 cross-split ID
  collisions** across the 320,563 selected rows (hashed temporary SQLite
  diagnostics; nothing exported).
- Exclusions accounted for exactly: 1,815,137 rows outside 2011–2014 and
  124,968 rows with 60-month terms reconcile the raw file to the selected
  cohort.
- **33 rows have unparseable `issue_d` values.** They are excluded before
  cohort selection and therefore **do not affect the selected cohort, the
  splits, or any frozen S2 result**. Recorded as a minor source anomaly for
  traceability only.

## 2014 isolation reminder

For 2014, only predefined aggregate integrity, count, missingness and validity
summaries were inspected (as recorded above). No 2014 outcome-linked feature
patterns, ranges, categories, or performance were used to change training,
thresholds, imputers or model selection. No retraining, recalibration or S2
model selection was reopened.

## Gate checklist (updated 2026-11-15)

- [x] Confirm exact archive and accepted-member hashes.
- [ ] Verify rights and as-of date evidence in `docs/data-provenance.md`
      (redistributor CC0 label captured 2026-11-15; upstream LendingClub
      rights adjudication OPEN pending faculty review; interim
      private-academic-use risk control recorded - not legal clearance).
- [x] Review current `machine_learning/audit_raw.py`; no modification required — the
      requested per-year × per-feature missing/sentinel/invalid table already
      exists in its output.
- [x] Reconcile counts and documented feature missingness per year.
- [x] Inspect aggregate outputs to confirm no identifiers or row-level records.
- [ ] Obtain research owner sign-off before changing gate status in
      `status.md` (owner adjudications recorded 2026-11-15 as documented
      limitations with gates kept OPEN; formal sign-off pending faculty).

## Feature-timing findings - measured 2026-11-15, classification pending review

Measured per-issue-year input-feature aggregates (2011-2014 selected cohort;
integrity summaries only, no outcome-linked analysis; local gitignored evidence
`data/audit/feature_timing_aggregates.json`):

| Metric | 2011 | 2012 | 2013 | 2014 |
|---|---|---|---|---|
| `dti` maximum | 29.99 | 34.99 | 34.99 | 39.99 |
| rows above 34.99 | 0 | 0 | 0 | 3,610 |
| `loan_amnt` maximum | 35,000 | 35,000 | 35,000 | 35,000 |
| rows at the 35,000 maximum | 685 | 1,604 | 4,317 | 9,990 |
| `fico_range_low` minimum | 660 | 660 | 660 | 660 |
| rows below 660 | 0 | 0 | 0 | 0 |

Additional development-fold observations: `annual_inc` contains an extreme
self-reported value of 7,141,778; `home_ownership` NONE has 35 rows and OTHER
has 40 rows in the development fold.

Classification (historical dataset boundaries are NOT policy rules, and none of
these findings change the frozen model, the 11-feature contract, or serving
behaviour):

1. `dti` era-dependent ceilings - **verified observation.** Development
   (2011-2012) and validation (2013) never exceed 34.99; 2014 extends to 39.99.
   Whether each era maximum reflects LendingClub acceptance policy or value
   censoring is **plausible but not verified**. Consequence: scoring a `dti`
   above 34.99 is extrapolation beyond development support; serving already
   discloses this as an out-of-range warning without clipping.
2. `loan_amnt` 35,000 maximum in every year - **verified observation**
   (consistent with the historical 35k product cap; attribution unverified).
   The share of rows at the maximum grows over time (about 4.9% to 6.1%).
3. `fico_range_low` floor of 660 with zero rows below in any year - **verified
   observation.** Interpretation as LendingClub's historical eligibility
   minimum is **plausible but not verified**; it is a dataset support boundary,
   not a REVIVE approval rule. Scoring below 660 is extrapolation and already
   warned at serving time.
4. `annual_inc` extreme value 7,141,778 - **verified observation** of an
   extreme self-reported value; data-quality note only. Whether any special
   treatment is warranted is a **research-owner/faculty decision**; the frozen
   model applies none.
5. `home_ownership` NONE (35) and OTHER (40) development rows - **verified
   observation** of near-vanishing support categories, relevant to the
   within-development-support caveat for alternatives. Unfamiliar categories
   are already withheld at serving time.

These findings remain outside the committed provenance gate until the research
owner signs off; the pending items in the checklist above are unchanged.

### Research-owner acknowledgement (2026-11-15)

The research owner acknowledges all five measured findings as documented
historical dataset observations and limitations, retained because the
measurements are supported by the existing audit evidence. This is an
acknowledgement, NOT final scientific or faculty sign-off: the formal
feature-timing review gate remains OPEN until feature definitions,
prediction-stage availability and unresolved timing assumptions have been
independently reviewed. No model, eligibility rule or evaluation change is
implied or made.
