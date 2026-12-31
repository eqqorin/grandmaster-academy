//! Offline FEN stream for training and checking a positional correction.
//! Both outputs are centipawns from the side to move.
fn main() -> Result<(), Box<dyn std::error::Error>> {
    #[cfg(not(target_arch = "wasm32"))]
    {
        use gma_engine::{eval::Evaluator, Board};
        use std::io::{self, BufRead, Write};
        let mut out = io::BufWriter::new(io::stdout().lock());
        let mut evaluator = Evaluator::default();
        for line in io::stdin().lock().lines() {
            let b = Board::from_fen(&line?)?;
            let base = evaluator.evaluate(&b);
            #[cfg(gma_residual)]
            let delta = gma_engine::nnue::residual::evaluate(&b);
            #[cfg(not(gma_residual))]
            let delta = 0;
            writeln!(out, "{base} {delta}")?;
        }
    }
    Ok(())
}
