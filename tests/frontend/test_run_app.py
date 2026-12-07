"""The simple local launcher needs no container, cloud, or mode configuration."""

import argparse
import sys
from pathlib import Path
from types import SimpleNamespace

import pytest

from local_execution import run_app


@pytest.fixture(autouse=True)
def no_real_environment_delegation(tmp_path, monkeypatch):
    """The owner's real installed environment must never be launched by unit tests."""
    monkeypatch.setattr(run_app, "LOCAL_ENV", tmp_path / ".venv-revive")


@pytest.mark.parametrize("value", ["0", "65536", "-1", "12.5", "1e4", " 8000", "٨٠٠٠", ""])
def test_invalid_ports_fail_before_starting_a_server(value):
    with pytest.raises(argparse.ArgumentTypeError):
        run_app.local_port(value)


@pytest.mark.parametrize("value", ["1", "8000", "65535"])
def test_valid_local_ports(value):
    assert run_app.local_port(value) == int(value)


def test_one_command_serves_the_complete_app_on_loopback_without_access_logs(monkeypatch):
    calls = []
    monkeypatch.setattr(run_app.platform, "python_version", lambda: "3.13.3")
    monkeypatch.setitem(sys.modules, "uvicorn", SimpleNamespace(run=lambda *a, **k: calls.append((a, k))))
    assert run_app.main([]) == 0
    args, config = calls[0]
    assert args == ("backend.app.web_app:create_web_app",)
    assert config["factory"] is True and config["workers"] == 1
    assert config["host"] == "127.0.0.1" and config["port"] == 8000
    assert config["access_log"] is False and config["proxy_headers"] is False
    assert config["server_header"] is False


def test_port_override_does_not_enable_public_binding(monkeypatch):
    calls = []
    monkeypatch.setattr(run_app.platform, "python_version", lambda: "3.13.3")
    monkeypatch.setitem(sys.modules, "uvicorn", SimpleNamespace(run=lambda *a, **k: calls.append(k)))
    assert run_app.main(["--port", "18080"]) == 0
    assert calls[0]["port"] == 18080 and calls[0]["host"] == "127.0.0.1"
    with pytest.raises(SystemExit):
        run_app.main(["--host", "0.0.0.0"])


def test_wrong_python_version_fails_before_startup(monkeypatch, capsys):
    monkeypatch.setattr(run_app.platform, "python_version", lambda: "3.13.9")
    monkeypatch.setitem(sys.modules, "uvicorn", SimpleNamespace(run=lambda *_a, **_k: pytest.fail("must not start")))
    assert run_app.main([]) == 1
    assert "Python 3.13.3" in capsys.readouterr().err


def test_local_installation_keeps_both_original_dependency_specs():
    root = Path(__file__).resolve().parents[2]
    requirements = (root / "requirements.txt").read_text()
    assert "-r backend/requirements.txt" in requirements
    assert "-r machine_learning/requirements.txt" in requirements


def test_launcher_uses_native_setup_environment_without_activation(monkeypatch):
    run_app.LOCAL_ENV.mkdir()
    interpreter = run_app.LOCAL_ENV / "synthetic-python"
    monkeypatch.setattr(run_app, "verify_native_environment", lambda _path: interpreter)
    calls = []
    monkeypatch.setattr(run_app.subprocess, "run", lambda command, **options: calls.append((command, options)) or SimpleNamespace(returncode=0))
    assert run_app.main(["--port", "18080"]) == 0
    assert calls[0][0][0] == str(interpreter)
    assert calls[0][0][-2:] == ["--port", "18080"]


def test_foreign_environment_fails_without_falling_back(monkeypatch, capsys):
    run_app.LOCAL_ENV.mkdir()
    def foreign(_path):
        raise ValueError("preserve incompatible native environment")
    monkeypatch.setattr(run_app, "verify_native_environment", foreign)
    monkeypatch.setitem(sys.modules, "uvicorn", SimpleNamespace(run=lambda *_a, **_k: pytest.fail("No fallback")))
    assert run_app.main([]) == 1
    assert "preserve incompatible" in capsys.readouterr().err


def test_missing_uvicorn_has_setup_instructions(monkeypatch, capsys):
    monkeypatch.setattr(run_app.platform, "python_version", lambda: "3.13.3")
    monkeypatch.setitem(sys.modules, "uvicorn", None)
    assert run_app.main([]) == 1
    assert "setup_local.py" in capsys.readouterr().err
