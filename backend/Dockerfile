# Telemetry worker: updates live MJT bus positions, next_stop and ETA every 15 seconds.
# Standard library only, so there is nothing to pip install.
FROM python:3.15-alpine

ENV PYTHONUNBUFFERED=1 \
    PYTHONDONTWRITEBYTECODE=1

WORKDIR /app
COPY pb_config.py transit_logic.py telemetry_worker.py ./

# Credentials and TRANSIT_URL come from the compose environment (values from .env), not from a file in the image.
RUN adduser -D -H worker
USER worker

CMD ["python", "telemetry_worker.py"]
