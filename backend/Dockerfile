FROM python:3.11-slim

LABEL org.opencontainers.image.title="INVARIA Backend" \
      org.opencontainers.image.description="INVARIA — AI Voice Agent Safety & Invariant Verification Platform"

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    INVARIA_ENVIRONMENT=production \
    INVARIA_SQLITE_DB_PATH=/data/invaria.db

WORKDIR /app

COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

COPY pytest.ini .
COPY app ./app

RUN mkdir -p /data \
    && addgroup --system invaria \
    && adduser --system --ingroup invaria invaria \
    && chown -R invaria:invaria /app /data

USER invaria

VOLUME ["/data"]

EXPOSE 8000

HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
    CMD python -c "import urllib.request; urllib.request.urlopen('http://127.0.0.1:8000/health', timeout=3)" || exit 1

CMD ["uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "8000"]
