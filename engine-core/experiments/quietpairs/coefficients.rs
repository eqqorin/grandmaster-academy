//! Read quiet FENs and expose the exact features used by the offline regression.
use gma_engine::{eval::*, search::pair_lift, Board};
use std::io::{self, BufRead, BufWriter, Write};

fn main() -> Result<(), Box<dyn std::error::Error>> {
    let mut out = BufWriter::new(io::stdout().lock());
    let mut scorer = Evaluator::default();
    writeln!(out, "{COUNT} {PST} {PASSED} {MAX_PHASE}")?;
    for w in PARAMS.weights {
        writeln!(out, "{} {}", w.mg, w.eg)?;
    }
    for line in io::stdin().lock().lines() {
        let line = line?;
        let b = Board::from_fen(&line)?;
        let sign = if line.split_whitespace().nth(1) == Some("w") { 1 } else { -1 };
        let (x, phase) = coefficients(&b);
        let base = scorer.evaluate(&b);
        let scored = scorer.search_score(&b) + pair_lift(&b);
        if base != evaluate(&b) || base != scorer.evaluate(&b) ||
            scored != scorer.search_score(&b) + pair_lift(&b) {
            return Err("cache or ordinary score mismatch".into());
        }
        write!(out, "{phase} {base} {scored}")?;
        for value in x {
            write!(out, " {}", sign * i32::from(value))?;
        }
        writeln!(out)?;
    }
    out.flush()?;
    Ok(())
}
