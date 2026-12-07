"""Initialize the review schema using a local MySQL administrator connection."""

from sqlalchemy import text

from backend.app.review_records import metadata, mysql_engine

DATABASE = "revive_reviews"
APP_USER = "revive_reviews_app"


def initialize_schema(admin_password: str, app_password: str):
    admin = mysql_engine(admin_password, user="root", database="mysql")
    try:
        with admin.begin() as connection:
            connection.execute(text("CREATE DATABASE IF NOT EXISTS revive_reviews "
                                    "CHARACTER SET utf8mb4"))
        schema = mysql_engine(admin_password, user="root")
        try:
            metadata.create_all(schema)
        finally:
            schema.dispose()
        with admin.begin() as connection:
            # The password is bound as a value. Failed queries never echo credentials.
            connection.execute(text("CREATE USER IF NOT EXISTS "
                                    "'revive_reviews_app'@'localhost' IDENTIFIED BY :password"),
                               {"password": app_password})
            connection.execute(text("GRANT SELECT, INSERT, UPDATE, DELETE "
                                    "ON revive_reviews.review_records TO "
                                    "'revive_reviews_app'@'localhost'"))
        app = mysql_engine(app_password)
        try:
            with app.connect() as connection:
                connection.execute(text("SELECT id FROM review_records LIMIT 1"))
        finally:
            app.dispose()
    finally:
        admin.dispose()
