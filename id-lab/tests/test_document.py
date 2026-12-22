"""Synthetic fields only. The fixtures do not represent a real person."""

from datetime import date
import shutil
import subprocess
import unittest
from unittest.mock import patch

import numpy as np
from PIL import Image, ImageDraw, ImageFont

from academy_age import document


TODAY = date(2026, 12, 22)
HEADER = "PPUTO" + "EXAMPLE<<SAMPLE".ljust(39, "<")
ROW = "X012345679UTO0812227F3012224<<<<<<<<<<<<<<02"


def assess(row=ROW, today=TODAY, header=HEADER):
    return document._assess_td3(header + "\n" + row, today)


class PassportFields(unittest.TestCase):
    def test_boundary_and_youngest_century(self):
        self.assertEqual(assess(today=date(2026, 12, 21)), "ineligible")
        self.assertEqual(assess(), "adult")
        self.assertEqual(assess(today=date(2026, 12, 23)), "adult")
        self.assertEqual(assess("X012345679UTO0901015F3012224<<<<<<<<<<<<<<08"), "ineligible")
        self.assertEqual(assess("X012345679UTO2612225F3012224<<<<<<<<<<<<<<00"), "ineligible")
        self.assertEqual(assess("X012345679UTO2612236F3012224<<<<<<<<<<<<<<00"), "inconclusive")

    def test_leap_day_waits_for_march(self):
        row = "X012345679UTO0802293F2702283<<<<<<<<<<<<<<04"
        self.assertEqual(assess(row, date(2026, 2, 28)), "ineligible")
        self.assertEqual(assess(row, date(2026, 3, 1)), "adult")

    def test_calendar_and_expiry_window(self):
        self.assertEqual(assess("X012345679UTO0001018F2612225<<<<<<<<<<<<<<00"), "adult")
        self.assertEqual(assess("X012345679UTO0001018F2612214<<<<<<<<<<<<<<06"), "ineligible")
        self.assertEqual(assess("X012345679UTO0001018F3612222<<<<<<<<<<<<<<08"), "adult")
        for row in (
            "X012345679UTO0001018F3612233<<<<<<<<<<<<<<02",  # beyond ten years
            "X012345679UTO0001018F9912315<<<<<<<<<<<<<<02",  # before birth
            "X012345679UTO9902299F3012224<<<<<<<<<<<<<<08",  # invalid leap day
            "X012345679UTO0001018F3013324<<<<<<<<<<<<<<06",  # invalid expiry
        ):
            self.assertEqual(assess(row), "inconclusive")

    def test_legacy_and_optional_fields(self):
        self.assertEqual(assess(header="P<" + HEADER[2:]), "adult")
        self.assertEqual(assess("X012345679D<<0001018<3512311<<<<<<<<<<<<<<<4"), "adult")
        self.assertEqual(assess("X012345679UTO0001018F3512311ABC123<<<<<<<<16"), "adult")
        self.assertEqual(assess("XY123<<<<7UTO0001018F3512311QABCDEFGHIJK9934"), "adult")

    def test_every_check_digit_and_required_field(self):
        for i in (0, 9, 13, 19, 21, 27, 28, 42, 43):
            edited = ROW[:i] + ("1" if ROW[i] != "1" else "0") + ROW[i + 1:]
            self.assertEqual(assess(edited), "inconclusive")
        for row in (
            ROW[:-1], ROW + "7", ROW.replace("UTO", "U0O"), ROW.replace("F", "X"),
            ROW.replace("08", "O8"), ROW.replace("08", "٠8"),
            "X012345679UTO0001018F3512311ABC<<<<<<<<<<<<9",  # missing optional check
            "X<<1234566UTO0001018F3512311<<<<<<<<<<<<<<00",
            "<<<<<<<<<0UTO0001018F3512311<<<<<<<<<<<<<<02",
        ):
            self.assertEqual(assess(row), "inconclusive")
        for header in (
            "", HEADER[:-1], HEADER + "<", HEADER + "\n" + HEADER,
            "I<" + HEADER[2:], "V<" + HEADER[2:], "P1" + HEADER[2:],
            HEADER.replace("UTO", "U7O"), HEADER.replace("EXAMPLE", "EX4MPLE"),
            "PPUTO" + "<" * 39,
        ):
            self.assertEqual(assess(header=header), "inconclusive")


class LocalOCR(unittest.TestCase):
    def setUp(self):
        self.page = np.full((600, 900, 3), 255, dtype=np.uint8)

    @patch.object(document.subprocess, "run")
    def test_invalid_image_or_date_never_starts_ocr(self, run):
        for image in (None, b"x", self.page[:, :, 0], self.page[:10],
                      self.page.astype(float), np.broadcast_to(self.page[0, 0], (4000, 5000, 3))):
            self.assertEqual(document.analyze_passport(image, TODAY), "inconclusive")
        self.assertEqual(document.analyze_passport(self.page, None), "inconclusive")
        run.assert_not_called()

    @patch.object(document.subprocess, "run")
    def test_in_memory_pipeline(self, run):
        result = subprocess.CompletedProcess([], 0, (HEADER + "\r\n" + ROW + "\n").encode())
        visible = subprocess.CompletedProcess([], 0, b"Date of Birth\n22 DEC 2008\nDate of Expiry 22 DEC 2030")
        run.side_effect = [result, visible, visible]
        self.assertEqual(document.analyze_passport(self.page, TODAY), "adult")
        cmd, = run.call_args_list[0].args
        opts = run.call_args_list[0].kwargs
        self.assertEqual(cmd[:3], ["tesseract", "stdin", "stdout"])
        self.assertTrue(any(arg.startswith("tessedit_char_whitelist=") for arg in cmd))
        self.assertEqual(opts["stdout"], subprocess.PIPE)
        self.assertEqual(opts["stderr"], subprocess.DEVNULL)
        self.assertFalse(opts["shell"])
        self.assertLessEqual(opts["timeout"], 3)
        self.assertTrue(opts["input"].startswith(b"\x89PNG"))
        document._ocr(Image.new("L", (40, 40)))
        self.assertFalse(any("whitelist" in arg for arg in run.call_args.args[0]))

    def test_visible_dates_are_required_and_bound_to_mrz(self):
        mrz = HEADER + "\n" + ROW
        text = "Date of birth 22 DEC 2008\nDate of expiry 22.12.2030"
        self.assertTrue(document._visible_agrees(text, mrz, TODAY))
        for check in ["", text.replace("2008", "1908"), text.replace("DEC", "JAN"),
                      text.replace("2030", "2031"), text.replace("expiry", "issue"),
                      text + "\nDOB 20 MAR 2008"]:
            self.assertFalse(document._visible_agrees(check, mrz, TODAY))

    @patch.object(document.subprocess, "run")
    def test_failures_are_inconclusive(self, run):
        run.side_effect = [
            FileNotFoundError(), subprocess.TimeoutExpired(["tesseract"], 3),
            subprocess.CalledProcessError(1, ["tesseract"]),
            subprocess.CompletedProcess([], 0, b"\xff"),
            subprocess.CompletedProcess([], 0, b"A" * 16_385),
            subprocess.CompletedProcess([], 0, b""),
        ]
        for _ in range(6):
            self.assertEqual(document.analyze_passport(self.page, TODAY), "inconclusive")

    @unittest.skipUnless(shutil.which("tesseract"), "Local Tesseract unavailable")
    def test_real_ocr_synthetic_child(self):
        # OCR quality varies by installation. Require a real read, but allow
        # rejection of a damaged read. An uncertain child must never pass.
        try:
            font = ImageFont.truetype("DejaVuSansMono.ttf", 59)
        except OSError:
            self.skipTest("DejaVu Sans Mono unavailable")
        page = Image.new("L", (1800, 1230), 255)
        draw = ImageDraw.Draw(page)
        draw.text((100, 935), HEADER, font=font, fill=0)
        draw.text((100, 1050), "AAA3333336USA0812238F3012224AAAAAAAAAAAAAA08", font=font, fill=0)
        read = document._ocr
        def observed(image, **kwargs):
            text = read(image, **kwargs)
            self.assertTrue(len(text.strip()) >= 40)
            return text
        with patch.object(document, "_ocr", observed):
            result = document.analyze_passport(np.asarray(page.convert("RGB")), TODAY)
        self.assertIn(result, ("ineligible", "inconclusive"))
