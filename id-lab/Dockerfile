FROM python:3.12-slim-bookworm AS common
WORKDIR /lab
ENV PYTHONDONTWRITEBYTECODE=1 OMP_THREAD_LIMIT=1 OPENBLAS_NUM_THREADS=1 OPENCV_LOG_LEVEL=OFF
RUN apt-get update && apt-get install -y --no-install-recommends tesseract-ocr tesseract-ocr-eng fonts-dejavu-core libglib2.0-0 libgomp1 && rm -rf /var/lib/apt/lists/*
COPY requirements.txt .
RUN pip install --disable-pip-version-check --no-cache-dir --only-binary=:all: -r requirements.txt
COPY academy_age/__init__.py academy_age/models.py ./academy_age/
RUN python -m academy_age.models
COPY academy_age/*.py ./academy_age/
COPY ui/index.html ui/style.css ui/app.js ./ui/
USER 65532:65532
FROM common AS checks
COPY tests/*.py ./tests/
RUN --network=none python -m unittest discover -s tests -v
FROM common
ENV LAB_CONTAINER=1
EXPOSE 8765
CMD ["python", "-B", "-m", "academy_age.server"]
