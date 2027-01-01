//! Tapered feature totals in White units before rounding, weighted by MAX_PHASE.
use gma_engine::{Board, eval::*};
use std::io::{self, BufRead};

fn main() -> Result<(), Box<dyn std::error::Error>> {
    let mut evaluator = Evaluator::default();
    for input in io::stdin().lock().lines() {
        let line = input?;
        let board = Board::from_fen(&line)?;
        let side = if line.split_whitespace().nth(1) == Some("b") { -1 } else { 1 };
        let (terms, phase) = coefficients(&board);
        let bounds = [0, PST, PASSED, SHIELD_GAP, STORM, MOBILITY, BISHOP_PAIR, RING, DANGER, COUNT];
        let mut total = 0;
        print!("{} {} {}", phase, side * evaluate(&board), side * evaluator.search_score(&board));
        for span in bounds.windows(2) {
            let group = (span[0]..span[1]).map(|i| {
                let weight = PARAMS.weights[i];
                i32::from(terms[i]) * (phase * weight.mg + (MAX_PHASE - phase) * weight.eg)
            }).sum::<i32>();
            total += group;
            print!(" {group}");
        }
        println!();
        if total / MAX_PHASE != side * evaluate(&board) {
            return Err("feature sum error".into());
        }
    }
    Ok(())
}
