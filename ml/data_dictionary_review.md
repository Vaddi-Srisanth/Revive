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
