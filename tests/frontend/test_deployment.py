"""Deployment safeguards with synthetic private bytes; no model deserialization."""

import base64
import hashlib
import os
import sys
from pathlib import Path
from types import SimpleNamespace

import pytest

from scripts import provision_model as provision
from scripts import start_production as startup

ROOT = Path(__file__).resolve().parents[2]


@pytest.fixture
def private_fixture(tmp_path, monkeypatch):
    """Clearly synthetic serving bytes, not a fitted estimator or borrower rows."""
    root = tmp_path / "synthetic-repository"
    (root / "samples").mkdir(parents=True)
    fixture = b'{"fixture":"fictional readiness test only"}\n'
    (root / "samples/applicant_a.json").write_bytes(fixture)
    contents = {
        provision.MODEL_NAME: b"not a pickle: synthetic trusted-byte fixture",
        "model_manifest.json": b'{"fixture":"synthetic manifest"}\n',
        "data_audit.json": b'{"fixture":"synthetic aggregate audit"}\n',
    }
    monkeypatch.setattr(provision, "ROOT", root)
    monkeypatch.setattr(startup, "ROOT", root)
    monkeypatch.setattr(provision, "APPROVED_HASHES", {
        name: hashlib.sha256(value).hexdigest() for name, value in contents.items()
    })
    monkeypatch.setattr(provision, "FIXTURE_HASH", hashlib.sha256(fixture).hexdigest())
    monkeypatch.setattr(startup.platform, "python_version", lambda: "3.13.3")
    monkeypatch.delenv("REVIVE_PRIVATE_DIR", raising=False)
    monkeypatch.delenv("REVIVE_SECRET_ENCODING", raising=False)
    monkeypatch.delenv("REVIVE_BIND_HOST", raising=False)
    monkeypatch.delenv("PORT", raising=False)
    directory = tmp_path / "private"
    directory.mkdir()
    for name, value in contents.items():
        (directory / name).write_bytes(value)
    return root, directory, contents


def test_binary_verification_reads_only_three_approved_files(private_fixture):
    root, directory, contents = private_fixture
    (directory / "not-approved-secret.txt").write_text("must never be exported")
    provision.verify_fixture(root)
    assert provision.verify_bundle(directory) == contents
    assert set(contents) == {provision.MODEL_NAME, "model_manifest.json", "data_audit.json"}


@pytest.mark.parametrize("encoding", ["binary", "base64"])
def test_private_export_roundtrip_preserves_verified_bytes(private_fixture, tmp_path, encoding):
    _root, _directory, contents = private_fixture
    output = provision.write_bundle(contents, tmp_path / "export", encoding=encoding)
    expected = {name + ".b64" if name == provision.MODEL_NAME and encoding == "base64" else name
                for name in contents}
    assert {path.name for path in output.iterdir()} == expected
    assert provision.verify_bundle(output, encoding=encoding) == contents
    if os.name != "nt":
        assert output.stat().st_mode & 0o777 == 0o700
        assert all(path.stat().st_mode & 0o777 == 0o400 for path in output.iterdir())


@pytest.mark.parametrize("name", [provision.MODEL_NAME, "model_manifest.json", "data_audit.json"])
def test_tampered_private_file_is_rejected_before_export(private_fixture, name, tmp_path):
    _root, directory, contents = private_fixture
    (directory / name).write_bytes(b"synthetic tampered bytes")
    with pytest.raises(ValueError, match="digest mismatch"):
        provision.verify_bundle(directory)
    contents[name] = b"synthetic tampered bytes"
    output = tmp_path / "must-not-exist"
    with pytest.raises(ValueError, match="digest mismatch"):
        provision.write_bundle(contents, output)
    assert not output.exists()


def test_missing_file_does_not_search_repository_or_network(private_fixture):
    _root, directory, _contents = private_fixture
    (directory / provision.MODEL_NAME).unlink()
    with pytest.raises(ValueError, match="unavailable"):
        provision.verify_bundle(directory)


def test_base64_rejects_malformed_text_and_accepts_dashboard_newline(private_fixture):
    _root, directory, contents = private_fixture
    source = directory / (provision.MODEL_NAME + ".b64")
    source.write_bytes(b"invalid private base64!\n")
    with pytest.raises(ValueError, match="base64 encoding is invalid"):
        provision.verify_bundle(directory, encoding="base64")
    source.write_bytes(base64.b64encode(contents[provision.MODEL_NAME]) + b"\r\n")
    assert provision.verify_bundle(directory, encoding="base64") == contents
    source.write_bytes(base64.b64encode(b"tampered but valid base64"))
    with pytest.raises(ValueError, match="digest mismatch"):
        provision.verify_bundle(directory, encoding="base64")


def test_private_reads_are_bounded(private_fixture, monkeypatch):
    _root, directory, _contents = private_fixture
    monkeypatch.setattr(provision, "MAX_FILE_BYTES", 2)
    with pytest.raises(ValueError, match="serving limit"):
        provision.verify_bundle(directory)


def test_readonly_provider_symlinks_are_verified_not_blindly_trusted(private_fixture, tmp_path):
    _root, directory, contents = private_fixture
    mount = tmp_path / "synthetic-provider-mount"
    mount.mkdir()
    for name in contents:
        (mount / name).symlink_to(directory / name)
    assert provision.verify_bundle(mount) == contents
    (directory / provision.MODEL_NAME).write_bytes(b"changed mounted bytes")
    with pytest.raises(ValueError, match="digest mismatch"):
        provision.verify_bundle(mount)


def test_output_refuses_existing_directory_without_overwriting(private_fixture):
    _root, directory, contents = private_fixture
    before = {path.name: path.read_bytes() for path in directory.iterdir()}
    with pytest.raises(ValueError, match="new directory"):
        provision.write_bundle(contents, directory)
    assert {path.name: path.read_bytes() for path in directory.iterdir()} == before


def test_output_refuses_repository_path_and_symlink_alias(private_fixture, tmp_path):
    root, _directory, contents = private_fixture
    with pytest.raises(ValueError, match="outside the repository"):
        provision.write_bundle(contents, root / "private-export")
    alias = tmp_path / "alias"
    alias.symlink_to(root, target_is_directory=True)
    with pytest.raises(ValueError, match="outside the repository"):
        provision.write_bundle(contents, alias / "private-export")


def test_no_extra_private_records_can_be_exported(private_fixture, tmp_path):
    _root, _directory, contents = private_fixture
    contents["evaluation-register.jsonl"] = b"synthetic forbidden record"
    with pytest.raises(ValueError, match="Only the three"):
        provision.write_bundle(contents, tmp_path / "export")
    assert not (tmp_path / "export").exists()


def test_canonical_export_uses_only_frozen_serving_paths(private_fixture):
    root, _directory, contents = private_fixture
    model_root = root / "artifacts/s2-local-2026-11-12"
    model_root.mkdir(parents=True)
    (root / "data/s1-review-splits").mkdir(parents=True)
    for name, value in contents.items():
        destination = (root / "data/s1-review-splits" if name == "data_audit.json" else model_root)
        (destination / name).write_bytes(value)
    # No training/development/validation/holdout CSV exists in this test repository.
    assert provision.local_bundle(root) == contents
    (root / "samples/applicant_a.json").write_bytes(b"changed public fixture")
    with pytest.raises(ValueError, match="fixture digest mismatch"):
        provision.local_bundle(root)


@pytest.mark.parametrize("value", ["0", "65536", "-1", "12.5", "1e4", " 10000", "١٠٠٠٠", ""])
def test_port_rejects_unsafe_or_ambiguous_values(value):
    with pytest.raises(ValueError, match="PORT"):
        startup.production_port(value)


@pytest.mark.parametrize("value", ["1", "10000", "65535"])
def test_port_accepts_valid_host_port(value):
    assert startup.production_port(value) == int(value)


def test_startup_has_one_worker_no_profile_access_logs_and_loopback_option(private_fixture, monkeypatch):
    _root, directory, _contents = private_fixture
    calls = []
    monkeypatch.setenv("REVIVE_PRIVATE_DIR", str(directory))
    monkeypatch.setenv("REVIVE_BIND_HOST", "127.0.0.1")
    monkeypatch.setenv("PORT", "18080")
    monkeypatch.setitem(sys.modules, "uvicorn", SimpleNamespace(run=lambda *a, **k: calls.append((a, k))))
    assert startup.main() == 0
    args, config = calls[0]
    assert args == ("backend.app.production:create_production_app",)
    assert config["factory"] is True and config["workers"] == 1
    assert config["host"] == "127.0.0.1" and config["port"] == 18080
    assert config["access_log"] is False and config["server_header"] is False
    assert config["proxy_headers"] is False and config["limit_concurrency"] == 64
    assert config["timeout_keep_alive"] == 5 and config["timeout_graceful_shutdown"] == 20
    assert os.environ["REVIVE_PRIVATE_DIR"] == str(directory)


def test_render_decodes_to_private_ephemeral_directory_and_cleans_on_exit(private_fixture, tmp_path, monkeypatch):
    _root, _directory, contents = private_fixture
    source = provision.write_bundle(contents, tmp_path / "render-secrets", encoding="base64")
    monkeypatch.setenv("REVIVE_PRIVATE_DIR", str(source))
    monkeypatch.setenv("REVIVE_SECRET_ENCODING", "base64")
    captured = []

    def run(_app, **config):
        runtime = Path(os.environ["REVIVE_PRIVATE_DIR"])
        captured.append(runtime)
        assert runtime != source and provision.verify_bundle(runtime) == contents
        assert runtime.stat().st_mode & 0o777 == 0o700
        assert config["host"] == "0.0.0.0" and config["port"] == 10000

    monkeypatch.setitem(sys.modules, "uvicorn", SimpleNamespace(run=run))
    assert startup.main() == 0
    assert captured and not captured[0].exists()
    assert os.environ["REVIVE_PRIVATE_DIR"] == str(source)
    assert provision.verify_bundle(source, encoding="base64") == contents


@pytest.mark.parametrize("failure", ["version", "port", "host", "encoding", "missing", "tamper", "fixture"])
def test_startup_fails_closed_before_model_import(private_fixture, monkeypatch, capsys, failure):
    root, directory, _contents = private_fixture
    monkeypatch.setenv("REVIVE_PRIVATE_DIR", str(directory))
    if failure == "version":
        monkeypatch.setattr(startup.platform, "python_version", lambda: "3.13.9")
    elif failure == "port":
        monkeypatch.setenv("PORT", "0")
    elif failure == "host":
        monkeypatch.setenv("REVIVE_BIND_HOST", "192.168.1.2")
    elif failure == "encoding":
        monkeypatch.setenv("REVIVE_SECRET_ENCODING", "automatic")
    elif failure == "missing":
        (directory / provision.MODEL_NAME).unlink()
    elif failure == "tamper":
        (directory / provision.MODEL_NAME).write_bytes(b"synthetic sensitive sentinel")
    else:
        (root / "samples/applicant_a.json").write_bytes(b"changed fixture")
    monkeypatch.setitem(sys.modules, "uvicorn", SimpleNamespace(run=lambda *_a, **_k: pytest.fail("must not serve")))
    assert startup.main() == 1
    stderr = capsys.readouterr().err
    assert "startup configuration failed" in stderr
    assert "synthetic sensitive sentinel" not in stderr
    assert os.environ["REVIVE_PRIVATE_DIR"] == str(directory)


def test_provision_cli_errors_do_not_export_or_deserialize(private_fixture, capsys, tmp_path):
    _root, directory, _contents = private_fixture
    (directory / provision.MODEL_NAME).write_bytes(b"synthetic not-a-pickle")
    assert provision.main(["verify", "--private-dir", str(directory)]) == 1
    output = capsys.readouterr()
    assert "digest mismatch" in output.err and "not-a-pickle" not in output.err
    assert not (tmp_path / "unexpected-output").exists()


def test_image_and_render_config_exclude_private_payloads_and_keep_runtime_pins():
    dockerfile = (ROOT / "Dockerfile").read_text()
    assert "FROM python:3.13.3-slim-bookworm" in dockerfile
    assert "-r backend/requirements.txt -r ml/requirements.txt" in dockerfile
    assert "libgomp1" in dockerfile and "USER 1000:1000" in dockerfile
    assert 'CMD ["python", "scripts/start_production.py"]' in dockerfile
    copy_lines = [line for line in dockerfile.splitlines() if line.startswith("COPY ")]
    assert copy_lines and not any(line.startswith("COPY . ") for line in copy_lines)
    assert not any(any(path in line for path in ("artifacts/", "data/", "tests/", ".joblib", ".env"))
                   for line in copy_lines)
    assert not any(line.startswith(("ARG ", "ADD ")) for line in dockerfile.splitlines())
    blueprint = (ROOT / "render.yaml").read_text()
    for setting in ("runtime: docker", "autoDeployTrigger: off", "healthCheckPath: /readyz",
                    "numInstances: 1", "value: /etc/secrets", "value: base64"):
        assert setting in blueprint
    assert "revive_risk_pipeline.joblib.b64" not in blueprint
    assert not any(marker in blueprint for marker in ("generateValue:", "fromDatabase:", "secretFiles:"))


def test_dockerignore_starts_default_deny_with_narrow_reincludes_and_secret_denials():
    rules = [line.strip() for line in (ROOT / ".dockerignore").read_text().splitlines()
             if line.strip() and not line.startswith("#")]
    assert rules[0] == "**"
    assert "!frontend/" in rules and "!frontend/assets/js/*.js" in rules
    assert "!backend/app/*.py" in rules and "!samples/applicant_a.json" in rules
    assert not any(rule in rules for rule in ("!**", "!data/", "!artifacts/", "!tests/", "!*.json"))
    for denial in (".git", ".env*", "**/*.joblib", "**/*.joblib.b64", "**/*.b64",
                   "**/model_manifest.json", "**/data_audit.json", "artifacts/", "data/", "tests/"):
        assert denial in rules and rules.index(denial) > max(i for i, rule in enumerate(rules) if rule.startswith("!"))
