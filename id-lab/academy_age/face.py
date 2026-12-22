"""Experimental one-to-one comparison of four caller-supplied BGR images.

No storage, network access, age inference or authorization. Pose is a weak
consistency signal. Three snapshots cannot establish liveness or prevent replay.
The caller owns decoding, capture consent, model pinning and image disposal.
"""

from itertools import combinations
from math import isfinite
from pathlib import Path

import numpy as np

try:
    import cv2
except ImportError:
    cv2 = None


# Conservative prototype settings, uncalibrated for document/selfie use.
# Scores between the mismatch and consistency thresholds are indeterminate.
_MIN_COSINE = 0.50
_MISMATCH_COSINE = 0.20
_CENTER = 0.10
_TURN = 0.16
_ORDERS = (("center", "left", "right"), ("center", "right", "left"))


def _valid_frame(image: np.ndarray) -> bool:
    if not isinstance(image, np.ndarray) or image.dtype != np.uint8 or image.ndim != 3:
        return False
    h, w, channels = image.shape
    return channels == 3 and min(h, w) >= 128 and max(h, w) <= 8192 and h * w <= 16_000_000


def _pose(row: np.ndarray, w: int, h: int) -> float | None:
    """Signed nose offset in inter-eye distances, positive toward image-right."""
    if not np.isfinite(row).all():
        return None
    x, y, width, height = row[:4].astype(float)
    if not (0.90 <= row[14] <= 1 and min(width, height) >= 96
            and x >= 0 and y >= 0 and x + width <= w and y + height <= h):
        return None
    points = row[4:14].astype(float).reshape(5, 2)
    if np.any(points < (x, y)) or np.any(points > (x + width, y + height)):
        return None

    # YuNet lists the subject's right eye first (image-left), then the
    # other eye, nose and mouth corners, also in image order.
    eye_a, eye_b, nose, lip_a, lip_b = points
    axis = eye_b - eye_a
    span = np.linalg.norm(axis)
    if not (0.23 * width <= span <= 0.70 * width and axis[0] >= 0.94 * span):
        return None
    horizontal = axis / (span * span)
    vertical = np.array([-horizontal[1], horizontal[0]])
    eyes, lips = (eye_a + eye_b) / 2, (lip_a + lip_b) / 2
    gap = (lips - eyes) @ vertical
    if not (0.55 <= gap <= 1.65 and 0.32 <= (lip_b - lip_a) @ horizontal <= 1.25
            and abs((lip_b - lip_a) @ vertical) <= 0.25):
        return None
    fraction = ((nose - eyes) @ vertical) / gap
    if not 0.20 <= fraction <= 0.85:
        return None
    # Interpolate the face midline at nose height. Translating, scaling or
    # slightly rolling the whole image should not count as a turn.
    offset = float((nose - (eyes + fraction * (lips - eyes))) @ horizontal)
    return offset if abs(offset) <= 0.60 else None


def _observe(image, detector, recognizer):
    h, w = image.shape[:2]
    if max(h, w) > 1280:
        factor = 1280 / max(h, w)
        w, h = round(w * factor), round(h * factor)
        image = cv2.resize(image, (w, h), interpolation=cv2.INTER_AREA)
    detector.setInputSize((w, h))
    _, faces = detector.detect(image)
    if not isinstance(faces, np.ndarray) or faces.shape != (1, 15):
        return None
    pose = _pose(faces[0], w, h)
    if pose is None:
        return None
    crop = recognizer.alignCrop(image, faces[0])
    if not isinstance(crop, np.ndarray) or crop.shape != (112, 112, 3) or crop.dtype != np.uint8:
        return None
    try:
        # Reject near-flat or badly blurred crops before calculating features.
        gray = crop[12:-12, 12:-12].mean(axis=2, dtype=np.float32)
        if gray.std() < 12 or np.abs(np.diff(gray, axis=1)).mean() < 2:
            return None
        feature = recognizer.feature(crop)
        if (not isinstance(feature, np.ndarray) or feature.shape != (1, 128)
                or feature.dtype != np.float32 or not np.isfinite(feature).all()
                or not 1e-6 < np.linalg.norm(feature) < 1e6):
            return None
        # Some DNN backends reuse output buffers between calls.
        return pose, feature.copy()
    finally:
        if crop.flags.writeable and not np.shares_memory(crop, image):
            crop.fill(0)


def analyze_faces(document, frames, prompts, model_dir: Path) -> str:
    """Return only consistent, mismatch or inconclusive for unmirrored frames."""
    if (cv2 is None or not isinstance(model_dir, Path) or str(model_dir).replace("\\", "/").startswith("//")
            or not isinstance(frames, (list, tuple)) or len(frames) != 3
            or not isinstance(prompts, (list, tuple)) or len(prompts) != 3
            or not all(isinstance(p, str) for p in prompts) or tuple(prompts) not in _ORDERS):
        return "inconclusive"
    images = (document, *frames)
    if not all(_valid_frame(image) for image in images):
        return "inconclusive"

    features, poses = [], []
    try:
        yunet, sface = model_dir / "yunet.onnx", model_dir / "sface.onnx"
        if not yunet.is_file() or not sface.is_file():
            return "inconclusive"
        # Include weaker secondary detections when rejecting multi-face frames.
        detector = cv2.FaceDetectorYN.create(str(yunet), "", (320, 320), 0.75, 0.30, 5000)
        recognizer = cv2.FaceRecognizerSF.create(str(sface), "")
        for image in images:
            observation = _observe(image, detector, recognizer)
            if observation is None:
                return "inconclusive"
            pose, feature = observation
            poses.append(pose)
            features.append(feature)

        portrait, center, *turns = poses
        if abs(portrait) > _CENTER or abs(center) > _CENTER:
            return "inconclusive"
        for direction, offset in zip(prompts[1:], turns, strict=True):
            sign = -1 if direction == "left" else 1
            if abs(offset) < _TURN or abs(offset - center) < _TURN:
                return "inconclusive"
            if sign * offset < 0:
                return "mismatch"

        # Compare every snapshot to the portrait and all three to each other.
        scores = [float(recognizer.match(a, b, cv2.FaceRecognizerSF_FR_COSINE))
                  for a, b in combinations(features, 2)]
        if not all(isfinite(s) and -1.00001 <= s <= 1.00001 for s in scores):
            return "inconclusive"
        if min(scores) <= _MISMATCH_COSINE:
            return "mismatch"
        return "consistent" if min(scores) >= _MIN_COSINE else "inconclusive"
    except (cv2.error, OSError, AttributeError, TypeError, ValueError, ArithmeticError):
        # Generic result only. Model exceptions can include paths and input details.
        return "inconclusive"
    finally:
        for feature in features:
            feature.fill(0)
