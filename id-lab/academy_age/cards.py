"""Narrow US card consistency check. No issuer authentication or data export."""
import re
from datetime import date, datetime
from PIL import Image, ImageOps
from .document import _ocr

# AAMVA 2016+ US DL/ID. Reject guessing layouts, conflicting subfiles or dates.
# Restrict recognition to common printed numeric MM/DD/YYYY variants.
_DATES = re.compile(r"(?<![0-9])(\d{1,2})[/.\-](\d{1,2})[/.\-](\d{4})(?![0-9])", re.ASCII)
_DOB = re.compile(r"\b(?:DOB|DATE OF BIRTH|BIRTH(?: DATE)?|BORN)\b")
_EXP = re.compile(r"\b(?:EXP(?:IRY|IRES|IRATION)?|VALID UNTIL)\b")
_ISS = re.compile(r"\b(?:ISS(?:UED|UE)?|DATE OF ISSUE)\b")


def _fields(payload):
    if not isinstance(payload, bytes) or not (40 < len(payload) <= 4000):
        return None
    # Use byte offsets. Only US jurisdictions and ASCII are in this prototype.
    text = payload.decode("ascii")
    head = re.match(r"@\n\x1e\rANSI (\d{6})(\d{2})(\d{2})(\d{2})", text)
    if head is None or not 8 <= int(head[2]) <= 11:
        return None
    n = int(head[4])
    if not 1 <= n <= 10:
        return None
    start = head.end() + n * 10
    entries = []
    occupied = []
    for i in range(n):
        p = head.end() + i * 10
        entry = re.fullmatch(r"(DL|ID|Z[A-Z])([0-9]{4})([0-9]{4})", text[p:p+10])
        if not entry:
            return None
        kind, offset, length = entry.groups()
        a, b = int(offset), int(offset) + int(length)
        if a < start or b > len(text) or b <= a+2 or any(a < end and b > begin for begin, end in occupied):
            return None
        occupied.append((a, b))
        subfile = text[a:b]
        if not subfile.startswith(kind) or not subfile.endswith("\r"):
            return None
        if kind in ("DL", "ID"):
            entries.append(subfile[2:-1])
    if len(entries) != 1 or "\r" in entries[0]:
        return None
    fields = {}
    for field in entries[0].rstrip("\n").split("\n"):
        if not re.fullmatch(r"[A-Z]{3}[ -~]*", field) or field[:3] in fields:
            return None
        if field[:3] in ("DAJ", "DCG", "DBA", "DBB", "DBD", "DCS", "DAC", "DAQ"):
            fields[field[:3]] = field[3:].strip()
    return fields


def _printed(text):
    # Only dates with their labels on the same line count. Refuse conflicts.
    labelled = {"dob": set(), "exp": set(), "iss": set()}
    for line in text.upper().splitlines():
        prev = 0
        for m in _DATES.finditer(line):
            before = line[prev:m.start()]
            prev = m.end()
            labels = [key for key, rx in (("dob", _DOB), ("exp", _EXP), ("iss", _ISS)) if rx.search(before)]
            if len(labels) == 1:
                month, day, year = map(int, m.groups())
                labelled[labels[0]].add(date(year, month, day))
    return labelled


def _compare(payload, printed, today):
    try:
        f = _fields(payload)
        if not f or len(f) != 8 or not all(f.values()) or f["DCG"] != "USA":
            return "inconclusive"
        if not re.fullmatch("[A-Z]{2}", f["DAJ"]):
            return "inconclusive"

        def read(key):
            raw = f[key]
            if not re.fullmatch("[0-9]{8}", raw):
                raise ValueError
            return datetime.strptime(raw, "%m%d%Y").date()

        born, issued, expires = read("DBB"), read("DBD"), read("DBA")
        if not (born < issued <= today and issued < expires) or today.year-born.year > 120:
            return "inconclusive"
        dates = _printed(printed)
        if dates["dob"] != {born} or dates["exp"] != {expires} or (dates["iss"] and dates["iss"] != {issued}):
            return "inconclusive"
        # Cross-check the printed card number as well as the dates. Do not guess
        # OCR confusions and do not return identifiers to the caller.
        serial = f["DAQ"].upper()
        if not re.fullmatch(r"[A-Z0-9]{5,24}", serial) or serial not in re.findall("[A-Z0-9]+", printed.upper()):
            return "inconclusive"
        age = today.year - born.year - ((today.month, today.day) < (born.month, born.day))
        if age < 18 or expires < today:
            return "ineligible"
        return "adult"
    except (UnicodeError, ValueError, KeyError, TypeError):
        return "inconclusive"


def analyze_card(front, back, today):
    import zxingcpp
    codes = zxingcpp.read_barcodes(back, formats=zxingcpp.BarcodeFormat.PDF417)
    if len(codes) != 1 or not codes[0].valid:
        return "inconclusive"
    gray = ImageOps.grayscale(Image.fromarray(front[:, :, ::-1]))
    return _compare(codes[0].bytes, _ocr(ImageOps.autocontrast(gray)), today)
