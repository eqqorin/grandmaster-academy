//! Offline decomposition in 1/24 of a centipawn, from White's perspective.
use gma_engine::{eval::*, Board};
use std::io::{self, BufRead};

fn main() -> Result<(), Box<dyn std::error::Error>> {
    let mut evaluator = Evaluator::default();
    for input in io::stdin().lock().lines() {
        let fen = input?;
        let b = Board::from_fen(&fen)?;
        let (features, phase) = coefficients(&b);
        let mut totals = [0_i32; 7];
        for (i, n) in features.into_iter().enumerate() {
            let term = if i < PST {
                0
            } else if i < PASSED {
                1
            } else if i < SHIELD_GAP {
                2
            } else if i < MOBILITY {
                3
            } else if i < BISHOP_PAIR {
                4
            } else if i < RING {
                5
            } else {
                6
            };
            let w = PARAMS.weights[i];
            totals[term] += i32::from(n) * (w.mg * phase + w.eg * (MAX_PHASE - phase));
        }
        let cp = totals.iter().sum::<i32>() / MAX_PHASE;
        let sign = if fen.contains(" w ") { 1 } else { -1 };
        assert_eq!(cp, sign * evaluator.search_score(&b));
        println!("{phase} {cp} {totals:?}");
    }
    Ok(())
}
