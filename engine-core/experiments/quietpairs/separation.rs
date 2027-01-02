#[cfg(test)]
mod pair_tests {
    use super::*;

    #[test]
    fn pair_scores_isolate_cached_pawn_parameters() -> Result<(), &'static str> {
        let mut any_change = false;
        for fen in [
            "4k3/8/8/4P3/8/8/8/4K3 w - - 0 1",
            "4k3/pp6/8/4P3/8/8/5PPP/4K3 w - - 0 1",
            "4k3/pp6/8/4P3/8/8/5PPP/4K3 b - - 0 1",
            "r3k2r/pp3pp1/5n2/8/1P1PP1p1/5N2/P5PP/R3K2R w KQkq - 0 19",
            "1k4r1/p1p2p2/1p2b1pp/3p4/3P4/1P3NP1/P1P2P1P/4R1K1 w - - 0 23",
        ] {
            let b = Board::from_fen(fen)?;
            let ordinary = evaluate(&b);
            let trial = Evaluator::default().search_score(&b);
            let mut shared = Evaluator::default();
            for _ in 0..3 {
                assert_eq!(shared.evaluate(&b), ordinary, "ordinary pawn cache contamination");
                assert_eq!(shared.search_score(&b), trial, "search pawn cache contamination");
            }
            any_change |= evaluate_with(&b, &PAIR_PARAMS) != ordinary;
        }
        assert!(any_change);
        Ok(())
    }

    #[test]
    fn pair_material_is_fixed() {
        for i in MATERIAL..PST {
            assert_eq!(PARAMS.weights[i], PAIR_PARAMS.weights[i]);
        }
    }
}
