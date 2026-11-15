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

The existing, unmodified `ml/audit_raw.py` was run against the identified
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
      rights adjudication still open).
- [x] Review current `ml/audit_raw.py`; no modification required — the
      requested per-year × per-feature missing/sentinel/invalid table already
      exists in its output.
- [x] Reconcile counts and documented feature missingness per year.
- [x] Inspect aggregate outputs to confirm no identifiers or row-level records.
- [ ] Obtain research owner sign-off before changing gate status in
      `status.md`.
