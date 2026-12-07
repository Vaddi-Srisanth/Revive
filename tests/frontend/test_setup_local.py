"""Synthetic first-run setup checks; no network, real bundle or model loading."""

import hashlib
import json
import stat
import subprocess
import sys
import zipfile
from types import SimpleNamespace

import pytest

from backend.app import model_loading
from local_execution import setup_local as setup


@pytest.fixture(autouse=True)
def isolated_local_environment(tmp_path, monkeypatch):
    """A real owner's .venv-revive must never trigger delegation in a unit test."""
    monkeypatch.setattr(setup, "LOCAL_ENV", tmp_path / ".venv-revive")
    monkeypatch.setattr(setup.platform, "python_version", lambda: "3.13.3")


@pytest.fixture
def trusted_synthetic_bundle(tmp_path, monkeypatch):
    """These pinned test bytes are deliberately not a serialized estimator."""
    # Include binary/newline bytes so Windows text-mode translation cannot pass unnoticed.
    model = b"synthetic test bytes, never a pickle\x00\n\r\n\x1a"
    environment = {"python": "synthetic fixture environment"}
    manifest = json.dumps({"artifact": setup.MODEL_NAME,
                           "artifact_sha256": hashlib.sha256(model).hexdigest(),
                           "environment": environment}).encode()
    audit = b'{"fixture":"synthetic aggregate audit only"}'
    contents = {setup.MODEL_NAME: model, "model_manifest.json": manifest, "data_audit.json": audit}
    monkeypatch.setattr(model_loading, "MANIFEST_HASH", hashlib.sha256(manifest).hexdigest())
    monkeypatch.setattr(model_loading, "AUDIT_HASH", hashlib.sha256(audit).hexdigest())
    monkeypatch.setattr(model_loading, "environment", lambda: environment)
    monkeypatch.setattr(model_loading.joblib, "load", lambda *_a, **_k: pytest.fail("Setup must never deserialize"))
    return contents


def archive(path, entries):
    with zipfile.ZipFile(path, "w", compression=zipfile.ZIP_DEFLATED) as handle:
        for name, content in entries:
            handle.writestr(name, content)
    return path


@pytest.mark.parametrize("windows,parts", [(True, ("Scripts", "python.exe")), (False, ("bin", "python"))])
def test_interpreter_layout_supports_both_platform_families(tmp_path, windows, parts):
    assert setup.environment_python(tmp_path, windows=windows) == tmp_path.joinpath(*parts)


def fake_environment(directory):
    directory.mkdir()
    (directory / "pyvenv.cfg").write_text("version = 3.13.3\n")
    executable = setup.environment_python(directory)
    executable.parent.mkdir()
    executable.write_text("synthetic interpreter placeholder, not executable")
    return executable


def test_native_environment_probe_checks_version_system_architecture_and_prefix(tmp_path, monkeypatch):
    directory = tmp_path / "environment"
    expected = fake_environment(directory)
    found = {"python": "3.13.3", "system": setup.platform.system(),
             "machine": setup.platform.machine(), "prefix": str(directory)}
    calls = []
    def run(command, **options):
        calls.append((command, options))
        return SimpleNamespace(stdout=json.dumps(found))
    monkeypatch.setattr(setup.subprocess, "run", run)
    assert setup.verify_native_environment(directory) == expected
    assert calls[0][0][:2] == [str(expected), "-c"]
    assert calls[0][1]["timeout"] == 15
    for field, wrong in [("python", "3.13.9"), ("system", "ForeignOS"), ("machine", "foreign-architecture"), ("prefix", str(tmp_path / "copied-origin"))]:
        original = found[field]
        found[field] = wrong
        with pytest.raises(ValueError, match="incomplete or incompatible"):
            setup.verify_native_environment(directory)
        found[field] = original


def test_foreign_or_partial_environment_is_preserved(tmp_path):
    setup.LOCAL_ENV.mkdir()
    marker = setup.LOCAL_ENV / "keep-owner-work.txt"
    marker.write_text("preserve")
    (setup.LOCAL_ENV / "Scripts").mkdir()
    with pytest.raises(ValueError, match="Preserve it"):
        setup.local_environment(create=True)
    assert marker.read_text() == "preserve"


def test_copied_legacy_venv_is_never_selected(tmp_path):
    copied = tmp_path / ".venv" / "Scripts"
    copied.mkdir(parents=True)
    (copied / "python.exe").write_text("copied Windows executable")
    assert setup.local_environment(create=False) is None
    assert (copied / "python.exe").read_text() == "copied Windows executable"


@pytest.mark.parametrize("system_name,symlinks", [("posix", True), ("nt", False)])
def test_new_native_environment_creation_uses_native_platform_link_mode(monkeypatch, system_name, symlinks):
    calls = []
    class Builder:
        def __init__(self, **options):
            calls.append(options)
        def create(self, path):
            calls.append(path)
    monkeypatch.setattr(setup.venv, "EnvBuilder", Builder)
    # Replace this module's view only; changing global os.name would also alter pathlib.
    monkeypatch.setattr(setup, "os", SimpleNamespace(name=system_name))
    interpreter = setup.environment_python(setup.LOCAL_ENV)
    monkeypatch.setattr(setup, "verify_native_environment", lambda path: interpreter)
    assert setup.local_environment(create=True) == interpreter
    assert calls == [{"with_pip": True, "symlinks": symlinks}, setup.LOCAL_ENV]


def test_native_environment_creation_failure_is_clear(monkeypatch):
    class Builder:
        def __init__(self, **_options):
            pass
        def create(self, _path):
            raise OSError("synthetic disk failure")
    monkeypatch.setattr(setup.venv, "EnvBuilder", Builder)
    with pytest.raises(ValueError, match="Could not create"):
        setup.local_environment(create=True)


def test_exact_flat_zip_is_read_without_extraction(tmp_path, trusted_synthetic_bundle, monkeypatch):
    path = archive(tmp_path / "private.zip", trusted_synthetic_bundle.items())
    monkeypatch.setattr(zipfile.ZipFile, "extractall", lambda *_a, **_k: pytest.fail("No ZIP extraction"))
    monkeypatch.setattr(zipfile.ZipFile, "extract", lambda *_a, **_k: pytest.fail("No ZIP extraction"))
    assert setup.read_private_zip(path) == trusted_synthetic_bundle


@pytest.mark.parametrize("name", ["../revive_risk_pipeline.joblib", "/revive_risk_pipeline.joblib", "folder/revive_risk_pipeline.joblib", "folder\\revive_risk_pipeline.joblib", "C:/revive_risk_pipeline.joblib"])
def test_zip_traversal_or_nested_model_name_is_rejected(tmp_path, trusted_synthetic_bundle, name):
    entries = [(name if field == setup.MODEL_NAME else field, value) for field, value in trusted_synthetic_bundle.items()]
    path = archive(tmp_path / "private.zip", entries)
    with pytest.raises(ValueError, match="exactly the three"):
        setup.read_private_zip(path)
    assert not (tmp_path / "folder").exists()


@pytest.mark.parametrize("extra", ["borrowers.csv", "approval.json", "evaluation-register.jsonl", "secret.txt"])
def test_extra_records_cannot_enter_serving_bundle(tmp_path, trusted_synthetic_bundle, extra):
    path = archive(tmp_path / "private.zip", [*trusted_synthetic_bundle.items(), (extra, b"synthetic forbidden extra")])
    with pytest.raises(ValueError, match="no extras or duplicates"):
        setup.read_private_zip(path)


def test_duplicate_zip_entry_is_rejected(tmp_path, trusted_synthetic_bundle):
    with pytest.warns(UserWarning, match="Duplicate name"):
        path = archive(tmp_path / "private.zip", [*trusted_synthetic_bundle.items(), (setup.MODEL_NAME, b"duplicate")])
    with pytest.raises(ValueError, match="duplicates"):
        setup.read_private_zip(path)


def test_zip_symlink_is_rejected(tmp_path, trusted_synthetic_bundle):
    link = zipfile.ZipInfo(setup.MODEL_NAME)
    link.create_system = 3
    link.external_attr = (stat.S_IFLNK | 0o777) << 16
    path = archive(tmp_path / "private.zip", [(link if name == setup.MODEL_NAME else name, value) for name, value in trusted_synthetic_bundle.items()])
    with pytest.raises(ValueError, match="links"):
        setup.read_private_zip(path)


def test_zip_uncompressed_size_and_archive_size_are_bounded(tmp_path, trusted_synthetic_bundle, monkeypatch):
    large = trusted_synthetic_bundle | {setup.MODEL_NAME: b"x" * (setup.MAX_FILE_BYTES + 1)}
    path = archive(tmp_path / "large.zip", large.items())
    with pytest.raises(ValueError, match="1 MiB"):
        setup.read_private_zip(path)
    monkeypatch.setattr(setup, "MAX_ARCHIVE_BYTES", 32)
    with pytest.raises(ValueError, match="4 MiB"):
        setup.read_private_zip(path)


def test_corrupt_or_missing_zip_fails_clearly(tmp_path):
    with pytest.raises(ValueError, match="missing"):
        setup.read_private_zip(tmp_path / "missing.zip")
    path = tmp_path / "corrupt.zip"
    path.write_bytes(b"not a ZIP archive")
    with pytest.raises(ValueError, match="damaged"):
        setup.read_private_zip(path)


@pytest.mark.parametrize("name", sorted(setup.BUNDLE_NAMES))
def test_each_private_file_hash_is_verified_before_any_target_write(tmp_path, trusted_synthetic_bundle, name):
    wrong = trusted_synthetic_bundle | {name: trusted_synthetic_bundle[name] + b"changed"}
    with pytest.raises(ValueError, match="SHA-256"):
        setup.import_private_bundle(wrong, root=tmp_path)
    assert not (tmp_path / "artifacts").exists()
    assert not (tmp_path / "data").exists()


def test_import_is_idempotent_and_never_deserializes(tmp_path, trusted_synthetic_bundle):
    setup.import_private_bundle(trusted_synthetic_bundle, root=tmp_path)
    before = {name: (path.read_bytes(), path.stat().st_mtime_ns) for name, path in setup.serving_paths(tmp_path).items()}
    setup.import_private_bundle(trusted_synthetic_bundle, root=tmp_path)
    assert {name: (path.read_bytes(), path.stat().st_mtime_ns) for name, path in setup.serving_paths(tmp_path).items()} == before
    assert set(path.relative_to(tmp_path).as_posix() for path in tmp_path.rglob("*") if path.is_file()) == {
        "artifacts/s2-local-2026-11-12/revive_risk_pipeline.joblib",
        "artifacts/s2-local-2026-11-12/model_manifest.json",
        "data/s1-review-splits/data_audit.json",
    }
    setup.check_existing_bundle(root=tmp_path)


def test_existing_different_private_work_prevents_all_import_writes(tmp_path, trusted_synthetic_bundle):
    path = setup.serving_paths(tmp_path)["data_audit.json"]
    path.parent.mkdir(parents=True)
    path.write_bytes(b"preserve different owner audit")
    with pytest.raises(ValueError, match="preserved"):
        setup.import_private_bundle(trusted_synthetic_bundle, root=tmp_path)
    assert path.read_bytes() == b"preserve different owner audit"
    assert not (tmp_path / "artifacts").exists()


def test_symlink_destination_cannot_escape_project(tmp_path, trusted_synthetic_bundle):
    root = tmp_path / "project"
    root.mkdir()
    elsewhere = tmp_path / "private-owner-work"
    elsewhere.mkdir()
    try:
        (root / "artifacts").symlink_to(elsewhere, target_is_directory=True)
    except OSError:
        pytest.skip("Creating symlinks is unavailable in this Windows account")
    with pytest.raises(ValueError, match="escapes|symlink"):
        setup.import_private_bundle(trusted_synthetic_bundle, root=root)
    assert not list(elsewhere.iterdir())


def test_wrong_installed_ml_runtime_prevents_import(tmp_path, trusted_synthetic_bundle, monkeypatch):
    monkeypatch.setattr(model_loading, "environment", lambda: {"python": "changed"})
    with pytest.raises(ValueError, match="Installed packages"):
        setup.import_private_bundle(trusted_synthetic_bundle, root=tmp_path)
    assert not (tmp_path / "artifacts").exists()


def test_pip_is_pinned_binary_only_official_and_does_not_disable_tls(monkeypatch):
    calls = []
    monkeypatch.setattr(setup.subprocess, "run", lambda command, **options: calls.append((command, options)))
    setup.install_requirements()
    command, options = calls[0]
    assert command[:3] == [sys.executable, "-m", "pip"]
    assert "--isolated" in command and "--only-binary=:all:" in command
    assert command[command.index("--index-url") + 1] == "https://pypi.org/simple"
    assert command[-2:] == ["-r", str(setup.ROOT / "requirements.txt")]
    assert "--trusted-host" not in command and options["check"] is True
    assert calls[1][0][-1] == "check"


def test_offline_dependency_check_rejects_missing_or_different_pins(tmp_path, monkeypatch):
    (tmp_path / "backend").mkdir()
    (tmp_path / "machine_learning").mkdir()
    (tmp_path / "backend/requirements.txt").write_text("fastapi==1.2.3\nunused==0.1 ; sys_platform == 'nonexistent'\n")
    (tmp_path / "machine_learning/requirements.txt").write_text("numpy==2.5.4\n")
    monkeypatch.setattr(setup, "ROOT", tmp_path)
    monkeypatch.setattr(setup, "version", lambda name: {"fastapi": "1.2.3", "numpy": "2.5.4"}[name])
    setup.check_dependencies()
    monkeypatch.setattr(setup, "version", lambda _name: "0.0.1")
    with pytest.raises(ValueError, match="does not match"):
        setup.check_dependencies()
    def missing(_name):
        raise setup.PackageNotFoundError
    monkeypatch.setattr(setup, "version", missing)
    with pytest.raises(ValueError, match="Missing pinned"):
        setup.check_dependencies()


def test_wrong_python_fails_before_bundle_environment_or_network(monkeypatch, capsys):
    monkeypatch.setattr(setup.platform, "python_version", lambda: "3.13.9")
    monkeypatch.setattr(setup, "local_environment", lambda **_options: pytest.fail("No environment work"))
    assert setup.main([]) == 1
    assert "3.13.3 exactly" in capsys.readouterr().err


def test_missing_bundle_does_not_create_environment_or_contact_pypi(tmp_path, monkeypatch, capsys):
    monkeypatch.setattr(setup, "local_environment", lambda **_options: pytest.fail("No environment work"))
    assert setup.main(["--bundle", str(tmp_path / "missing.zip")]) == 1
    assert "ZIP is missing" in capsys.readouterr().err


def test_setup_relaunches_in_native_environment_without_activation(tmp_path, trusted_synthetic_bundle, monkeypatch):
    path = archive(tmp_path / "private.zip", trusted_synthetic_bundle.items())
    interpreter = setup.environment_python(setup.LOCAL_ENV)
    monkeypatch.setattr(setup, "local_environment", lambda **_options: interpreter)
    calls = []
    monkeypatch.setattr(setup.subprocess, "run", lambda command, **options: calls.append(command) or SimpleNamespace(returncode=0))
    assert setup.main(["--bundle", str(path)]) == 0
    assert calls[0][0] == str(interpreter)
    assert calls[0][-2:] == ["--bundle", str(path)]


def test_setup_check_is_offline_read_only_and_needs_no_zip(tmp_path, trusted_synthetic_bundle, monkeypatch):
    setup.import_private_bundle(trusted_synthetic_bundle, root=tmp_path)
    before = {path: path.read_bytes() for path in tmp_path.rglob("*") if path.is_file()}
    monkeypatch.setattr(setup, "ROOT", tmp_path)
    monkeypatch.setattr(setup, "check_dependencies", lambda: None)
    monkeypatch.setattr(setup, "install_requirements", lambda: pytest.fail("No pip/network"))
    monkeypatch.setattr(setup, "read_private_zip", lambda _path: pytest.fail("No ZIP needed"))
    assert setup.main(["--check"]) == 0
    assert {path: path.read_bytes() for path in tmp_path.rglob("*") if path.is_file()} == before


def test_setup_dependency_failure_has_no_traceback_or_private_writes(tmp_path, trusted_synthetic_bundle, monkeypatch, capsys):
    path = archive(tmp_path / "private.zip", trusted_synthetic_bundle.items())
    monkeypatch.setattr(setup, "ROOT", tmp_path)
    monkeypatch.setattr(setup, "local_environment", lambda **_options: None)
    def failed():
        raise subprocess.CalledProcessError(1, ["synthetic pip"])
    monkeypatch.setattr(setup, "install_requirements", failed)
    assert setup.main(["--bundle", str(path)]) == 1
    error = capsys.readouterr().err
    assert "installation/check failed" in error and "Traceback" not in error
    assert not (tmp_path / "artifacts").exists()


def test_quoted_home_bundle_path_is_expanded_before_reading(tmp_path, trusted_synthetic_bundle, monkeypatch):
    archive(tmp_path / "private.zip", trusted_synthetic_bundle.items())
    monkeypatch.setenv("HOME", str(tmp_path))
    monkeypatch.setenv("USERPROFILE", str(tmp_path))
    monkeypatch.setattr(setup, "local_environment", lambda **_options: None)
    monkeypatch.setattr(setup, "install_requirements", lambda: None)
    monkeypatch.setattr(setup, "check_dependencies", lambda: None)
    imported = []
    monkeypatch.setattr(setup, "import_private_bundle", lambda contents, **_options: imported.append(contents))
    assert setup.main(["--bundle", "~/private.zip"]) == 0
    assert imported == [trusted_synthetic_bundle]


def test_real_native_environment_has_working_python_and_pip():
    """Exercise real venv creation, including portable macOS libpython and Windows copies."""
    interpreter = setup.local_environment(create=True)
    assert interpreter == setup.environment_python(setup.LOCAL_ENV)
    assert setup.verify_native_environment(setup.LOCAL_ENV) == interpreter
    result = subprocess.run([str(interpreter), "-m", "pip", "--version"],
                            capture_output=True, text=True, timeout=30)
    assert result.returncode == 0, result.stderr
    assert result.stdout.startswith("pip ")
