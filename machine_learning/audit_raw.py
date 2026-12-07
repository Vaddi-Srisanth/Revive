"""Offline streaming audit for the accepted Lending Club CSV."""

# HUMAN READING MAP
# This is offline machine-learning/data source, not a browser prediction endpoint.
# Offline streaming audit for the accepted Lending Club CSV.
# Read the named functions and the guarded CLI at the bottom; importing does not request real training.
# Real data requires the existing authorization; do not reopen the consumed 2014 final holdout.
# The running app uses the separate frozen artifact, which this organization task never rewrites.

import argparse
import csv
import hashlib
import io
import json
import re
import sqlite3
from collections import Counter
from collections.abc import Callable
from contextlib import closing
from decimal import Decimal, InvalidOperation
from math import isfinite
from pathlib import Path
from random import Random
from tempfile import TemporaryDirectory
from zipfile import BadZipFile, ZipFile

FEATURES = (
    "loan_amnt", "annual_inc", "dti", "emp_length", "home_ownership", "purpose",
    "fico_range_low", "delinq_2yrs", "revol_util", "inq_last_6mths", "open_acc",
)
CATEGORIES = ("emp_length", "home_ownership", "purpose")
NUMERIC = tuple(field for field in FEATURES if field not in CATEGORIES)
COUNTS = {"delinq_2yrs", "inq_last_6mths", "open_acc", "fico_range_low"}
LABELS = {"Fully Paid": 0, "Charged Off": 1}
EXPECTED = {2011: (12602, 1499), 2012: (37567, 5903), 2013: (88044, 12378),
            2014: (140255, 22315)}
SOURCE_URL = "https://www.kaggle.com/datasets/wordsforthewise/lending-club"
DATA_DIRECTORY = Path(__file__).resolve().parents[1] / "data"
MAX_MEMBER_BYTES = 4 * 1024**3
QUANTILE_SAMPLE_SIZE = 10000
MISSING = {"", "n/a", "na", "null"}
ISSUE_DATE = re.compile(r"(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)-(\d{4})")
TERM = re.compile(r"(\d{1,3}) months")
NUMBER = re.compile(r"[+-]?(?:[0-9]+(?:\.[0-9]*)?|\.[0-9]+)(?:[eE][+-]?[0-9]+)?")
KNOWN_STATUSES = {
    *LABELS, "Current", "Default", "In Grace Period", "Late (16-30 days)",
    "Late (31-120 days)", "Issued",
    "Does not meet the credit policy. Status:Fully Paid",
    "Does not meet the credit policy. Status:Charged Off",
}
RowSink = Callable[[int, dict[str, str | int]], None]


class AuditError(ValueError):
    """An audit gate failed."""


def sha256(path: Path) -> str:
    """Return a file fingerprint without parsing its rows or executing stored objects."""
    with path.open("rb") as handle:
        return hashlib.file_digest(handle, "sha256").hexdigest()


class HashedReader(io.RawIOBase):
    """Hash the uncompressed member as the CSV reader consumes it."""

    def __init__(self, stream):
        self.stream = stream
        self.digest = hashlib.sha256()
        self.size = 0

    def readable(self):
        return True

    def readinto(self, buffer):
        count = self.stream.readinto(buffer)
        self.size += count
        if self.size > MAX_MEMBER_BYTES:
            raise AuditError("accepted member exceeds the streaming byte limit")
        self.digest.update(memoryview(buffer)[:count])
        return count


class NumericSummary:
    """Exact count and extrema, with a bounded deterministic sample for quantiles."""

    def __init__(self):
        self.count = 0
        self.minimum = float("inf")
        self.maximum = -float("inf")
        self.sample = []
        self.random = Random(0)

    def add(self, value):
        self.count += 1
        self.minimum = min(self.minimum, value)
        self.maximum = max(self.maximum, value)
        if len(self.sample) < QUANTILE_SAMPLE_SIZE:
            self.sample.append(value)
        else:
            index = self.random.randrange(self.count)
            if index < QUANTILE_SAMPLE_SIZE:
                self.sample[index] = value

    def report(self):
        if not self.sample:
            return {"count": 0}
        sample = sorted(self.sample)
        return {
            "count": self.count, "min": self.minimum, "max": self.maximum,
            "sample_size": len(sample),
            **{name: sample[round(q * (len(sample) - 1))]
               for name, q in (("p01", 0.01), ("median", 0.5), ("p99", 0.99))},
        }


def cli_output_path(output: Path) -> Path:
    """Validate the local output boundary before either CLI creates anything."""
    approved = DATA_DIRECTORY.parent.resolve() / DATA_DIRECTORY.name
    absolute = output.absolute()
    if ".." in output.parts or not absolute.is_relative_to(approved):
        raise AuditError("output must be inside the project data/ directory")
    resolved = absolute.resolve()
    if (approved.resolve() != approved or resolved == approved
        or not resolved.is_relative_to(approved)):
        raise AuditError("output must be inside the project data/ directory")
    return resolved


def normalize_feature(field: str, raw: str, quality: Counter) -> tuple[str, float | None]:
    """Normalize one source value and record missingness or invalid-value counts."""
    value = raw.strip()
    if value != raw:
        quality[f"{field}:whitespace"] += 1
    if value.lower() in MISSING:
        quality[f"{field}:missing"] += 1
        if value:
            quality[f"{field}:sentinel"] += 1
        return ("Unknown" if field == "emp_length" else ""), None
    if field in CATEGORIES:
        return value, None
    if field == "revol_util":
        value = value.removesuffix("%")
    try:
        if not NUMBER.fullmatch(value):
            raise InvalidOperation
        exact = Decimal(value)
        if (
            exact < 0
            or (field in {"loan_amnt", "annual_inc"} and exact == 0)
            or (field in COUNTS and exact != exact.to_integral_value())
            or (field == "fico_range_low" and not 300 <= exact <= 850)
        ):
            raise InvalidOperation
        number = float(exact)
        if not isfinite(number):
            raise InvalidOperation
    except InvalidOperation:
        quality[f"{field}:invalid"] += 1
        return raw.strip(), None
    return value, number


def _header(reader):
    names = reader.fieldnames or []
    required = {*FEATURES, "issue_d", "term", "loan_status"}
    missing = required.difference(names)
    if missing:
        raise AuditError("CSV missing required columns: " + ", ".join(sorted(missing)))
    if len(set(names)) != len(names):
        raise AuditError("CSV contains duplicate column names")
    return names


def audit(archive: Path, member: str, *, sink: RowSink | None = None,
          scratch: Path | None = None) -> dict:
    """Scan one accepted member. IDs are hashed in temporary local storage."""
    archive = Path(archive)
    initial_stat = archive.stat()
    archive_hash = sha256(archive)
    exclusions = Counter()
    excluded_groups = Counter()
    cohort = {str(year): Counter({status: 0 for status in LABELS}) for year in EXPECTED}
    quality = {str(year): Counter() for year in EXPECTED}
    development = {field: NumericSummary() for field in NUMERIC}
    categories = {field: Counter() for field in CATEGORIES}
    duplicates = Counter(missing_id_rows=0, repeated_id_rows=0, cross_split_id_rows=0)
    raw_rows = 0

    try:
        with ZipFile(archive) as source, TemporaryDirectory(prefix=".audit-", dir=scratch) as temp:
            members = [entry for entry in source.infolist() if entry.filename == member]
            if len(members) != 1 or members[0].is_dir():
                raise AuditError("expected exactly one accepted CSV member matching --member")
            if members[0].file_size > MAX_MEMBER_BYTES:
                raise AuditError("accepted member exceeds the streaming byte limit")

            with (closing(sqlite3.connect(Path(temp) / "ids.sqlite")) as db,
                  source.open(members[0]) as stream):
                db.execute("CREATE TABLE seen (digest BLOB PRIMARY KEY, split INTEGER)")
                hashed = HashedReader(stream)
                with io.TextIOWrapper(io.BufferedReader(hashed), encoding="utf-8-sig",
                                      newline="") as text:
                    reader = csv.DictReader(text, strict=True)
                    names = _header(reader)
                    for row in reader:
                        raw_rows += 1
                        if None in row or None in row.values():
                            exclusions["malformed_row"] += 1
                            continue
                        date = ISSUE_DATE.fullmatch(row["issue_d"].strip())
                        term = TERM.fullmatch(row["term"].strip())
                        if not date:
                            exclusions["invalid_issue_date"] += 1
                            continue
                        if not term:
                            exclusions["invalid_term"] += 1
                            continue
                        year = int(date[1])
                        months = int(term[1])
                        status = row["loan_status"]
                        if year not in EXPECTED or months != 36 or status not in LABELS:
                            safe_status = status if status in KNOWN_STATUSES else "unrecognized"
                            if year not in EXPECTED:
                                reason = "outside_years"
                            elif months != 36:
                                reason = "outside_term"
                            else:
                                reason = f"status:{safe_status}"
                            exclusions[reason] += 1
                            if year in EXPECTED:
                                excluded_groups[(year, months, safe_status)] += 1
                            continue

                        year_key = str(year)
                        cohort[year_key][status] += 1
                        normalized = {}
                        for field in FEATURES:
                            value, number = normalize_feature(field, row[field], quality[year_key])
                            normalized[field] = value
                            if year <= 2012 and number is not None:
                                development[field].add(number)
                        identifier = row.get("id", "").strip()
                        if not identifier:
                            duplicates["missing_id_rows"] += 1
                        else:
                            digest = hashlib.sha256(identifier.encode()).digest()
                            split = 2012 if year <= 2012 else year
                            inserted = db.execute(
                                "INSERT OR IGNORE INTO seen VALUES (?, ?)", (digest, split)
                            )
                            if inserted.rowcount == 0:
                                duplicates["repeated_id_rows"] += 1
                                first_split = db.execute(
                                    "SELECT split FROM seen WHERE digest = ?", (digest,)
                                ).fetchone()[0]
                                if first_split != split:
                                    duplicates["cross_split_id_rows"] += 1

                        if year <= 2012:
                            for field in CATEGORIES:
                                value = normalized[field]
                                if value and len(value) <= 128 and (
                                    value in categories[field] or len(categories[field]) < 256
                                ):
                                    categories[field][value] += 1
                                elif value:
                                    quality[year_key][f"{field}:category_overflow"] += 1
                        if sink is not None:
                            sink(year, normalized | {"target": LABELS[status]})
    except (BadZipFile, csv.Error, UnicodeError) as error:
        raise AuditError("invalid ZIP or CSV encoding/structure") from error

    final_stat = archive.stat()
    if (initial_stat.st_size, initial_stat.st_mtime_ns) != (
        final_stat.st_size, final_stat.st_mtime_ns
    ):
        raise AuditError("archive changed during audit")
    reconciled = all(
        tuple(cohort[str(year)][status] for status in LABELS) == counts
        for year, counts in EXPECTED.items()
    )
    return {
        "source": {
            "reference": SOURCE_URL, "archive_name": archive.name, "member": member,
            "archive_sha256": archive_hash, "member_sha256": hashed.digest.hexdigest(),
            "member_bytes": hashed.size, "header": names,
            "usage_terms": "unresolved", "observation_cutoff": "unresolved",
        },
        "raw_rows": raw_rows, "cohort": cohort,
        "cohort_total": sum(sum(group.values()) for group in cohort.values()),
        "historical_benchmark_matched": reconciled,
        "exclusions": exclusions,
        "excluded_groups": [
            {"year": year, "term_months": term, "status": status, "count": count}
            for (year, term, status), count in sorted(excluded_groups.items())
        ],
        "quality": quality, "duplicates": duplicates,
        "development": {
            "numeric": {field: stats.report() for field, stats in development.items()},
            "categories": categories,
            "quantile_method": "nearest index in deterministic reservoir, up to 10000 per field",
        },
        "cleaning": "No rows capped or deduplicated. Normalized whitespace and missing markers.",
        "features": FEATURES, "label_map": LABELS,
    }


def write_report(path: Path, report: dict) -> None:
    """Write aggregate audit evidence as JSON, not row-level borrower records."""
    path.write_text(json.dumps(report, indent=2, sort_keys=True, allow_nan=False) + "\n",
                    encoding="utf-8")


def main():
    """Run the historical offline audit CLI only when explicitly authorized."""
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("archive", type=Path)
    parser.add_argument("--member", required=True)
    parser.add_argument("--output", type=Path, required=True)
    args = parser.parse_args()
    try:
        output = cli_output_path(args.output)
        output.parent.mkdir(parents=True, exist_ok=True)
        report = audit(args.archive, args.member, scratch=output.parent)
        with TemporaryDirectory(prefix=".audit-report-", dir=output.parent) as temp:
            pending = Path(temp) / output.name
            write_report(pending, report)
            pending.replace(output)
        print(f"Audited {report['raw_rows']} rows; selected {report['cohort_total']}.")
        if not report["historical_benchmark_matched"]:
            parser.exit(2, "Historical benchmark mismatch. Review the audit report.\n")
    except (AuditError, OSError) as error:
        parser.exit(2, f"Audit failed: {error}\n")


if __name__ == "__main__":
    main()
