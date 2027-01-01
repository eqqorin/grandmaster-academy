#[cfg(test)]
mod memo_tests {
    use super::*;
    use crate::search::{Search, Table};

    fn fresh() -> Search<'static> {
        Search::new(Vec::new(), f64::INFINITY, 100_000, None, Table::new())
    }

    #[test]
    fn score_is_reused_inside_one_search() -> Result<(), &'static str> {
        let b = Board::from_fen("rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1")?;
        let mut state = fresh();
        let expected = direct(&mut Evaluator::default(), &b);
        assert_eq!(state.scores.lookup(b.key), None);
        assert_eq!(state.evaluate(&b), expected);
        assert_eq!(state.scores.lookup(b.key), Some(expected), "static evaluation was not saved");
        // Mark this entry to distinguish a hit from a repeat evaluation.
        state.scores.insert(b.key, expected + 1);
        assert_eq!(state.evaluate(&b), expected + 1);
        assert_eq!(fresh().scores.lookup(b.key), None);
        Ok(())
    }

    #[test]
    fn empty_zero_key_and_slot_replacement() {
        let mut scores = Scores::default();
        assert!(std::mem::size_of::<Entry>() <= 16);
        assert_eq!(scores.lookup(0), None);
        scores.insert(0, -325);
        let alias = SLOTS as u64;
        assert_eq!(scores.lookup(alias), None);
        assert_eq!(scores.lookup(0), Some(-325));
        scores.insert(alias, 901);
        assert_eq!(scores.lookup(0), None);
        assert_eq!(scores.lookup(alias), Some(901));
    }

    #[test]
    fn turn_and_clock() -> Result<(), &'static str> {
        let mut state = fresh();
        let mut raw = Evaluator::default();
        let a = Board::from_fen("r3k2r/ppp2ppp/8/8/3P4/8/PPP2PPP/R3K2R w KQkq - 3 18")?;
        let b = Board::from_fen("r3k2r/ppp2ppp/8/8/3P4/8/PPP2PPP/R3K2R b KQkq - 3 18")?;
        let c = Board::from_fen("r3k2r/ppp2ppp/8/8/3P4/8/PPP2PPP/R3K2R w KQkq - 84 37")?;
        assert_ne!(a.key, b.key);
        assert_eq!(a.key, c.key);
        for board in [&a, &c, &b, &a] {
            let wanted = direct(&mut raw, board);
            assert_eq!(state.evaluate(board), wanted);
        }
        Ok(())
    }
}
