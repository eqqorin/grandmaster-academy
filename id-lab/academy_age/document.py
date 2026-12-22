"""Local TD3 consistency screen. Printed data cannot establish authenticity."""

from datetime import date
from io import BytesIO
import re
import subprocess

import numpy as np
from PIL import Image, ImageOps


def _ocr(image: Image.Image, *, mrz: bool = False) -> str:
    """Run local English OCR with pipes only. The caller supplies the crop."""
    if not isinstance(image, Image.Image) or not 0 < image.width * image.height <= 12_000_000:
        return ""
    command = ["tesseract", "stdin", "stdout", "-l", "eng", "--psm", "6", "--dpi", "300"]
    if mrz:
        command += [
            "-c", "tessedit_char_whitelist=ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789<",
            "-c", "load_system_dawg=0", "-c", "load_freq_dawg=0",
        ]
    try:
        with BytesIO() as data:
            image.save(data, format="PNG", compress_level=1)
            result = subprocess.run(
                command, input=data.getvalue(), stdout=subprocess.PIPE,
                stderr=subprocess.DEVNULL, timeout=3, check=True, shell=False,
                env={"OMP_THREAD_LIMIT": "1"},
            )
        if result.returncode or len(result.stdout) > 16_384:
            return ""
        return result.stdout.decode("utf-8")
    except (OSError, ValueError, subprocess.SubprocessError):
        # OCR exceptions and diagnostics can contain personal information.
        return ""


# ICAO Doc 9303, Part 4, sections 4.2 and 4.4. Include legacy P<.
# Extended document numbers and unknown dates need a separate review.
_HEADER = re.compile(r"P[<PEDORTSLM](?:[A-Z]{3}|D<<)([A-Z<]{39})")
_NAME = re.compile(r"[A-Z]+(?:<[A-Z]+)*(?:<<[A-Z]+(?:<[A-Z]+)*)?<*")
_DATA = re.compile(
    r"[A-Z0-9<]{9}[0-9](?:[A-Z]{3}|D<<)[0-9]{7}[MF<][0-9]{7}[A-Z0-9<]{14}[0-9<][0-9]"
)


def _digit(field: str) -> str:
    # ICAO Doc 9303 Part 3. The filler contributes zero.
    values = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ"
    total = sum(
        (0 if ch == "<" else values.index(ch)) * (7, 3, 1)[i % 3]
        for i, ch in enumerate(field)
    )
    return str(total % 10)


def _assess_td3(text: str, today: date) -> str:
    # Remove only OCR spacing. Never repair, truncate or pad a damaged field.
    lines = [line.replace(" ", "") for line in text.splitlines() if line.strip()]
    if len(lines) != 2:
        return "inconclusive"
    header, row = lines
    match = _HEADER.fullmatch(header)
    if not match or not _NAME.fullmatch(match[1]) or not _DATA.fullmatch(row):
        return "inconclusive"
    if not re.fullmatch(r"[A-Z0-9]+<*", row[:9]):
        return "inconclusive"
    optional = row[28:42]
    if not (
        _digit(row[:9]) == row[9]
        and _digit(row[13:19]) == row[19]
        and _digit(row[21:27]) == row[27]
        and (_digit(optional) == row[42] or (optional == "<" * 14 and row[42] == "<"))
        and _digit(row[:10] + row[13:20] + row[21:43]) == row[43]
    ):
        return "inconclusive"

    # Use the youngest century. Never age a child by another century to
    # satisfy the threshold, even on a future date in this calendar year.
    birth_year = today.year - (today.year - int(row[13:15])) % 100
    expiry_year = today.year + (int(row[21:23]) - today.year + 50) % 100 - 50
    try:
        born = date(birth_year, int(row[15:17]), int(row[17:19]))
        expires = date(expiry_year, int(row[23:25]), int(row[25:27]))
    except ValueError:
        return "inconclusive"
    if born > today or expires < born:
        return "inconclusive"
    if expires < today:
        return "ineligible"
    # The prototype only accepts documents within ten years of expiry.
    if (expires.year - today.year, expires.month, expires.day) > (10, today.month, today.day):
        return "inconclusive"
    age = today.year - born.year - ((today.month, today.day) < (born.month, born.day))
    return "adult" if age >= 18 else "ineligible"


def analyze_passport(bgr: np.ndarray, today: date) -> str:
    """Screen an upright passport page. Never use this result as proof of ID."""
    if (type(today) is not date or not isinstance(bgr, np.ndarray)
            or bgr.dtype != np.uint8 or bgr.ndim != 3 or bgr.shape[2] != 3):
        return "inconclusive"
    height, width = bgr.shape[:2]
    if not (480 <= width <= 6000 and 240 <= height <= width and width * height <= 12_000_000):
        return "inconclusive"
    # Only the lower band of a tightly framed, landscape TD3 page reaches OCR.
    band = bgr[height * 73 // 100:, :, ::-1]
    image = Image.fromarray(np.ascontiguousarray(band)).convert("L")
    image = image.resize((1800, max(1, round(1800 * image.height / width))), Image.Resampling.LANCZOS)
    image = ImageOps.expand(ImageOps.autocontrast(image), border=16, fill=255)
    return _assess_td3(_ocr(image, mrz=True), today)
