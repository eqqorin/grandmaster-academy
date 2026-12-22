"""Loopback-only, single process demonstration. No identity or access grants."""
import io
import logging
import os
import secrets
import threading
import time
from collections import deque
from datetime import datetime, timezone
from pathlib import Path

import numpy as np
from flask import Flask, Request, Response, request, send_from_directory
from PIL import Image, UnidentifiedImageError
from werkzeug.exceptions import HTTPException
from . import models
from .cards import analyze_card
from .document import analyze_passport
from .face import analyze_faces

UI = Path(__file__).resolve().parents[1] / "ui"
MAX_FILE = 2_000_000
MAX_BODY = MAX_FILE * 5 + 32_768
TTL = 180
PORT = 8765
HOSTS = {f"127.0.0.1:{PORT}", f"localhost:{PORT}"}
FACE_KEYS = ("face0", "face1", "face2")
PASS = {"passport", *FACE_KEYS}
CARD = {"cardFront", "cardBack", *FACE_KEYS}


class MemoryRequest(Request):
    def _get_file_stream(self, *args, **kwargs):
        # Override the framework default which spools larger parts to disk.
        return io.BytesIO()


class Challenges:
    def __init__(self):
        self.live = {}
        self.starts = deque()
        self.lock = threading.Lock()

    def start(self, owner):
        with self.lock:
            now = time.monotonic()
            while self.starts and now - self.starts[0] >= 60:
                self.starts.popleft()
            if len(self.starts) >= 8:
                return None
            self.starts.append(now)
            self.live = {key: row for key, row in self.live.items()
                         if row[0] != owner and row[1] > now}
            challenge = secrets.token_urlsafe(32)
            turns = ["left", "right"]
            if secrets.randbits(1):
                turns.reverse()
            prompts = ["center", *turns]
            self.live[challenge] = (owner, now + TTL, prompts)
            return {"token": challenge, "prompts": prompts, "expires_in": TTL}

    def consume(self, owner, key):
        with self.lock:
            row = self.live.get(key)
            if not row or not secrets.compare_digest(row[0], owner):
                return None
            self.live.pop(key)
            return row if row[1] > time.monotonic() else None


def decode(file):
    if file.mimetype != "image/jpeg":
        raise ValueError
    raw = file.stream.read(MAX_FILE + 1)
    if len(raw) > MAX_FILE or not raw.startswith(b"\xff\xd8") or not raw.endswith(b"\xff\xd9"):
        raise ValueError
    with Image.open(io.BytesIO(raw), formats=["JPEG"]) as image:
        w, h = image.size
        if min(w, h) < 240 or max(w, h) > 1920 or w * h > 1920 * 1440 or image.mode != "RGB":
            raise ValueError
        # Decode just the pixel data. No EXIF or filenames enter OCR or inference.
        return np.ascontiguousarray(np.asarray(image)[:, :, ::-1])


def examine(images, prompts, today):
    if "passport" in images:
        front = images["passport"]
        state = analyze_passport(front, today)
    else:
        front = images["cardFront"]
        state = analyze_card(front, images["cardBack"], today)
    if state != "adult":
        return "ineligible" if state == "ineligible" else "inconclusive"
    frames = [images[k] for k in FACE_KEYS]
    if any(img.shape != frames[0].shape for img in frames):
        return "inconclusive"
    if any(np.array_equal(img, prev) for i, img in enumerate(frames) for prev in frames[:i]):
        return "inconclusive"
    result = analyze_faces(front, frames, prompts, models.HERE)
    # This is the strongest result defined in this entire standalone build.
    # It cannot be exchanged for a grant, token, or callback on any account.
    return "consistent" if result == "consistent" else "inconclusive"


def create_app():
    app = Flask(__name__, static_folder=None)
    app.request_class = MemoryRequest
    app.config.update(MAX_CONTENT_LENGTH=MAX_BODY, MAX_FORM_MEMORY_SIZE=256_000, MAX_FORM_PARTS=5)
    app.logger.disabled = True
    challenges = Challenges()
    busy = threading.BoundedSemaphore(1)
    available = models.ready()

    @app.before_request
    def local_only():
        if request.host not in HOSTS or request.query_string:
            return {"result": "unavailable"}, 403
        if request.method != "GET":
            if request.method != "POST" or request.headers.get("Origin") != "http://" + request.host:
                return {"result": "unavailable"}, 403
            if request.headers.get("Sec-Fetch-Site", "same-origin") != "same-origin":
                return {"result": "unavailable"}, 403
            if not request.content_length or request.content_length > MAX_BODY:
                return {"result": "unavailable"}, 413
        if request.headers.get("Content-Encoding"):
            return {"result": "unavailable"}, 415

    @app.after_request
    def protect(r):
        r.headers.update({
            "Cache-Control": "no-store",
            "Referrer-Policy": "no-referrer",
            "Content-Security-Policy": "default-src 'none'; style-src 'self'; script-src 'self'; "
                "media-src 'self' blob:; img-src 'self' blob: data:; connect-src 'self'; "
                "frame-ancestors 'none'; base-uri 'none'; form-action 'none'",
            "Permissions-Policy": "camera=(self), microphone=(), geolocation=()",
            "X-Content-Type-Options": "nosniff",
            "Cross-Origin-Resource-Policy": "same-origin",
            "Cross-Origin-Opener-Policy": "same-origin",
        })
        return r

    @app.errorhandler(Exception)
    def fail(exc):
        return {"result": "unavailable"}, exc.code if isinstance(exc, HTTPException) else 503

    @app.get("/")
    @app.get("/app.js")
    @app.get("/style.css")
    def page():
        path = request.path[1:] or "index.html"
        r = send_from_directory(UI, path, conditional=False, etag=False)
        if path == "index.html":
            r.set_cookie("academy_lab", secrets.token_urlsafe(24), httponly=True,
                         samesite="Strict", path="/api/", max_age=900)
        return r

    @app.post("/api/start")
    def start():
        owner = request.cookies.get("academy_lab", "")
        if not available:
            return {"result": "unavailable"}, 503
        if not owner or request.mimetype != "application/json" or request.content_length > 128:
            return {"result": "unavailable"}, 400
        body = request.get_json(silent=True)
        if not isinstance(body, dict) or set(body) != {"consent"} or body["consent"] is not True:
            return {"result": "unavailable"}, 400
        result = challenges.start(owner)
        if not result:
            return {"result": "unavailable"}, 429
        return result

    @app.post("/api/check")
    def check():
        row = challenges.consume(request.cookies.get("academy_lab", ""),
                                 request.headers.get("X-Challenge", ""))
        if not row or not available:
            return {"result": "unavailable"}, 403
        if request.mimetype != "multipart/form-data":
            return {"result": "unavailable"}, 415
        if not busy.acquire(blocking=False):
            return {"result": "unavailable"}, 429
        images = {}
        try:
            parts = request.files
            if request.form or set(parts) not in (PASS, CARD) or any(len(parts.getlist(k)) != 1 for k in parts):
                return {"result": "inconclusive"}, 400
            for name, file in parts.items():
                images[name] = decode(file)
                file.close()
            if row[1] <= time.monotonic():
                return {"result": "unavailable"}, 403
            result = examine(images, row[2], datetime.now(timezone.utc).date())
            if result not in ("consistent", "ineligible", "inconclusive") or row[1] <= time.monotonic():
                return {"result": "unavailable"}, 503
            return {"result": result}
        except (UnidentifiedImageError, Image.DecompressionBombError, ValueError, OSError):
            return {"result": "inconclusive"}, 400
        finally:
            for image in images.values():
                image.fill(0)
            images.clear()
            busy.release()

    return app


if __name__ == "__main__":
    from waitress import serve
    import shutil
    if not models.ready() or not shutil.which("tesseract"):
        raise SystemExit("Provision local models and Tesseract before starting the lab.")
    logging.disable(logging.CRITICAL)
    # Bind externally inside the dedicated Docker namespace only. Publish to
    # 127.0.0.1 on the host. Never trust forwarded headers or run debug mode.
    host = "0.0.0.0" if os.getenv("LAB_CONTAINER") == "1" else "127.0.0.1"
    print("Synthetic tests only. Open http://127.0.0.1:8765/", flush=True)
    serve(create_app(), host=host, port=PORT, max_request_body_size=MAX_BODY,
          inbuf_overflow=MAX_BODY+65536, max_request_header_size=8192,
          threads=2, connection_limit=8, channel_timeout=30, expose_tracebacks=False)
