"""Offline tests with synthetic arrays only. No portraits or ID documents."""

from pathlib import Path
from types import SimpleNamespace
import unittest
from unittest.mock import Mock, patch

import numpy as np

from academy_age import face


def landmarks(offset=0.0, shift=0):
    # A 60-pixel eye separation. Only the nose moves relative to the face.
    row = np.array([[60, 32, 140, 192, 100, 90, 160, 90, 130 + 60 * offset, 125,
                     109, 150, 151, 150, 0.97]], dtype=np.float32)
    row[0, [0, 4, 6, 8, 10, 12]] += shift
    return row


def synthetic_crop():
    pattern = np.indices((112, 112)).sum(axis=0) % 2 * 140 + 60
    return np.repeat(pattern[:, :, None], 3, axis=2).astype(np.uint8)


class ModelError(Exception):
    pass


class FaceTest(unittest.TestCase):
    def setUp(self):
        self.cv = SimpleNamespace(
            FaceDetectorYN=Mock(), FaceRecognizerSF=Mock(),
            FaceRecognizerSF_FR_COSINE=0, error=ModelError,
        )
        self.enterContext(patch.object(face, "cv2", self.cv))
        self.exists = self.enterContext(patch.object(Path, "is_file", return_value=True))
        self.folder = Path("models")
        self.detector = self.cv.FaceDetectorYN.create.return_value
        self.recognizer = self.cv.FaceRecognizerSF.create.return_value
        self.frames = [np.full((256, 300, 3), i, np.uint8) for i in range(4)]
        self.prompts = ["center", "left", "right"]
        self.rows = [landmarks(pos) for pos in (0, 0, -0.24, 0.24)]
        self.detector.detect.side_effect = lambda img: (1, self.rows[int(img[0, 0, 0])])
        self.recognizer.alignCrop.side_effect = lambda *_: synthetic_crop()
        self.recognizer.feature.side_effect = lambda _: np.ones((1, 128), np.float32)
        self.recognizer.match.side_effect = lambda a, b, _: (
            np.vdot(a, b) / (np.linalg.norm(a) * np.linalg.norm(b))
        )

    def check(self):
        return face.analyze_faces(self.frames[0], self.frames[1:], self.prompts, self.folder)

    def test_all_six_pairs_and_no_input_mutation(self):
        originals = [image.copy() for image in self.frames]
        self.assertEqual(self.check(), "consistent")
        self.cv.FaceDetectorYN.create.assert_called_once_with(
            str(self.folder / "yunet.onnx"), "", (320, 320), 0.75, 0.30, 5000)
        self.cv.FaceRecognizerSF.create.assert_called_once_with(str(self.folder / "sface.onnx"), "")
        self.assertEqual(self.detector.setInputSize.call_count, 4)
        self.detector.setInputSize.assert_called_with((300, 256))
        self.assertEqual(self.recognizer.match.call_count, 6)
        for call in self.recognizer.match.call_args_list:
            self.assertEqual(call.args[2], self.cv.FaceRecognizerSF_FR_COSINE)
            self.assertFalse(call.args[0].any())
            self.assertFalse(call.args[1].any())
        for original, current in zip(originals, self.frames, strict=True):
            np.testing.assert_array_equal(original, current)

    def test_reversed_prompt_order_and_unmirrored_coordinates(self):
        self.prompts = ["center", "right", "left"]
        self.assertEqual(self.check(), "mismatch")
        self.rows[2], self.rows[3] = self.rows[3], self.rows[2]
        self.assertEqual(self.check(), "consistent")

    def test_center_and_independent_turns_are_required(self):
        for position, observation in (
            (0, landmarks(0.22)), (1, landmarks(0.22)), (2, landmarks(0, shift=-26)),
            (3, landmarks(0.08)), (3, landmarks(0, shift=30)),
        ):
            with self.subTest(position=position):
                original = self.rows[position]
                self.rows[position] = observation
                self.assertEqual(self.check(), "inconclusive")
                self.rows[position] = original
        self.rows[1], self.rows[2] = landmarks(-0.09), landmarks(-0.18)
        self.assertEqual(self.check(), "inconclusive")
        self.recognizer.match.assert_not_called()

    def test_non_faces_ambiguous_second_face_and_bad_geometry(self):
        second = landmarks()
        second[0, -1] = 0.78
        for row in [None, np.zeros((0, 15)), np.vstack([landmarks(), second]),
                    np.ones((1, 14)), second, landmarks(shift=-70)]:
            self.rows[0] = row
            self.assertEqual(self.check(), "inconclusive")
        for col, invalid in [(0, np.nan), (2, 50), (4, 160), (8, np.inf), (9, 30), (14, 0.2)]:
            self.rows[0] = landmarks()
            self.rows[0][0, col] = invalid
            self.assertEqual(self.check(), "inconclusive")
        self.recognizer.feature.assert_not_called()

    def test_multiple_faces_in_last_frame(self):
        self.rows[3] = np.vstack([landmarks(0.24), landmarks()])
        self.assertEqual(self.check(), "inconclusive")
        self.recognizer.match.assert_not_called()

    def test_flat_crop_and_invalid_embeddings(self):
        self.recognizer.alignCrop.side_effect = lambda *_: np.full((112, 112, 3), 90, np.uint8)
        self.assertEqual(self.check(), "inconclusive")
        self.recognizer.feature.assert_not_called()
        self.recognizer.alignCrop.side_effect = lambda *_: synthetic_crop()
        for value in [None, np.zeros((1, 128), np.float32), np.ones((128,), np.float32),
                      np.full((1, 128), np.nan, np.float32)]:
            self.recognizer.feature.side_effect = None
            self.recognizer.feature.return_value = value
            self.assertEqual(self.check(), "inconclusive")
        self.recognizer.match.assert_not_called()

    def test_different_person_despite_reused_output_buffer(self):
        buffer = np.zeros((1, 128), np.float32)
        for odd_position in range(4):
            with self.subTest(odd_position=odd_position):
                order = iter(range(4))

                def extract(_crop):
                    buffer.fill(0)
                    buffer[0, int(next(order) == odd_position)] = 1
                    return buffer

                self.recognizer.feature.side_effect = extract
                self.assertEqual(self.check(), "mismatch")

    def test_every_pair_must_clear_threshold_and_invalid_scores_fail_closed(self):
        for i in range(6):
            scores = [0.88] * 6
            scores[i] = 0.15
            self.recognizer.match.side_effect = scores
            self.assertEqual(self.check(), "mismatch")
        for score in [0.36, 0.499, float("nan"), float("inf"), -4, 1.2]:
            self.recognizer.match.side_effect = [0.91] * 5 + [score]
            self.assertEqual(self.check(), "inconclusive")

    def test_invalid_inputs_never_invoke_models(self):
        for prompts in [["center", "right"], ["center", "left", "left"],
                        ["left", "center", "right"], None, "center"]:
            self.assertEqual(face.analyze_faces(self.frames[0], self.frames[1:], prompts, self.folder),
                             "inconclusive")
        for invalid in [None, "https://example.invalid", np.zeros((64, 64, 3), np.uint8),
                        np.zeros((128, 128), np.uint8), np.ones((128, 128, 3), np.float32)]:
            self.assertEqual(face.analyze_faces(invalid, self.frames[1:], self.prompts, self.folder),
                             "inconclusive")
        self.assertEqual(face.analyze_faces(self.frames[0], self.frames[1:3], self.prompts, self.folder),
                         "inconclusive")
        self.folder = Path("//host/share/models")
        self.assertEqual(self.check(), "inconclusive")
        self.exists.assert_not_called()
        self.cv.FaceDetectorYN.create.assert_not_called()

    def test_models_missing_and_inference_errors_are_inconclusive(self):
        self.exists.return_value = False
        self.assertEqual(self.check(), "inconclusive")
        self.cv.FaceDetectorYN.create.assert_not_called()
        self.exists.return_value = True
        self.recognizer.match.side_effect = ModelError("internal detail")
        self.assertEqual(self.check(), "inconclusive")
        self.cv.FaceDetectorYN.create.side_effect = ModelError("internal detail")
        self.assertEqual(self.check(), "inconclusive")
        with patch.object(face, "cv2", None):
            self.assertEqual(self.check(), "inconclusive")


class OfflineSmokeTest(unittest.TestCase):
    def test_preinstalled_models_on_synthetic_pixels(self):
        folder = Path(__file__).resolve().parents[1] / "models"
        yunet, sface = folder / "yunet.onnx", folder / "sface.onnx"
        if face.cv2 is None or not (yunet.is_file() and sface.is_file()):
            self.skipTest("Local OpenCV and both pinned models required")
        detector = face.cv2.FaceDetectorYN.create(str(yunet), "", (320, 320))
        _, rows = detector.detect(np.zeros((320, 320, 3), np.uint8))
        self.assertTrue(rows is None or not len(rows))
        recognizer = face.cv2.FaceRecognizerSF.create(str(sface), "")
        self.assertEqual(recognizer.feature(synthetic_crop()).shape, (1, 128))


if __name__ == "__main__":
    unittest.main()
