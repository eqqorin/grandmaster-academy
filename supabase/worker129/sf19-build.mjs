// Build only. The pinned v19.0.2 Lite worker ships its Emscripten factory
// and CLI/browser transports as one minified file. Keep the factory, replace
// the transports at build time, and bundle the unmodified WASM including NNUE.
import { createHash } from "node:crypto";
import { readFile, writeFile } from "node:fs/promises";

const jsDigest = "2ecba87750dc4dbd47085c1975610980f0cedba87ebab2e47a91f43ba5c3404c";
const wasmDigest = "ee4f115bdb2d32cadf96cada104a05b5ec257d7ad6f57582190b49bc71f096de";
const digest = bytes => createHash("sha256").update(bytes).digest("hex");

function factory(source) {
  // Each boundary is specific to the two pinned release files. A different
  // Emscripten build needs a fresh audit before being used in the scheduler.
  function between(start, end) {
    const a = source.indexOf(start), b = source.indexOf(end, a + start.length);
    if (a < 0 || b < 0) throw Error("Unexpected Stockfish 19 Lite wrapper.");
    return source.slice(a, b);
  }
  const core = between("var h,m,w=console.log.bind", 'I=e=>(I=(()=>{if(a){var e=require("node:crypto")')
    + "I=e=>(crypto.getRandomValues(e),0)"
    + between(",E=globalThis.TextDecoder", "j={ha(){e:{if(!_.length)")
    + "j={ha(){return null}"
    + between(",ea(e,t){null===t||10===t?", "var t,n={a:tt},o=r.instantiateWasm")
    + "return e(await WebAssembly.instantiate(r.module,{a:tt}))"
    + between("}(),await async function(e=i){v||", '});return"object"==typeof exports');
  if (/\b(?:require|fetch|eval|Function|XMLHttpRequest|importScripts)\b/.test(core))
    throw Error("Unexpected host dependency in Stockfish.");
  return "async function init(r){var i=[],s='./stockfish',u=(e,t)=>{throw t};\n" + core + "}\n";
}

const runtime = String.raw`
// Only immutable compiled code is shared. Each job has private WASM memory,
// UCI state and a fresh hash table. No player data is cached by this module.
let compiled;
function loadModule() {
  if (!compiled) {
    let bytes;
    if (typeof Uint8Array.fromBase64 === "function") {
      bytes = Uint8Array.fromBase64(binary);
    } else {
      const decoded = atob(binary);
      bytes = new Uint8Array(decoded.length);
      for (let i = 0; i < decoded.length; i++) bytes[i] = decoded.charCodeAt(i);
    }
    compiled = WebAssembly.compile(bytes);
  }
  return compiled;
}

export function makeWorker() {
  let engine, stopped = false, identified = false, state = "new";
  let queue = Promise.resolve();
  const worker = {
    onmessage: null, onerror: null, onmessageerror: null,
    postMessage(command) {
      if (stopped) return;
      // One Asyncify call must finish unwinding before the next position.
      queue = queue.then(() => send(command)).catch(fail);
    },
    terminate() {
      if (stopped) return;
      stopped = true;
      worker.onmessage = worker.onerror = worker.onmessageerror = null;
      const current = engine;
      engine = undefined;
      if (current && state === "searching") {
        // A timeout can arrive while Asyncify is suspended mid-search.
        queueMicrotask(() => {
          try {
            if (current._isSearching()) current.ccall("command", null, ["string"], ["stop"]);
          } catch { /* the terminated instance will be discarded */ }
        });
      }
    }
  };

  function fail() {
    if (stopped) return;
    const report = worker.onerror;
    worker.terminate();
    report?.(new Error("Stockfish 19 Lite unavailable."));
  }

  function output(message) {
    if (stopped) return;
    const data = String(message).trim();
    if (data.startsWith("id name ")) {
      if (state !== "uci" || data !== "id name Stockfish 19 Lite WASM") return fail();
      identified = true;
    } else if (data === "uciok") {
      if (!identified || state !== "uci") return fail();
      state = "configured";
    } else if (data === "readyok") {
      if (state !== "waiting") return fail();
      state = "ready";
    } else if (data.startsWith("bestmove ")) {
      if (state !== "searching") return fail();
      state = "ready";
    }
    worker.onmessage?.({data});
  }

  async function send(command) {
    if (stopped) return;
    if (typeof command !== "string" || !command || /[\r\n\0]/.test(command)) return fail();
    if (state === "new") {
      if (command !== "uci") return fail();
      const module = await loadModule();
      if (stopped) return;
      const current = await init({module, print: output, printErr: fail, onDoneSearching() {}});
      if (stopped) return;
      engine = current;
      state = "uci";
    } else if (command === "isready" && (state === "configured" || state === "ready")) {
      state = "waiting";
    } else if (command.startsWith("setoption ") && (state === "configured" || state === "ready")) {
      state = "configured";
    } else if (state !== "ready") {
      return fail();
    } else if (command.startsWith("go ")) {
      state = "searching";
    }
    await engine.ccall("command", null, ["string"], [command], {async: state === "searching"});
    if (!stopped && (state === "uci" || state === "waiting" || state === "searching")) fail();
  }
  return worker;
}
`;

export function buildStockfish(js, wasm) {
  if (digest(js) !== jsDigest || digest(wasm) !== wasmDigest)
    throw Error("Stockfish.js 19.0.2 Lite asset checksum mismatch.");
  const source = Buffer.from(js).toString("utf8");
  const license = source.slice(0, source.indexOf("*/") + 2);
  return license + "\n// Modified 2026-12-22 for Grandmaster Academy by sf19-build.mjs.\n"
    + "// Stockfish.js v19.0.2. The browser and CLI transports are replaced by a local UCI adapter.\n"
    + factory(source) + 'const binary = "' + Buffer.from(wasm).toString("base64") + '";\n' + runtime;
}

export async function writeStockfish(root = new URL("../../", import.meta.url)) {
  const file = "assets/sf19/stockfish-19-lite-single.";
  const [js, wasm] = await Promise.all(["js", "wasm"].map(ext => readFile(new URL(file + ext, root))));
  await writeFile(new URL("stockfish.mjs", import.meta.url), buildStockfish(js, wasm));
}
