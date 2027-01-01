//! Send a fully expired request through the actual native search entry point.
use gma_engine::search::{emergency::previous, UciSession};
use std::io::{self, BufRead};
use std::sync::atomic::AtomicBool;

fn main() -> Result<(), &'static str> {
    let stop = AtomicBool::new(false);
    for input in io::stdin().lock().lines() {
        let record = input.map_err(|_| "stdin")?;
        let mut fields = record.split('|');
        let fen = fields.next().ok_or("missing position")?;
        let history: Vec<_> = fields.collect();
        let before = previous(fen)?.ok_or("missing original move")?;
        let mut session = UciSession::default();
        let result = session.search(fen, &history, 64, 0, u64::MAX, &stop)?;
        if result.nodes != 0 || result.depth != 0 || result.pv.len() != 1 {
            return Err("expected a zero-node fallback");
        }
        let mv = result.best_move.ok_or("missing trial move")?;
        if result.pv[0] != mv {
            return Err("inconsistent suggestion");
        }
        println!("{before} {mv}");
    }
    Ok(())
}
