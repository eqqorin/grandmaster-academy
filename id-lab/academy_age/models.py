"""Provision the two OpenCV model files at build time. Runtime never downloads."""
import hashlib
import os
from pathlib import Path

HERE = Path(__file__).resolve().parents[1] / "models"
REV = "48b10fa505aeb51fbd127fc60a5c660040e823b7"
FILES = {
    "yunet.onnx": ("models/face_detection_yunet/face_detection_yunet_2023mar.onnx",
                   232589, "8f2383e4dd3cfbb4553ea8718107fc0423210dc964f9f4280604804ed2552fa4"),
    "sface.onnx": ("models/face_recognition_sface/face_recognition_sface_2021dec.onnx",
                   38696353, "0ba9fbfa01b5270c96627c4ef784da859931e02f04419c829e83484087c34e79"),
}


def matches(path, length, digest):
    if not path.is_file() or path.stat().st_size != length:
        return False
    with path.open("rb") as fp:
        return hashlib.file_digest(fp, "sha256").hexdigest() == digest


def ready(folder=HERE):
    return all(matches(folder / name, size, digest)
               for name, (_, size, digest) in FILES.items())


def provision():
    from urllib.request import urlopen
    HERE.mkdir(exist_ok=True)
    for name, (path, length, digest) in FILES.items():
        target = HERE / name
        if matches(target, length, digest):
            continue
        url = f"https://media.githubusercontent.com/media/opencv/opencv_zoo/{REV}/{path}"
        with urlopen(url, timeout=90) as response:
            payload = response.read(length + 1)
        if len(payload) != length or hashlib.sha256(payload).hexdigest() != digest:
            raise RuntimeError("OpenCV model did not match its release")
        temp = target.with_suffix(".part")
        temp.write_bytes(payload)
        os.replace(temp, target)
    print("Both models checked.")


if __name__ == "__main__":
    provision()
