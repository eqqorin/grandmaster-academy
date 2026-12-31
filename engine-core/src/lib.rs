mod board;
mod make_move;
mod movegen;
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
pub fn search_best_move(fen: &str, _depth: u32) -> Result<Option<String>, String> {
    Board::from_fen(fen)?;
    Ok(None)
}
