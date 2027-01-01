//! Diagnostic only. Exercise the native session with a fully elapsed deadline.
//! Both archived FENs immediately follow a pawn move or capture, so UCI retains no prior keys.
use gma_engine::search::UciSession;
use std::sync::atomic::AtomicBool;

fn main() -> Result<(), &'static str> {
    let stop = AtomicBool::new(false);
    for fen in std::env::args().skip(1) {
        if fen.split_whitespace().nth(4) != Some("0") {
            return Err("Expected a reset halfmove clock");
        }
        let mut engine = UciSession::default();
        let answer = engine.search(&fen, &[], 64, 0, u64::MAX, &stop)?;
        if answer.nodes != 0 || answer.depth != 0 {
            return Err("Expected the elapsed-deadline path");
        }
        println!("{}", answer.best_move.ok_or("No legal move")?);
    }
    Ok(())
}
