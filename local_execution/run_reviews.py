"""Start the opt-in review app on a dedicated loopback port."""

import json
import os
from pathlib import Path

import uvicorn

from backend.app.review_records import create_review_app, mysql_engine

CONFIG = Path(__file__).resolve().parents[1] / "secrets" / "reviews" / "credentials.json"


def main():
    config = json.loads(CONFIG.read_text(encoding="utf-8")) if CONFIG.is_file() else {}
    password = os.environ.get("REVIVE_REVIEW_DB_PASSWORD") or config.get("db_password")
    token = os.environ.get("REVIVE_REVIEW_ACCESS_TOKEN") or config.get("access_token", "")
    engine = mysql_engine(password) if password else None
    uvicorn.run(create_review_app(engine=engine, access_token=token),
                host="127.0.0.1", port=8001, proxy_headers=False,
                access_log=False, server_header=False, limit_concurrency=32)


if __name__ == "__main__":
    main()
