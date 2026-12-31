
export function coachResult(line, score, mate, depth, nodes, ms, source, engineId) {
    const pv = line ? line.split(" ") : [];
    return { bestMove:pv[0] ?? null, pv, scoreCp:score ?? null, mateIn:mate ?? null,
             depth, nodes, simulatedThinkMs:ms, source, engineId };
}
