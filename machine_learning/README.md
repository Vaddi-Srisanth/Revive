# Offline dataset audit

Use the project Python 3.13.3 environment. Run the synthetic tests with
`python -m pytest machine_learning/test_science.py -q`. The tests create their own fictional
archives. Hosted CI has no access to the real archive.

Run from the project root in PowerShell:

```powershell
.\.venv-revive\Scripts\python.exe -m machine_learning.audit_raw <path-to-local-archive-zip> --member 'accepted_2007_to_2018q4.csv/accepted_2007_to_2018Q4.csv' --output data/data_audit.json
```

The scanner reads only the chosen accepted CSV member as records. It hashes the
outer ZIP and the uncompressed member and keeps duplicate-ID checks in a
temporary SQLite file under the output parent. Reserve disk for that temporary
database and for any split output. Keep the local output private.

After the source, anomaly and feature timing review, use the same archive and
member with `python -m machine_learning.build_dataset` and set `--output data/s1-splits`.
Choose a new output directory for each run. The builder publishes only after
the cohort gate and integrity checks pass. The three CSVs use source order
within each split and keep the target in its own column. Split membership comes
from the filename. Model fitting and train-fold preprocessing belong to S2.

A benchmark mismatch is a review blocker. Keep the standalone audit JSON,
compare the counts with the prior aggregate audit and resolve the discrepancy
before requesting a build. Review hard domain failures and repeated IDs across
splits before publication. The audit retains high finite values and uses
development-only sampled quantiles for descriptive evidence. No fitted
thresholds or cleaned-data exclusions are introduced by this slice.
