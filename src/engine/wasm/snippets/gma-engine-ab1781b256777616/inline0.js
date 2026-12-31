
export function encodeHistory(history) {
    if (history == null) return "";
    if (!Array.isArray(history) || history.length > 1024)
        throw new TypeError("Expected at most 1024 history FENs");
    for (const fen of history) {
        if (typeof fen !== "string" || !fen || fen.length > 256 || /[\r\n]/.test(fen))
            throw new TypeError("Invalid history FEN");
    }
    return history.join("\n");
}
export function searchResult(line, score, mate, nodes, nps, depth, engineId) {
    const pv = line ? line.split(" ") : [];
    return { bestMove: pv[0] ?? null, scoreCp: score ?? null, mateIn: mate ?? null,
             pv, nodes, nps, depth, engineId };
}
