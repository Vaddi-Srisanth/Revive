"""Build local, deterministic chronological CSV splits after reconciliation."""

# HUMAN READING MAP
# This is offline machine-learning/data source, not a browser prediction endpoint.
# Build local, deterministic chronological CSV splits after reconciliation.
# Read the named functions and the guarded CLI at the bottom; importing does not request real training.
# Real data requires the existing authorization; do not reopen the consumed 2014 final holdout.
# The running app uses the separate frozen artifact, which this organization task never rewrites.

import argparse
import csv
from contextlib import ExitStack
from pathlib import Path
from tempfile import TemporaryDirectory

from machine_learning.audit_raw import (
    EXPECTED,
    FEATURES,
    LABELS,
    AuditError,
    audit,
    cli_output_path,
    sha256,
    write_report,
)

# Historical temporal boundary: later loans never enter the earlier training partition.
SPLITS = {2011: "development", 2012: "development", 2013: "validation", 2014: "test"}


def build(archive: Path, member: str, destination: Path, *, expected=None) -> dict:
    """Create chronological splits only after audited counts and data-quality checks pass."""
    expected = EXPECTED if expected is None else expected
    destination = Path(destination)
    if destination.exists():
        raise AuditError("output directory already exists")
    destination.parent.mkdir(parents=True, exist_ok=True)
    with TemporaryDirectory(prefix=".s1-", dir=destination.parent) as temp:
        pending = Path(temp) / "dataset"
        pending.mkdir()
        with ExitStack() as handles:
            writers = {}
            for split in dict.fromkeys(SPLITS.values()):
                file = handles.enter_context(
                    (pending / f"{split}.csv").open("x", encoding="utf-8", newline="")
                )
                writers[split] = csv.DictWriter(
                    file, (*FEATURES, "target"), lineterminator="\n"
                )
                writers[split].writeheader()

            def write_row(year, row):
                writers[SPLITS[year]].writerow(row)

            report = audit(archive, member, sink=write_row, scratch=Path(temp))

        if any(
            tuple(report["cohort"][str(year)][status] for status in LABELS) != counts
            for year, counts in expected.items()
        ):
            raise AuditError("historical benchmark mismatch; no splits published")
        if any(
            key.endswith(":invalid") and count
            for year in report["quality"].values()
            for key, count in year.items()
        ):
            raise AuditError("invalid cohort feature values require review; no splits published")
        if any(
            key.endswith(":missing") and key not in {"emp_length:missing", "revol_util:missing"}
            for year in report["quality"].values()
            for key in year
        ):
            raise AuditError("missing required cohort features need review; no splits published")
        if report["duplicates"]["cross_split_id_rows"]:
            raise AuditError("repeated loan IDs across splits require review; no splits published")
        report["split_years"] = SPLITS
        report["output_sha256"] = {file.name: sha256(file) for file in sorted(pending.glob("*.csv"))}
        write_report(pending / "data_audit.json", report)
        pending.rename(destination)
    return report


def main():
    """Run the historical dataset-building CLI; normal application startup never calls it."""
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("archive", type=Path)
    parser.add_argument("--member", required=True)
    parser.add_argument("--output", type=Path, required=True)
    args = parser.parse_args()
    try:
        output = cli_output_path(args.output)
        report = build(args.archive, args.member, output)
    except (AuditError, OSError) as error:
        parser.exit(2, f"Build failed: {error}\n")
    print(f"Published splits for {report['cohort_total']} reconciled rows.")


if __name__ == "__main__":
    main()
