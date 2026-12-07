"""Local-only Review Records. This module never loads an inference model."""

from contextlib import asynccontextmanager, contextmanager
from datetime import UTC, datetime
from hmac import compare_digest
from pathlib import Path
from typing import Annotated, Literal
from uuid import UUID, uuid4

from fastapi import Depends, FastAPI, HTTPException, Query, Request, Response
from fastapi.responses import FileResponse
from pydantic import (
    BaseModel,
    ConfigDict,
    StringConstraints,
    ValidationError,
    model_validator,
)
from sqlalchemy import (
    URL,
    CheckConstraint,
    Column,
    DateTime,
    MetaData,
    String,
    Table,
    create_engine,
    delete,
    insert,
    select,
    update,
)
from sqlalchemy.exc import SQLAlchemyError
from starlette.middleware.trustedhost import TrustedHostMiddleware

FRONTEND = Path(__file__).resolve().parents[2] / "frontend"

PREFIX = "/api/v1/review-records"
ORIGIN = "http://127.0.0.1:8001"
LABEL = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=64)]
NOTES = Annotated[str, StringConstraints(strip_whitespace=True, max_length=1000)]
Workflow = Literal["OPEN", "IN_REVIEW", "CLOSED"]
TRANSITIONS = {
    "OPEN": {"OPEN", "IN_REVIEW"},
    "IN_REVIEW": {"OPEN", "IN_REVIEW", "CLOSED"},
    "CLOSED": {"CLOSED", "IN_REVIEW"},
}

metadata = MetaData()
records = Table(
    "review_records", metadata,
    Column("id", String(36), primary_key=True),
    Column("applicant_label", String(64), nullable=False),
    Column("review_notes", String(1000), nullable=False),
    Column("workflow_status", String(20), nullable=False, index=True),
    Column("created_at", DateTime, nullable=False),
    Column("updated_at", DateTime, nullable=False),
    CheckConstraint("workflow_status IN ('OPEN', 'IN_REVIEW', 'CLOSED')", name="valid_workflow"),
    mysql_engine="InnoDB", mysql_charset="utf8mb4",
)


class NewRecord(BaseModel):
    model_config = ConfigDict(extra="forbid", strict=True)
    applicant_label: LABEL
    review_notes: NOTES = ""


class EditRecord(BaseModel):
    model_config = ConfigDict(extra="forbid", strict=True)
    applicant_label: LABEL | None = None
    review_notes: NOTES | None = None
    workflow_status: Workflow | None = None

    @model_validator(mode="after")
    def require_patch_fields(self):
        if not self.model_fields_set or any(getattr(self, key) is None for key in self.model_fields_set):
            raise ValueError("Provide at least one field and omit nulls.")
        return self


class ReviewRecord(NewRecord):
    workflow_status: Workflow
    id: str
    created_at: datetime
    updated_at: datetime


async def read_body(request: Request, schema: type[BaseModel]):
    if request.headers.get("content-type", "").split(";", 1)[0].strip() != "application/json":
        raise HTTPException(415, "Use application/json.")
    body = bytearray()
    async for chunk in request.stream():
        if len(body) + len(chunk) > 8192:
            raise HTTPException(413, "Review record is too large.")
        body.extend(chunk)
    try:
        return schema.model_validate_json(bytes(body))
    except ValidationError:
        raise HTTPException(422, "Check the fictional label, notes and workflow fields.") from None


def mysql_engine(password: str, port: int = 3307, *, user: str = "revive_reviews_app",
                 database: str = "revive_reviews"):
    return create_engine(
        URL.create("mysql+mysqlconnector", username=user, password=password,
                   host="127.0.0.1", port=port, database=database),
        pool_pre_ping=True, pool_size=3, max_overflow=0, pool_timeout=3,
        connect_args={"connection_timeout": 3, "read_timeout": 5, "write_timeout": 5},
        hide_parameters=True,
    )


def create_review_app(*, engine, access_token: str):
    if len(access_token) < 32 or not access_token.isascii():
        raise ValueError("Set a generated ASCII review access token of at least 32 characters.")

    @asynccontextmanager
    async def lifespan(_app):
        try:
            yield
        finally:
            if engine is not None:
                engine.dispose()

    app = FastAPI(docs_url=None, redoc_url=None, openapi_url=None, lifespan=lifespan)
    app.add_middleware(TrustedHostMiddleware, allowed_hosts=["127.0.0.1"])

    @app.middleware("http")
    async def security_headers(request: Request, call_next):
        response = await call_next(request)
        response.headers.update({
            "Cache-Control": "no-store",
            "Content-Security-Policy": (
                "default-src 'none'; script-src 'self'; style-src 'self'; font-src 'self'; "
                "connect-src 'self'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'"
            ),
            "X-Content-Type-Options": "nosniff",
            "Referrer-Policy": "no-referrer",
        })
        return response

    def authorize(request: Request):
        if (request.client is None or request.client.host != "127.0.0.1"
                or request.headers.get("origin") not in (None, ORIGIN)
                or any(name in request.headers for name in (
                    "forwarded", "x-forwarded-for", "x-forwarded-host", "x-forwarded-proto",
                ))):
            raise HTTPException(403, "Review Records is available only on this computer.")
        actual = request.headers.get("authorization", "")
        if not compare_digest(actual.encode(), f"Bearer {access_token}".encode()):
            raise HTTPException(401, "Enter the local Review Records access token.",
                                headers={"WWW-Authenticate": "Bearer"})

    @contextmanager
    def transaction():
        if engine is None:
            raise HTTPException(503, "Review Records database is unavailable.")
        try:
            with engine.begin() as connection:
                yield connection
        except SQLAlchemyError:
            raise HTTPException(503, "Review Records database is unavailable.") from None

    def find(connection, record_id: str, *, lock=False):
        query = select(records).where(records.c.id == record_id)
        row = connection.execute(query.with_for_update() if lock else query).mappings().first()
        if row is None:
            raise HTTPException(404, "Review record was not found.")
        return dict(row)

    def now():
        return datetime.now(UTC).replace(tzinfo=None, microsecond=0)

    def create_record(data: NewRecord):
        stamp = now()
        row = dict(data.model_dump(), id=str(uuid4()), workflow_status="OPEN",
                   created_at=stamp, updated_at=stamp)
        with transaction() as connection:
            connection.execute(insert(records).values(**row))
        return row

    def patch_record(record_id: str, data: EditRecord):
        with transaction() as connection:
            row = find(connection, record_id, lock=True)
            changes = dict(data.model_dump(exclude_unset=True), updated_at=now())
            if changes.get("workflow_status", row["workflow_status"]) not in TRANSITIONS[row["workflow_status"]]:
                raise HTTPException(409, "Move the record through IN_REVIEW before closing it.")
            connection.execute(update(records).where(records.c.id == record_id).values(**changes))
        return row | changes

    async def new_data(request: Request):
        return await read_body(request, NewRecord)

    async def edit_data(request: Request):
        return await read_body(request, EditRecord)

    @app.post(PREFIX, status_code=201, response_model=ReviewRecord, dependencies=[Depends(authorize)])
    def create(data: Annotated[NewRecord, Depends(new_data)]):
        return create_record(data)

    @app.get(PREFIX, response_model=list[ReviewRecord], dependencies=[Depends(authorize)])
    def list_records(limit: Annotated[int, Query(ge=1, le=50)] = 25,
                     offset: Annotated[int, Query(ge=0, le=10000)] = 0):
        with transaction() as connection:
            query = select(records).order_by(records.c.created_at.desc(), records.c.id).limit(limit)
            return [dict(row) for row in connection.execute(query.offset(offset)).mappings()]

    @app.get(PREFIX + "/{record_id}", response_model=ReviewRecord, dependencies=[Depends(authorize)])
    def read(record_id: UUID):
        with transaction() as connection:
            return find(connection, str(record_id))

    @app.patch(PREFIX + "/{record_id}", response_model=ReviewRecord, dependencies=[Depends(authorize)])
    def edit(record_id: UUID, data: Annotated[EditRecord, Depends(edit_data)]):
        return patch_record(str(record_id), data)

    @app.delete(PREFIX + "/{record_id}", status_code=204, dependencies=[Depends(authorize)])
    def remove(record_id: UUID):
        with transaction() as connection:
            if connection.execute(delete(records).where(records.c.id == str(record_id))).rowcount != 1:
                raise HTTPException(404, "Review record was not found.")
        return Response(status_code=204)

    @app.get("/review-records.html")
    def page():
        return serve("review-records.html", "text/html")

    @app.get("/assets/{name:path}")
    def assets(name: str):
        if name not in {"css/tokens.css", "css/styles.css", "css/review-records.css",
                        "js/review-records.js", "fonts/InstrumentSans.ttf",
                        "fonts/InstrumentSerif.ttf", "fonts/InstrumentSerif-Italic.ttf"}:
            raise HTTPException(404, "Not Found")
        media_type = {".css": "text/css", ".js": "text/javascript", ".ttf": "font/ttf"}
        return serve("assets/" + name, media_type[Path(name).suffix])

    def serve(relative: str, media_type: str):
        path = FRONTEND / relative
        if not path.is_file() or path.resolve() != path:
            raise HTTPException(404, "Not Found")
        return FileResponse(path, media_type=media_type)

    return app
