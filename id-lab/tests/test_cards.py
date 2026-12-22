"""All examples contain fictitious fields. No document or personal imagery."""
import unittest
from datetime import date
from unittest.mock import patch
import numpy as np
from academy_age import cards

TODAY = date(2026, 12, 22)
PRINTED = "ID LABTEST\nDOB 12/22/2008\nEXP 06/01/2029\nISS 06/01/2025"


def payload(birth="12222008", expiry="06012029", extra=""):
    sub = ("IDDAQ" + "LABTEST\nDCSDEMO\nDACTEST\nDCGUSA\nDAJWA\n"
           f"DBB{birth}\nDBA{expiry}\nDBD06012025{extra}\r")
    return ("@\n\x1e\rANSI 000000100001ID0031" + f"{len(sub):04}" + sub).encode("ascii")


class Cards(unittest.TestCase):
    def test_age_expiry_and_dates(self):
        self.assertEqual(cards._compare(payload(), PRINTED, TODAY), "adult")
        self.assertEqual(cards._compare(payload(), PRINTED, date(2026, 12, 21)), "ineligible")
        self.assertEqual(cards._compare(payload(), PRINTED, date(2030, 1, 1)), "ineligible")
        for text in ["", PRINTED.replace("2008", "2007"), PRINTED.replace("LABTEST", "WRONG"),
                     PRINTED.replace("2029", "2028"), PRINTED + "\nDOB 01/02/2007"]:
            self.assertEqual(cards._compare(payload(), text, TODAY), "inconclusive")

    def test_invalid_and_conflicting_barcodes(self):
        for value in [b"", payload(birth="13342008"), payload()[:-1], payload(extra="\nDBB12222008"),
                      payload().replace(b"USA", b"CAN"), payload().replace(b"0031", b"9999")]:
            self.assertEqual(cards._compare(value, PRINTED, TODAY), "inconclusive")

    def test_real_pdf417_reader_on_neutral_code(self):
        import zxingcpp as z
        image = z.write_barcode_to_image(z.create_barcode(b"LAB ONLY", z.BarcodeFormat.PDF417), scale=4)
        back = np.repeat(np.asarray(image)[:, :, None], 3, axis=2)
        codes = z.read_barcodes(back, formats=z.BarcodeFormat.PDF417)
        self.assertEqual(len(codes), 1)
        self.assertEqual(codes[0].bytes, b"LAB ONLY")
        with patch.object(cards, "_ocr", return_value=PRINTED):
            self.assertEqual(cards.analyze_card(back, back, TODAY), "inconclusive")

    def test_real_ocr_on_synthetic_labels(self):
        from PIL import Image, ImageDraw, ImageFont
        font = ImageFont.truetype("DejaVuSansMono.ttf", 42)
        image = Image.new("RGB", (960, 460), "white")
        ImageDraw.Draw(image).multiline_text((30, 25), PRINTED, fill="black", font=font, spacing=25)
        self.assertEqual(cards._compare(payload(), cards._ocr(image), TODAY), "adult")
