"""Tiny fictional archive tests for audit, temporal splitting, data-quality and path guards."""

import csv
import io
import os
import subprocess
import sys
from zipfile import ZipFile

import pytest

from machine_learning import audit_raw, build_dataset
from machine_learning.audit_raw import FEATURES, AuditError, audit
from machine_learning.build_dataset import build

MEMBER = "accepted.csv"
FIELDS = (*FEATURES, "issue_d", "term", "loan_status", "id", "int_rate", "recoveries")
EXPECTED = {2011: (1, 0), 2012: (0, 1), 2013: (1, 0), 2014: (0, 1)}


def archive_at(path, rows, fields=FIELDS):
    buffer = io.StringIO(newline="")
    writer = csv.DictWriter(buffer, fieldnames=fields)
    writer.writeheader()
    writer.writerows(rows)
    with ZipFile(path, "w") as archive:
        archive.writestr(MEMBER, buffer.getvalue())
    return path


def row(year, status="Fully Paid", **changes):
    return {
        "loan_amnt": 15000, "annual_inc": 60000, "dti": 20, "emp_length": "n/a",
        "home_ownership": "RENT", "purpose": "other", "fico_range_low": 680,
        "delinq_2yrs": 0, "revol_util": "", "inq_last_6mths": 0, "open_acc": 6,
        "issue_d": f"Jan-{year}", "term": " 36 months", "loan_status": status,
        "id": str(year), "int_rate": "12%", "recoveries": 50,
    } | changes


def test_split_is_reproducible_and_excludes_leakage(tmp_path):
    source = archive_at(tmp_path / "test.zip", [
        row(2010), row(2011), row(2012, "Charged Off", revol_util="120%"),
        row(2013), row(2014, "Charged Off", annual_inc=9999999, purpose="holdout"),
        row(2015), row(2013, term="60 months"), row(2014, "Current"),
    ])
    first = build(source, MEMBER, tmp_path / "first", expected=EXPECTED)
    second = build(source, MEMBER, tmp_path / "second", expected=EXPECTED)
    assert first["output_sha256"] == second["output_sha256"]
    assert first["cohort_total"] == 4
    assert first["exclusions"]["status:Current"] == 1
    assert first["development"]["numeric"]["annual_inc"]["max"] == 60000
    assert "holdout" not in first["development"]["categories"]["purpose"]
    with (tmp_path / "first" / "development.csv").open(newline="") as handle:
        reader = csv.DictReader(handle)
        assert tuple(reader.fieldnames) == (*FEATURES, "target")
        rows = list(reader)
    assert rows[0]["emp_length"] == "Unknown"
    assert rows[0]["revol_util"] == ""
    assert rows[0]["delinq_2yrs"] == "0"
    assert rows[1]["revol_util"] == "120"
    assert rows[1]["target"] == "1"


def test_count_discrepancy_never_publishes(tmp_path):
    source = archive_at(tmp_path / "test.zip", [row(2011)])
    destination = tmp_path / "split"
    with pytest.raises(AuditError, match="benchmark"):
        build(source, MEMBER, destination, expected=EXPECTED)
    assert not destination.exists()
    assert not list(tmp_path.glob(".s1-*"))


def test_missing_header_and_member(tmp_path):
    source = archive_at(tmp_path / "test.zip", [], FIELDS[1:])
    with pytest.raises(AuditError, match="loan_amnt"):
        audit(source, MEMBER)
    with pytest.raises(AuditError, match="member"):
        audit(source, "wrong.csv")


def test_malformed_and_quality_anomalies(tmp_path):
    source = archive_at(tmp_path / "test.zip", [
        row(2011, dti="999", annual_inc=9000000), row(2011, dti="nan"),
        row("bad"), row(2011, term="bad"),
    ])
    report = audit(source, MEMBER)
    assert report["cohort_total"] == 2
    assert report["quality"]["2011"]["dti:invalid"] == 1
    assert report["duplicates"]["repeated_id_rows"] == 1
    assert report["development"]["numeric"]["dti"]["max"] == 999
    assert report["exclusions"]["invalid_issue_date"] == 1
    assert report["exclusions"]["invalid_term"] == 1

    with ZipFile(source, "w") as archive:
        archive.writestr(MEMBER, ",".join(FIELDS) + '\n"unterminated')
    with pytest.raises(AuditError, match="CSV"):
        audit(source, MEMBER)


def test_required_missing_value_blocks_publication(tmp_path):
    source = archive_at(tmp_path / "test.zip", [
        row(2011, fico_range_low=""), row(2012, "Charged Off"),
        row(2013), row(2014, "Charged Off"),
    ])
    destination = tmp_path / "split"
    with pytest.raises(AuditError, match="missing required"):
        build(source, MEMBER, destination, expected=EXPECTED)
    assert not destination.exists()


def test_duplicate_across_splits_blocks_publication(tmp_path):
    source = archive_at(tmp_path / "test.zip", [
        row(2011), row(2012, "Charged Off"), row(2013, id="2011"),
        row(2014, "Charged Off"),
    ])
    with pytest.raises(AuditError, match="across splits"):
        build(source, MEMBER, tmp_path / "split", expected=EXPECTED)
    assert not (tmp_path / "split").exists()


@pytest.mark.parametrize(("feature", "value"), [
    ("delinq_2yrs", "1.00000000000000001"),
    ("dti", "-1e-400"),
    ("dti", "NaN"),
    ("dti", "Infinity"),
    ("dti", "1e999"),
    ("dti", "20%"),
])
def test_invalid_numeric_source(tmp_path, feature, value):
    source = archive_at(tmp_path / "test.zip", [row(2011, **{feature: value})])
    report = audit(source, MEMBER)
    assert report["quality"]["2011"][f"{feature}:invalid"] == 1
    assert report["development"]["numeric"][feature] == {"count": 0}


def test_invalid_values_do_not_contaminate_development_summary(tmp_path):
    source = archive_at(tmp_path / "test.zip", [
        row(2011, dti=0), row(2012, dti=-5, fico_range_low=900),
        row(2013, dti=400, fico_range_low=850), row(2014, dti=600, fico_range_low=300),
    ])
    report = audit(source, MEMBER)
    assert report["quality"]["2012"]["dti:invalid"] == 1
    assert report["quality"]["2012"]["fico_range_low:invalid"] == 1
    stats = report["development"]["numeric"]
    for field, valid in (("dti", 0), ("fico_range_low", 680)):
        assert stats[field] == dict(
            count=1, sample_size=1, min=valid, max=valid, p01=valid, median=valid, p99=valid
        )


@pytest.fixture
def local_cli(tmp_path, monkeypatch):
    monkeypatch.chdir(tmp_path)
    monkeypatch.setattr(audit_raw, "DATA_DIRECTORY", tmp_path / "data", raising=False)
    monkeypatch.setattr(audit_raw, "EXPECTED", EXPECTED)
    monkeypatch.setattr(build_dataset, "EXPECTED", EXPECTED)
    archive_at(tmp_path / "test.zip", [
        row(2011), row(2012, "Charged Off"), row(2013), row(2014, "Charged Off"),
    ])
    return tmp_path


def run_cli(monkeypatch, module, output):
    monkeypatch.setattr(sys, "argv", [
        module.__name__, "test.zip", "--member", MEMBER, "--output", str(output),
    ])
    module.main()


@pytest.mark.parametrize("module", [audit_raw, build_dataset])
@pytest.mark.parametrize("absolute", [False, True])
def test_cli_accepts_local_data_destination(local_cli, monkeypatch, module, absolute):
    output = "data/nested/audit.json" if module is audit_raw else "data/nested/splits"
    run_cli(monkeypatch, module, local_cli / output if absolute else output)
    assert (local_cli / output).exists()


@pytest.mark.parametrize("module", [audit_raw, build_dataset])
@pytest.mark.parametrize("output", ["outside/new", "data/../outside/new", "absolute"])
def test_cli_rejects_outside_data_without_writes(local_cli, monkeypatch, capsys, module, output):
    if output == "absolute":
        output = local_cli / "outside" / "new"
    with pytest.raises(SystemExit) as error:
        run_cli(monkeypatch, module, output)
    assert error.value.code == 2
    assert "output must be inside" in capsys.readouterr().err
    assert sorted(path.name for path in local_cli.iterdir()) == ["test.zip"]


@pytest.mark.parametrize("module", [audit_raw, build_dataset])
@pytest.mark.parametrize("link_at_root", [False, True])
def test_cli_rejects_link_escape(local_cli, monkeypatch, capsys, module, link_at_root):
    outside = local_cli / "outside"
    outside.mkdir()
    link = local_cli / "data"
    if not link_at_root:
        link.mkdir()
        link /= "redirect"
    junction = False
    try:
        link.symlink_to(outside, target_is_directory=True)
    except OSError:
        if os.name != "nt":
            raise
        result = subprocess.run(
            ["cmd", "/c", "mklink", "/J", str(link), str(outside)], capture_output=True
        )
        if result.returncode:
            pytest.skip("this environment cannot create a Windows symlink or junction")
        junction = True
    try:
        with pytest.raises(SystemExit) as error:
            run_cli(monkeypatch, module, link / "new" / "result")
        assert error.value.code == 2
        assert "output must be inside" in capsys.readouterr().err
        assert not list(outside.iterdir())
    finally:
        if junction:
            link.rmdir()
        else:
            link.unlink()


def test_wrong_width_rows_are_counted(tmp_path):
    source = tmp_path / "test.zip"
    with ZipFile(source, "w") as archive:
        archive.writestr(MEMBER, ",".join(FIELDS) + "\nshort,row\n" + ",".join(["x"] * 50))
    report = audit(source, MEMBER)
    assert report["raw_rows"] == 2
    assert report["cohort_total"] == 0
    assert report["exclusions"] == {"malformed_row": 2}


def test_duplicate_header_rejected(tmp_path):
    source = archive_at(tmp_path / "test.zip", [], (*FIELDS, "dti"))
    with pytest.raises(AuditError, match="duplicate column"):
        audit(source, MEMBER)


def test_ambiguous_member_rejected(tmp_path):
    source = archive_at(tmp_path / "test.zip", [])
    with ZipFile(source, "a") as archive, pytest.warns(UserWarning, match="Duplicate name"):
        archive.writestr(MEMBER, "")
    with pytest.raises(AuditError, match="exactly one"):
        audit(source, MEMBER)


def test_failed_build_preserves_previous_output_and_cleans_scratch(tmp_path):
    rows = [row(2011), row(2012, "Charged Off"), row(2013), row(2014, "Charged Off")]
    source = archive_at(tmp_path / "test.zip", rows)
    valid = tmp_path / "valid"
    build(source, MEMBER, valid, expected=EXPECTED)
    before = {path.name: path.read_bytes() for path in valid.iterdir()}

    with pytest.raises(AuditError, match="already exists"):
        build(source, MEMBER, valid, expected=EXPECTED)
    archive_at(source, rows[:-1])
    failed = tmp_path / "failed"
    with pytest.raises(AuditError, match="benchmark"):
        build(source, MEMBER, failed, expected=EXPECTED)

    assert {path.name: path.read_bytes() for path in valid.iterdir()} == before
    assert not failed.exists()
    assert not list(tmp_path.glob(".s1-*"))
