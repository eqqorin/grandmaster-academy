// A worker has one UCI owner. Never share position or search state across views.
export function createAnalysisWorker(full = false) {
  if (globalThis.inMatch) throw Error("Analysis is unavailable during live play.");
  const file = full ? "stockfish-19-single.js" : "stockfish-19-lite-single.js";
  return new Worker(new URL("./assets/sf19/" + file, import.meta.url));
}
