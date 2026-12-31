//! Offline FEN stream for training and checking a positional correction.
//! Both outputs are centipawns from the side to move.
fn main() -> Result<(), Box<dyn std::error::Error>> {
    #[cfg(not(target_arch = "wasm32"))]
    {
        use gma_engine::{eval::Evaluator, Board};
        use std::io::{self, BufRead, Write};
        let mut out = io::BufWriter::new(io::stdout().lock());
        let mut evaluator = Evaluator::default();
        let pressure = std::env::args().nth(1).as_deref() == Some("--pressure");
        if pressure && !cfg!(feature = "pressure-eval") {
            return Err("Compile with pressure-eval for pressure features".into());
        }
        for line in io::stdin().lock().lines() {
            let b = Board::from_fen(&line?)?;
            #[cfg(feature = "pressure-eval")]
            if pressure {
                let (base, phase, terms) = gma_engine::eval::pressure::extract(&b);
                write!(out, "{base} {phase}")?;
                for term in terms {
                    write!(out, " {term}")?;
                }
                writeln!(out)?;
                continue;
            }
            let base = evaluator.search_score(&b);
            #[cfg(gma_residual)]
            let delta = gma_engine::nnue::residual::evaluate(&b);
            #[cfg(not(gma_residual))]
            let delta = 0;
            writeln!(out, "{base} {delta}")?;
        }
    }
    Ok(())
}
