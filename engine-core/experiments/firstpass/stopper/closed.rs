#[cfg(test)]
mod closed_tests {
    use super::*;

    fn gaps(fen: &str) -> Result<i16, &'static str> {
        let b = Board::from_fen(fen)?;
        let direct = evaluate(&b);
        assert_eq!(Evaluator::default().evaluate(&b), direct);
        Ok(coefficients(&b).0[SHIELD_GAP])
    }

    #[test]
    fn locked_rook_files_count_as_shelter() -> Result<(), &'static str> {
        // From the defender's perspective, h4 blocks h5 while the h8 rook bears down.
        let shut = gaps("k2q3r/8/8/7p/7P/8/5PP1/6K1 w - - 0 1")?;
        let open = gaps("k2q3r/8/8/7p/8/8/5PP1/6K1 w - - 0 1")?;
        assert_eq!(open - shut, 2, "missed closed shelter");
        let black = gaps("6k1/5pp1/8/7p/7P/8/8/K2Q3R b - - 0 1")?;
        assert_eq!(black, -shut);
        let left = gaps("r3q2k/8/8/p7/P7/8/1PP5/1K6 w - - 0 1")?;
        assert_eq!(left, shut);
        Ok(())
    }

    #[test]
    fn isolated_or_unbacked_pawn_gets_no_credit() -> Result<(), &'static str> {
        let bare = gaps("k2q3r/8/8/8/7P/8/5PP1/6K1 w - - 0 1")?;
        for fen in [
            "k2q2r1/8/8/7p/7P/8/5PP1/6K1 w - - 0 1",
            "k2q3r/7n/8/7p/7P/8/5PP1/6K1 w - - 0 1",
            "k6r/8/8/7p/7P/8/5PP1/6K1 w - - 0 1",
        ] {
            assert_eq!(gaps(fen)?, bare);
        }
        Ok(())
    }
}
