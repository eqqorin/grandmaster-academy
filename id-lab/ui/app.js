"use strict";

const $ = id => document.getElementById(id);
const preview = $("preview");
const local = ["localhost", "127.0.0.1", "[::1]"].includes(location.hostname)
  && ["http:", "https:"].includes(location.protocol);
const supported = Boolean(local && navigator.mediaDevices?.getUserMedia);
const instructions = {
  passport: ["Show the mock passport", "Include the full photo page and both text lines at the bottom. Avoid glare.", "Capture passport"],
  cardFront: ["Show the front of the mock ID", "Include all four corners and the synthetic portrait. Keep the card level.", "Capture front"],
  cardBack: ["Show the back of the mock ID", "Turn over the same mock card. Keep its entire barcode in focus.", "Capture back"],
  center: ["Face the camera", "Center the synthetic face with its nose pointing straight ahead. The preview is unmirrored.", "Capture center"],
  left: ["Nose toward the left edge", "Turn the synthetic face so its nose points toward the LEFT edge of the unmirrored preview.", "Capture left"],
  right: ["Nose toward the right edge", "Turn the synthetic face so its nose points toward the RIGHT edge of the unmirrored preview.", "Capture right"]
};
const results = {
  consistent: ["Consistent sample", "The submitted test images passed the lab’s consistency checks."],
  ineligible: ["Ineligible sample", "This synthetic sample did not meet the lab’s eligibility criteria."],
  inconclusive: ["Inconclusive sample", "The lab could not reach a result from these images. Check the framing and lighting before another test."],
  unavailable: ["Check unavailable", "The local service could not complete this test. No decision was made."]
};
let current = null;

function chooseDocument() {
  const card = $("documentType").value === "card";
  $("documentTitle").textContent = card ? "Two sides of a mock ID" : "One mock passport";
  $("documentHint").textContent = card
    ? "Capture the front first, then the back with the full barcode."
    : "Show the full photo page with both lines of text at the bottom.";
}

function stopCamera() {
  const stream = preview.srcObject;
  preview.pause();
  preview.srcObject = null;
  stream?.getTracks().forEach(track => track.stop());
  $("viewfinder").hidden = true;
}

function discard() {
  const session = current;
  current = null;
  if (session) {
    clearInterval(session.clock);
    clearTimeout(session.requestTimer);
    session.controller.abort();
    session.images.length = 0;
    session.token = "";
  }
  stopCamera();
  $("shutter").disabled = true;
  $("timer").textContent = "";
  $("capture").hidden = true;
}

function reset(message = "", focus = false) {
  discard();
  $("outcome").hidden = true;
  $("result").textContent = $("detail").textContent = "";
  delete $("result").dataset.result;
  $("setup").hidden = false;
  $("documentType").disabled = !supported;
  $("consent").checked = false;
  $("consent").disabled = !supported;
  $("start").disabled = true;
  $("status").textContent = !local ? "This lab can run only on localhost."
    : !supported ? "A browser with camera support on localhost is required." : message;
  chooseDocument();
  if (focus && supported) $("consent").focus();
}

function finish(session, result) {
  if (current !== session) return;
  discard();
  if (!Object.hasOwn(results, result)) result = "unavailable";
  $("result").dataset.result = result;
  [$("result").textContent, $("detail").textContent] = results[result];
  $("status").textContent = "";
  $("outcome").hidden = false;
  $("result").focus();
}

function active(session) {
  if (current !== session) return false;
  if (session.expires && Date.now() >= session.expires) {
    reset("Time expired. The camera is off and the local test has been reset.", true);
    return false;
  }
  return true;
}

function tick(session) {
  if (!active(session)) return;
  const seconds = Math.max(0, Math.ceil((session.expires - Date.now()) / 1000));
  $("timer").textContent = Math.floor(seconds / 60) + ":" + String(seconds % 60).padStart(2, "0") + " left";
}

async function post(session, path, headers, body) {
  const response = await fetch(path, {
    method: "POST", headers, body, mode: "same-origin", credentials: "same-origin",
    redirect: "error", cache: "no-store", referrerPolicy: "same-origin",
    signal: session.controller.signal
  });
  const data = await response.json();
  if (!response.ok && !(path === "/api/check" && response.status === 400 && data?.result === "inconclusive")) {
    throw Error("Local check failed");
  }
  return data;
}

async function switchCamera(session, facingMode) {
  stopCamera();
  $("status").textContent = facingMode === "environment"
    ? "Opening the document camera…" : "Switching to the front camera…";
  try {
    const stream = await navigator.mediaDevices.getUserMedia({
      audio: false,
      video: { facingMode: { ideal: facingMode }, width: { ideal: 1920 }, height: { ideal: 1440 } }
    });
    if (!active(session)) {
      stream.getTracks().forEach(track => track.stop());
      return;
    }
    preview.srcObject = stream;
    const track = stream.getVideoTracks()[0];
    track.addEventListener("ended", () => {
      if (current === session && preview.srcObject === stream) reset("The test camera disconnected. Start a new test.", true);
    });
    $("viewfinder").hidden = false;
    await preview.play();
    if (!active(session)) return;
    if (!preview.videoWidth || !preview.videoHeight || track.readyState !== "live") throw Error("No test video");
    enableCapture(session);
  } catch {
    if (current === session) reset("Could not open the test camera. Check camera access and try again.", true);
  }
}

function promptStep(session) {
  const index = session.images.length;
  const pose = session.steps[index].pose;
  const [title, instruction, button] = instructions[pose];
  $("step").textContent = "Capture " + (index + 1) + " of " + session.steps.length;
  $("prompt").textContent = title;
  $("instruction").textContent = instruction;
  $("viewfinder").dataset.pose = pose;
  $("direction").textContent = pose === "left" ? "← Left edge" : pose === "right" ? "Right edge →" : "";
  $("shutter").textContent = index === session.steps.length - 1 ? "Capture and check" : button;
  $("progress").replaceChildren(...session.steps.map((_, i) => {
    const mark = document.createElement("i");
    mark.className = i < index ? "done" : i === index ? "current" : "";
    return mark;
  }));
}

function enableCapture(session) {
  $("shutter").disabled = false;
  $("status").textContent = session.images.length === session.steps.length - 1
    ? "This capture sends all stills to the local server." : "Unmirrored preview · No audio";
}

async function start() {
  if (current || !supported || !$("consent").checked || $("setup").hidden) return;
  const fields = $("documentType").value === "card" ? ["cardFront", "cardBack"] : ["passport"];
  const session = current = { controller: new AbortController(), images: [], token: "" };
  $("start").disabled = $("consent").disabled = $("documentType").disabled = true;
  $("setup").hidden = true;
  $("capture").hidden = false;
  $("progress").replaceChildren();
  $("step").textContent = "Local session";
  $("prompt").textContent = "Preparing your test";
  $("instruction").textContent = "Keep real documents and people out of the camera’s view.";
  $("shutter").textContent = "Preparing…";
  $("status").textContent = "";
  $("prompt").focus();
  const started = Date.now();
  session.requestTimer = setTimeout(() => finish(session, "unavailable"), 15000);
  try {
    const data = await post(session, "/api/start", {"Content-Type": "application/json"}, JSON.stringify({consent: true}));
    if (current !== session) return;
    clearTimeout(session.requestTimer);
    const {token, prompts, expires_in: seconds} = data;
    if (typeof token !== "string" || !/^[\x21-\x7e]{1,4096}$/.test(token)
        || !Number.isInteger(seconds) || seconds <= 0 || seconds > 180
        || !Array.isArray(prompts) || prompts.length !== 3 || prompts[0] !== "center"
        || !((prompts[1] === "left" && prompts[2] === "right") || (prompts[1] === "right" && prompts[2] === "left"))) {
      return finish(session, "unavailable");
    }
    session.expires = started + seconds * 1000;
    session.token = token;
    session.steps = fields.map(name => ({name, pose: name})).concat(prompts.map((pose,i) => ({name: "face" + i, pose})));
    if (!active(session)) return;
    session.clock = setInterval(() => tick(session), 500);
    tick(session);
    if (!active(session)) return;
    promptStep(session);
    await switchCamera(session, "environment");
  } catch { finish(session, "unavailable"); }
}

async function jpeg() {
  const width = preview.videoWidth, height = preview.videoHeight;
  if (!width || !height || preview.readyState < 2) throw Error("No camera frame");
  const scale = Math.min(1, 1920 / width, 1440 / height);
  const canvas = document.createElement("canvas");
  canvas.width = Math.floor(width * scale);
  canvas.height = Math.floor(height * scale);
  try {
    canvas.getContext("2d", {alpha: false}).drawImage(preview, 0, 0, canvas.width, canvas.height);
    for (const quality of [.93, .84, .73, .6]) {
      const image = await new Promise(resolve => canvas.toBlob(resolve, "image/jpeg", quality));
      if (image?.type === "image/jpeg" && image.size > 0 && image.size <= 2000000) return image;
    }
    throw Error("Image too large");
  } finally {
    canvas.width = canvas.height = 0;
  }
}

async function check(session) {
  stopCamera();
  $("prompt").textContent = "Checking the sample";
  $("instruction").textContent = "The camera is off. The local server is comparing the synthetic images.";
  $("step").textContent = "All captures complete";
  $("shutter").textContent = "Checking…";
  $("status").textContent = "";
  const body = new FormData();
  session.images.forEach((image,i) => {
    const name = session.steps[i].name;
    body.append(name, image, name + ".jpg");
  });
  session.images.length = 0;
  try {
    const data = await post(session, "/api/check", {"X-Challenge": session.token}, body);
    if (active(session)) finish(session, typeof data.result === "string" ? data.result : "unavailable");
  } catch { finish(session, "unavailable"); }
}

async function capture() {
  const session = current;
  if (!session || $("shutter").disabled || !active(session)) return;
  $("shutter").disabled = true;
  try {
    const image = await jpeg();
    if (!active(session)) return;
    session.images.push(image);
    if (session.images.length === session.steps.length) return await check(session);
    promptStep(session);
    if (session.steps[session.images.length].name === "face0") await switchCamera(session, "user");
    else enableCapture(session);
  } catch {
    if (current === session) reset("Could not capture a usable image. The test was reset.", true);
  }
}

$("consent").addEventListener("change", () => { $("start").disabled = !supported || !$("consent").checked; });
$("documentType").addEventListener("change", chooseDocument);
$("start").addEventListener("click", start);
$("shutter").addEventListener("click", capture);
for (const id of ["reset", "restart"]) $(id).addEventListener("click", () => reset("", true));
window.addEventListener("pagehide", () => reset());
document.addEventListener("visibilitychange", () => {
  if (document.hidden && current) reset("The test was reset when this tab was hidden.");
});
reset();
