# Academy age check lab

**For local synthetic tests only.** This self-hosted prototype has no live account connection. It cannot issue a badge, grant chat or voice access, or change a player’s age. Keep real IDs and people away from it. The test materials contain no customer data or document photos.

## Run a private test

Use Docker Compose on the machine where the test browser runs. From this directory run `docker compose up --build` and open [the local lab](http://127.0.0.1:8765/). Use only a synthetic video feed. Stop with `docker compose down`. If port 8765 is already in use, stop the conflicting lab process first. Keep the loopback binding.

To run the image checks without a camera, run `docker build --target checks -t academy-age-checks .`. The image downloads packages and the two pinned OpenCV models during the build. Tests inside that image have networking disabled. Compose runs a non-root service with a read-only filesystem and publishes only a loopback port. The service uses Docker’s default project network, so keep the lab on a dedicated test machine. No third-party identity account, production tokens or Supabase keys are used.

The [test workflow](../.github/workflows/id-lab.yml) also exercises both document paths in Chromium with a computer-generated video pattern. It checks cancellation and camera cleanup. To reproduce these tests on Linux, use a disposable Python 3.12 environment with English Tesseract and DejaVu fonts. Install `requirements.txt`, run `python -m academy_age.models`, then `python -m unittest discover -s tests -v`. For the browser suite, install Playwright and Chromium, then run `python camera_smoke.py` with port 8765 free. This suite launches its own server.

## What gets checked

1. A local session starts after an adult tester explicitly accepts the synthetic test notice. The camera requests video only. Each test has a one-use challenge tied to its browser session for up to three minutes.
2. A passport test reads the two 44-character TD3 lines, validates field structure and check digits, then compares the birth date and expiry with the current UTC date. For a qualifying reading, a second OCR pass checks both dates against the separate printed fields. It expects English labels and day-month-year dates with four-digit years, on a tightly framed landscape page with machine-readable text at the bottom. The two-digit birth year uses the most recent matching calendar year. Other printed fields and document security features remain unverified.
3. The alternate path reads the back of a US license or state ID with a PDF417 barcode. Supported examples use AAMVA versions 08–11, a single DL or ID section and printed month/day/year dates. It compares the labeled front dates and document number with the decoded data. Unsupported layouts and uncertain readings can fail even on genuine cards.
4. An adult, unexpired reading permits a local portrait comparison with three unmirrored captures. The tester first centers the synthetic face and then follows two direction prompts in random order. A missing or extra face, duplicate snapshot, inconsistent pose or weak match prevents a consistent result. No age is inferred from appearance.
5. The browser receives one coarse result. **Consistent** means that these particular tests agreed. **Ineligible** means the date checks failed. **Inconclusive** includes poor captures and mismatches. **Unavailable** includes missing resources or expired attempts. Treat every outcome, including consistent, as unverified.

## Where the data goes

Only the final capture sends images to the local process. The browser requests a short-lived session cookie. Challenge data lives in process memory and is invalid after expiry or first use. Obsolete entries are pruned on the next start. A reset, hidden tab, timeout or result releases the camera. Cancelling after transmission cannot recall the request already sent.

The server limits payload size and dimensions, reads JPEGs into memory, pipes pixels to local OCR and runs local inference. It writes no photo, face vector, barcode, birth date, identity record or result to a database or file. No analytics, outbound ID APIs or result callbacks are included. Raw bytes, decoded identifiers and model buffers exist temporarily in memory. The application cannot guarantee erasure from the browser, operating system, swap or crash diagnostics. The HTTP service is for isolated loopback testing only.

## Before using real data

- Validate physical document presence and authenticity independently. Printed fields and checksums can agree on an altered document. Add reliable checks of the issuing authority, document security features, remaining printed fields and supported versions.
- Replace the three-frame pose signal with independently evaluated liveness and camera integrity checks. The current prompts cannot exclude a replay, virtual camera or generated image. Calibrate the portrait comparisons for real document-to-selfie use. Measure false approvals and denials across supported devices, lighting, ages and demographic groups, including the boundary around age 18. Synthetic tests cannot measure that accuracy.
- Approve biometric consent, age eligibility, retention, deletion, incident response, privacy disclosures and a non-biometric appeal route with qualified reviewers before any human pilot. Review model and dataset usage rights for the intended jurisdictions. Do not use email or chat to collect evidence.
- Provision an isolated HTTPS host with strict inbound access, no media logging or backup, a per-account attempt budget and explicit pilot controls. The current local cookie is a testing convenience. It does not authenticate a player.
- Bind each challenge to a signed-in player on the server, enforce revocation and expiry, and independently test both participants’ permissions before any adult-only call. A production decision must come from a trusted service after all checks. Never turn this lab’s result into a verification grant. Keep ordinary chess available without ID.

## References

- [NIST SP 800-63A-4](https://pages.nist.gov/800-63-4/sp800-63a.html) describes evidence validation, biometric comparison and remote presentation risks. This project makes no claim of certification.
- [ICAO machine-readable travel documents](https://www.icao.int/publications/pages/publication.aspx?docnum=9303) and [AAMVA DL/ID standards](https://www.aamva.org/topics/driver-license-and-identification-standards).
- OpenCV Zoo [YuNet, MIT](https://github.com/opencv/opencv_zoo/tree/48b10fa505aeb51fbd127fc60a5c660040e823b7/models/face_detection_yunet) and [SFace, Apache 2.0](https://github.com/opencv/opencv_zoo/tree/48b10fa505aeb51fbd127fc60a5c660040e823b7/models/face_recognition_sface). The build checks the published model sizes and SHA-256 digests before loading them.
- [Tesseract](https://github.com/tesseract-ocr/tesseract), [ZXing-C++](https://github.com/zxing-cpp/zxing-cpp), [OpenCV](https://opencv.org/), [Pillow](https://python-pillow.org/) and [NumPy](https://numpy.org/).
