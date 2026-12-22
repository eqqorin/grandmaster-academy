"""Synthetic snapshots, in-memory HTTP and mock outcomes only."""
from datetime import date
from io import BytesIO
from unittest import TestCase
from unittest.mock import patch

from PIL import Image
from academy_age import server

ORIGIN = "http://127.0.0.1:8765"


def sample(n):
    f = BytesIO()
    Image.new("RGB", (640, 480), (n*30, 20, 80)).save(f, format="JPEG")
    f.seek(0)
    return (f, "sample.jpg", "image/jpeg")


def body(card=False):
    data = {name: sample(i) for i, name in enumerate(server.FACE_KEYS)}
    if card:
        data.update(cardFront=sample(4), cardBack=sample(5))
    else:
        data.update(passport=sample(4))
    return data


class Check(TestCase):
    def setUp(self):
        with patch.object(server.models, "ready", return_value=True):
            self.app = server.create_app()
        self.client = self.app.test_client()
        r = self.client.get("/", base_url=ORIGIN)
        self.assertEqual(r.status_code, 200)
        self.assertIn("HttpOnly", r.headers["Set-Cookie"])
        self.assertIn("no-store", r.headers["Cache-Control"])
        self.assertIn("frame-ancestors 'none'", r.headers["Content-Security-Policy"])

    def start(self, consent=True, origin=ORIGIN):
        return self.client.post("/api/start", base_url=ORIGIN, headers={"Origin": origin},
                                json={"consent": consent})

    def check(self, token, data, client=None):
        return (client or self.client).post("/api/check", base_url=ORIGIN, data=data,
                             headers={"Origin": ORIGIN, "X-Challenge": token})

    def test_both_paths_and_only_minimum_response(self):
        for card in (True, False):
            start = self.start().json
            self.assertEqual(start["expires_in"], 180)
            self.assertEqual(set(start["prompts"]), {"center", "left", "right"})
            with patch.object(server, ("analyze_card" if card else "analyze_passport"),
                              return_value="adult") as doc, \
                 patch.object(server, "analyze_faces", return_value="consistent") as faces:
                r = self.check(start["token"], body(card))
                self.assertEqual(r.json, {"result": "consistent"})
                self.assertEqual(r.status_code, 200)
                self.assertEqual(faces.call_args.args[2], start["prompts"])
                self.assertTrue(all(not im.any() for im in faces.call_args.args[1]))
                self.assertFalse(doc.call_args.args[0].any())
                self.assertEqual(self.check(start["token"], body(card)).status_code, 403)

    def test_fail_closed(self):
        for state in ("ineligible", "inconclusive", "approved", None):
            with patch.object(server, "analyze_passport", return_value=state), \
                 patch.object(server, "analyze_faces") as faces:
                r = self.check(self.start().json["token"], body())
                faces.assert_not_called()
                self.assertEqual(r.json["result"], "ineligible" if state == "ineligible" else "inconclusive")
        with patch.object(server, "analyze_passport", return_value="adult"), \
             patch.object(server, "analyze_faces", return_value="mismatch"):
            self.assertEqual(self.check(self.start().json["token"], body()).json, {"result": "inconclusive"})
        with patch.object(server, "examine", side_effect=RuntimeError("sensitive fixture text")):
            r = self.check(self.start().json["token"], body())
            self.assertEqual(r.json, {"result": "unavailable"})
            self.assertNotIn(b"sensitive", r.data)

    def test_no_inference_on_duplicate_frames(self):
        images = body()
        images["face2"] = sample(1)
        with patch.object(server, "analyze_passport", return_value="adult"), \
             patch.object(server, "analyze_faces") as faces:
            self.assertEqual(self.check(self.start().json["token"], images).json["result"], "inconclusive")
            faces.assert_not_called()

    def test_missing_consent_cross_origin_and_abuse(self):
        for consent in (False, "true", 1, None):
            self.assertEqual(self.start(consent).status_code, 400)
        self.assertEqual(self.start(origin="https://example.invalid").status_code, 403)
        self.assertEqual(self.client.get("/", base_url="http://example.invalid:8765").status_code, 403)
        self.assertEqual(self.client.get("/?file=test", base_url=ORIGIN).status_code, 403)
        for i in range(8):
            self.assertEqual(self.start().status_code, 200)
        self.assertEqual(self.start().status_code, 429)

    def test_binding_timeout_and_restart(self):
        first = self.start().json["token"]
        second = self.start().json["token"]
        self.assertEqual(self.check(first, body()).status_code, 403)
        other = self.app.test_client()
        other.get("/", base_url=ORIGIN)
        self.assertEqual(self.check(second, body(), other).status_code, 403)
        with patch.object(server, "examine", return_value="ineligible"):
            self.assertEqual(self.check(second, body()).json["result"], "ineligible")
        third = self.start().json["token"]
        with patch.object(server.time, "monotonic", return_value=server.time.monotonic()+181):
            self.assertEqual(self.check(third, body()).status_code, 403)

    def test_strict_decode_and_field_limits(self):
        with patch.object(server, "examine") as fn:
            for changes in [{"passport": (BytesIO(b"invalid"), "test.jpg", "image/jpeg")},
                            {"face0": (BytesIO(b"0" * (server.MAX_FILE+1)), "test.jpg", "image/jpeg")},
                            {"face2": (sample(2)[0], "user.png", "image/png")},
                            {"note": "private"}, {"face1": [sample(1), sample(2)]}]:
                token = self.start().json["token"]
                self.assertEqual(self.check(token, body() | changes).status_code, 400)
                self.assertEqual(self.check(token, body()).status_code, 403)
            fn.assert_not_called()

    def test_no_models_no_start(self):
        with patch.object(server.models, "ready", return_value=False):
            self.client = server.create_app().test_client()
        self.client.get("/", base_url=ORIGIN)
        self.assertEqual(self.start().status_code, 503)
