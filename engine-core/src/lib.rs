mod board;
pub mod book;
pub mod eval;
pub mod explain;
mod make_move;
mod movegen;
pub mod nnue;
pub mod personality;
pub mod search;
mod skill;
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
    play_position(fen, history_fens, max_depth, movetime_ms, None, false, 0)
}

#[cfg_attr(target_arch = "wasm32", wasm_bindgen)]
pub fn nnue_loaded() -> bool {
    nnue::embedded().is_some()
}

#[cfg_attr(target_arch = "wasm32", wasm_bindgen)]
pub fn static_eval(fen: &str) -> Result<i32, String> {
    let b = Board::from_fen(fen)?;
    Ok(nnue::embedded().map_or_else(|| eval::evaluate(&b), |net| net.evaluate(&b)))
}

#[cfg(target_arch = "wasm32")]
#[wasm_bindgen]
pub fn play_position(
    fen: &str,
    history_fens: JsValue,
    max_depth: u8,
    movetime_ms: u32,
    target_elo: Option<u16>,
    use_book: bool,
    random: u32,
) -> JsValue {
    search_worker(
        fen,
        history_fens,
        max_depth,
        movetime_ms,
        8_000_000,
        0,
        false,
        "",
        target_elo,
        use_book,
        random,
    )
}

#[cfg(target_arch = "wasm32")]
#[wasm_bindgen]
#[allow(clippy::too_many_arguments)]
pub fn search_worker(
    fen: &str,
    history_fens: JsValue,
    max_depth: u8,
    movetime_ms: u32,
    node_limit: u32,
    thread_id: u8,
    shared: bool,
    wdl: &str,
    target_elo: Option<u16>,
    use_book: bool,
    random: u32,
) -> JsValue {
    let result = encode_history(&history_fens).and_then(|lines| {
        let history: Vec<_> = lines.lines().collect();
        let budget = if movetime_ms == 0 {
            10_000
        } else {
            movetime_ms.min(10_000)
        };
        let config = search::WorkerConfig {
            id: thread_id,
            shared,
            wdl,
        };
        search::worker_search(
            fen,
            &history,
            max_depth,
            budget,
            u64::from(node_limit.min(8_000_000)),
            None,
            search::PlayOptions {
                target_elo,
                use_book,
                random,
            },
            config,
        )
        .map_err(JsValue::from_str)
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

#[cfg(target_arch = "wasm32")]
#[wasm_bindgen(inline_js = r#"
export function coachResult(line, score, mate, depth, nodes, ms, source, engineId) {
    const pv = line ? line.split(" ") : [];
    return { bestMove:pv[0] ?? null, pv, scoreCp:score ?? null, mateIn:mate ?? null,
             depth, nodes, simulatedThinkMs:ms, source, engineId };
}
"#)]
extern "C" {
    #[allow(clippy::too_many_arguments)]
    #[wasm_bindgen(js_name=coachResult)]
    fn coach_result(
        line: &str,
        score: Option<i32>,
        mate: Option<i32>,
        depth: u8,
        nodes: f64,
        ms: u32,
        source: &str,
        id: &str,
    ) -> JsValue;
}

#[cfg(target_arch = "wasm32")]
#[wasm_bindgen]
pub fn coach_move(
    fen: &str,
    history_fens: JsValue,
    id: &str,
    elo: u16,
    seed: u32,
) -> Result<JsValue, JsValue> {
    let history = encode_history(&history_fens)?;
    let persona = personality::BotPersona::parse(id).map_err(JsValue::from_str)?;
    let r = personality::select_human_move(
        fen,
        &history.lines().collect::<Vec<_>>(),
        persona,
        elo,
        seed,
    )
    .map_err(JsValue::from_str)?;
    Ok(match r {
        Some(m) => coach_result(
            &m.pv.join(" "),
            m.score_cp,
            m.mate_in,
            m.depth,
            m.nodes as f64,
            m.simulated_think_ms,
            m.source,
            search::ENGINE_ID,
        ),
        None => coach_result("", None, None, 0, 0.0, 0, "terminal", search::ENGINE_ID),
    })
}

#[cfg(target_arch = "wasm32")]
#[wasm_bindgen]
pub fn coach_draw(fen: &str, history_fens: JsValue) -> Result<bool, JsValue> {
    let history = encode_history(&history_fens)?;
    search::is_draw(fen, &history.lines().collect::<Vec<_>>()).map_err(JsValue::from_str)
}
