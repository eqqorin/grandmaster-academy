//! Offline inference audit. Build in a disposable trial checkout only.
use gma_engine::{eval, Board};
use std::io::{self, BufRead};

fn main() -> Result<(), Box<dyn std::error::Error>> {
    let mut cache = eval::Evaluator::default();
    let mut baseline = eval::seed();
    baseline.weights[eval::PRESSURE] = eval::Weight::new(0, 0);
    for line in io::stdin().lock().lines() {
        let b = Board::from_fen(&line?)?;
        let (features, phase) = eval::coefficients(&b);
        let score = eval::evaluate(&b);
        assert_eq!(score, cache.evaluate(&b));
        println!(
            "{} {} {} {}",
            features[eval::PRESSURE],
            phase,
            eval::evaluate_with(&b, &baseline),
            score
        );
    }
    Ok(())
}
