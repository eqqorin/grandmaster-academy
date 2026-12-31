mod board;
pub mod eval;
mod make_move;
mod movegen;
pub mod search;
pub mod tt;
pub use board::Board;
pub use make_move::{Move, Undo};
#[cfg(target_arch = "wasm32")]
use wasm_bindgen::prelude::*;

#[cfg_attr(target_arch = "wasm32", wasm_bindgen)]
pub fn perft_bench(fen: &str, depth: u32) -> Result<u64, String> {
    if depth > 6 {
        return Err("Browser perft supports depths 0 through 6".into());
    }
    Ok(Board::from_fen(fen)?.perft(depth as u8))
}

#[cfg_attr(target_arch = "wasm32", wasm_bindgen)]
pub fn search_best_move(fen: &str, depth: u32) -> Result<Option<String>, String> {
    let depth = u8::try_from(depth).map_err(|_| "Invalid depth")?;
    Ok(search::search(fen, &[], depth, 1000)?.best_move)
}

// Plain JS values at the boundary, with wasm-bindgen as the only direct
// WASM dependency. wasm-pack emits this bridge as a static ES module.
#[cfg(target_arch = "wasm32")]
#[wasm_bindgen(inline_js = r#"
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
"#)]
extern "C" {
    #[wasm_bindgen(catch, js_name = encodeHistory)]
    fn encode_history(history: &JsValue) -> Result<String, JsValue>;
    #[wasm_bindgen(js_name = searchResult)]
    fn search_result(
        line: &str,
        score: Option<i32>,
        mate: Option<i32>,
        nodes: f64,
        nps: f64,
        depth: u8,
        engine_id: &str,
    ) -> JsValue;
}

#[cfg(target_arch = "wasm32")]
#[wasm_bindgen]
pub fn search_position(
    fen: &str,
    history_fens: JsValue,
    max_depth: u8,
    movetime_ms: u32,
) -> JsValue {
    let result = encode_history(&history_fens).and_then(|lines| {
        let history: Vec<_> = lines.lines().collect();
        search::search(fen, &history, max_depth, movetime_ms).map_err(JsValue::from_str)
    });
    match result {
        Ok(r) => search_result(
            &r.pv.join(" "),
            r.score_cp,
            r.mate_in,
            r.nodes as f64,
            r.nps as f64,
            r.depth,
            r.engine_id,
        ),
        Err(e) => {
            drop(history_fens);
            wasm_bindgen::throw_val(e)
        }
    }
}
