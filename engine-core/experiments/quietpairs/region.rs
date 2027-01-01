// Match the minimum material of the sampled quiet children.
#[inline(always)]
fn pair_region(b: &Board) -> bool {
    let both = |i: usize| b.pieces[0][i] | b.pieces[1][i];
    both(P).count_ones() >= 6
        && (both(N) | both(B)).count_ones() + 2 * both(R).count_ones() + 4 * both(Q).count_ones() >= 6
}

#[cfg(test)]
mod pair_region_tests {
    use super::*;

    #[test]
    fn carry_pawn_cache_across_phase_boundary() -> Result<(), &'static str> {
        let inside = Board::from_fen("3rk3/ppp5/8/8/4P3/8/PP6/3QK3 w - - 0 1")?;
        let outside = Board::from_fen("2b1k3/ppp5/8/8/4P3/8/PP6/3QK3 w - - 0 1")?;
        let fewer = Board::from_fen("3rk3/ppp5/8/8/4P3/8/P7/3QK3 w - - 0 1")?;
        assert_eq!(inside.pawn_key, outside.pawn_key);
        assert!(pair_region(&inside));
        assert!(!pair_region(&outside));
        assert!(!pair_region(&fewer));
        let mut shared = Evaluator::default();
        for b in [&inside, &outside, &inside, &fewer, &outside, &inside] {
            assert_eq!(shared.search_score(b), Evaluator::default().search_score(b));
            assert_eq!(shared.evaluate(b), evaluate(b));
        }
        Ok(())
    }
}
