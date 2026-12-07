"""Provision or start the dedicated review MySQL instance on Windows."""

import json
import os
import re
import secrets
import subprocess
import time
from pathlib import Path

from local_execution.review_schema import initialize_schema

ROOT = Path(__file__).resolve().parents[1]
PRIVATE = ROOT / "secrets" / "reviews"
DATA = PRIVATE / "mysql"
CONFIG = PRIVATE / "credentials.json"
MYSQL = Path(os.environ.get("REVIVE_MYSQL_BIN", r"C:\Program Files\MySQL\MySQL Server 8.0\bin"))
SERVER = MYSQL / "mysqld.exe"
CLIENT = MYSQL / "mysql.exe"
COMMON = [str(SERVER), "--no-defaults", f"--basedir={MYSQL.parent}", f"--datadir={DATA}"]
OPTIONS = ["--port=3307", "--bind-address=127.0.0.1", "--mysqlx=OFF",
           "--local-infile=OFF", "--skip-log-bin", "--innodb-buffer-pool-size=32M",
           "--performance-schema=OFF", "--max-connections=16"]


def mysql_command(password, sql="SELECT 1"):
    env = os.environ | {"MYSQL_PWD": password}
    return subprocess.run(
        [str(CLIENT), "--no-defaults", "--protocol=TCP", "--host=127.0.0.1", "--port=3307",
         "--user=root", "--connect-expired-password", "--connect-timeout=1", "--batch"],
        input=sql, text=True, capture_output=True, env=env, check=False,
    )


def protect_directory():
    PRIVATE.mkdir(parents=True, exist_ok=True)
    identity = subprocess.check_output(["whoami.exe"], text=True).strip()
    subprocess.run(["icacls.exe", str(PRIVATE), "/inheritance:r", "/grant:r",
                    f"{identity}:(OI)(CI)F"], capture_output=True, check=True)


def start_server(password):
    if mysql_command(password).returncode == 0:
        return
    for _attempt in range(3):
        with (PRIVATE / "mysql-server.log").open("ab") as log:
            process = subprocess.Popen(
                COMMON + OPTIONS + ["--console"], stdin=subprocess.DEVNULL,
                stdout=log, stderr=log, creationflags=subprocess.CREATE_NO_WINDOW,
            )
        for _ in range(20):
            result = mysql_command(password)
            if result.returncode == 0 or "ERROR 1820" in result.stderr:
                return
            if process.poll() is not None:
                break
            time.sleep(1)
        if process.poll() is None:
            break
        time.sleep(2)
    raise RuntimeError("Dedicated MySQL could not start. Check the private server log.")


def main():
    if not SERVER.is_file() or not CLIENT.is_file():
        raise RuntimeError("Set REVIVE_MYSQL_BIN to the installed MySQL 8.0 bin directory.")
    protect_directory()
    if CONFIG.is_file():
        config = json.loads(CONFIG.read_text(encoding="utf-8"))
        start_server(config["admin_password"])
    else:
        if DATA.exists():
            raise RuntimeError("Existing review data needs its original private credentials.")
        config = {name: secrets.token_urlsafe(36)
                  for name in ("admin_password", "db_password", "access_token")}
        # Capture the temporary administrator password in memory. Never print installer output.
        result = subprocess.run(COMMON + ["--initialize", "--console"],
                                capture_output=True, text=True, check=False)
        match = re.search(r"temporary password is generated for root@localhost: (\S+)", result.stderr)
        if result.returncode or match is None:
            raise RuntimeError("MySQL did not initialize the dedicated review data directory.")
        temporary = match.group(1)
        start_server(temporary)
        sql = f"ALTER USER 'root'@'localhost' IDENTIFIED BY '{config['admin_password']}';"
        if mysql_command(temporary, sql).returncode:
            raise RuntimeError("Could not replace the temporary MySQL administrator password.")
        CONFIG.write_text(json.dumps(config), encoding="utf-8")
    try:
        initialize_schema(config["admin_password"], config["db_password"])
    except Exception:
        raise RuntimeError("Failed to initialize or verify the review schema.") from None
    print("Review database ready on 127.0.0.1:3307.")


if __name__ == "__main__":
    main()
