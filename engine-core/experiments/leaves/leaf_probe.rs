//! Offline full-window quiescence trace. One record per input FEN.
use gma_engine::{eval::*, search::LeafProbe, Board};
use std::io::{self, BufRead, BufWriter, Write};

fn main() -> Result<(), Box<dyn std::error::Error>> {
    let mut out = BufWriter::new(io::stdout().lock());
    let mut probe = LeafProbe::default();
    let mode = std::env::args().nth(1).ok_or("missing mode")?;
    if mode == "weights" {
        for w in &PARAMS.weights[PASSED..=DANGER] {
            writeln!(out, "{} {}", w.mg, w.eg)?;
        }
        out.flush()?;
        return Ok(());
    }
    if mode != "trace" && mode != "value" {
        return Err("unknown mode".into());
    }
    for input in io::stdin().lock().lines() {
        let mut b = Board::from_fen(&input?)?;
        if mode == "value" {
            writeln!(out, "{}", probe.value(&b))?;
            continue;
        }
        let (q, nodes, pv) = probe.trace(&mut b);
        let Some(q) = q else {
            writeln!(out, "limit\t{nodes}")?;
            continue;
        };
        let fen = b.to_fen();
        let sign = if fen.split_whitespace().nth(1) == Some("w") { 1 } else { -1 };
        let (x, phase) = coefficients(&b);
        let mut mg = 0;
        let mut eg = 0;
        for (w, &v) in PARAMS.weights.iter().zip(&x) {
            mg += sign * w.mg * i32::from(v);
            eg += sign * w.eg * i32::from(v);
        }
        let hand = evaluate(&b);
        let leaf = probe.value(&b);
        write!(out, "{q}\t{nodes}\t{pv}\t{fen}\t{leaf} {hand} {phase} {mg} {eg}")?;
        for &v in &x[PASSED..=DANGER] {
            write!(out, " {}", sign * i32::from(v))?;
        }
        writeln!(out)?;
    }
    out.flush()?;
    Ok(())
}
