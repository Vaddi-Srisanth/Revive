# Runtime patch version must match the frozen manifest; do not float this tag.
FROM python:3.13.3-slim-bookworm

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PIP_NO_CACHE_DIR=1 \
    OMP_NUM_THREADS=1 \
    OPENBLAS_NUM_THREADS=1 \
    MKL_NUM_THREADS=1 \
    REVIVE_DEV_DOCS=0 \
    REVIVE_PRIVATE_DIR=/run/secrets \
    REVIVE_SECRET_ENCODING=binary \
    PORT=10000

WORKDIR /app
RUN apt-get update \
    && apt-get install --no-install-recommends -y libgomp1 \
    && rm -rf /var/lib/apt/lists/* \
    && groupadd --gid 1000 revive \
    && useradd --uid 1000 --gid revive --no-create-home --shell /usr/sbin/nologin revive

COPY backend/requirements.txt ./backend/requirements.txt
COPY ml/requirements.txt ./ml/requirements.txt
RUN python -m pip install --no-cache-dir -r backend/requirements.txt -r ml/requirements.txt \
    && python -m pip check

# Explicit source copies: no private serving bundle, data or evaluation records.
COPY pyproject.toml ./pyproject.toml
COPY backend/__init__.py ./backend/__init__.py
COPY backend/app/ ./backend/app/
COPY ml/train_model.py ml/audit_raw.py ml/authorization.py ./ml/
COPY frontend/ ./frontend/
COPY samples/applicant_a.json ./samples/applicant_a.json
COPY scripts/start_production.py scripts/provision_model.py ./scripts/

USER 1000:1000
EXPOSE 10000
CMD ["python", "scripts/start_production.py"]
