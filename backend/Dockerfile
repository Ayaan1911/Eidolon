# Development API image. Production continues to use render.yaml.
FROM python:3.11-slim-bookworm

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PYTHON_DOTENV_DISABLED=1

WORKDIR /app
COPY requirements.txt ./
RUN python -m pip install --no-cache-dir -r requirements.txt \
    && useradd --create-home --uid 10001 eidolon

# Deliberately copy only runtime code: no .env, databases, tests or rehearsal URLs.
COPY alembic.ini database.py db_config.py main.py ./
COPY migrations/ ./migrations/
COPY models/ ./models/
COPY routers/ ./routers/
COPY services/ ./services/
COPY templates/ ./templates/

USER eidolon
EXPOSE 8001
CMD ["sh", "-c", "python -m alembic upgrade head && exec python -m uvicorn main:app --host 0.0.0.0 --port 8001 --no-proxy-headers"]
