#[cfg(test)]
mod pawnnet_tests {
    use super::*;

    const A: &str = "r2q2k1/1p3ppp/3p4/2p5/4P3/P2P4/5PPP/R2Q1K2 w - - 0 21";
    const FLIP: &str = "r2q1k2/5ppp/p2p4/4p3/2P5/3P4/1P3PPP/R2Q2K1 b - - 0 21";
    const FILES: &str = "1k2q2r/ppp3p1/4p3/5p2/3P4/4P2P/PPP5/2K1Q2R w - - 0 21";
    const MOVE: &str = "r2q2k1/1p3ppp/3p4/2p5/4P3/P2P4/5PPP/R2QK3 w - - 0 21";

    #[test]
    fn perspectives() -> Result<(), &'static str> {
        let a = Board::from_fen(A)?;
        let b = Board::from_fen(FLIP)?;
        let c = Board::from_fen(FILES)?;
        let x = network::forward(&a);
        assert_eq!(x, -network::forward(&b));
        assert_eq!(x, network::forward(&c));
        assert!(x.abs() <= 60);
        Ok(())
    }

    #[test]
    fn refresh_kings_and_keep_diagnostics_classical() -> Result<(), &'static str> {
        let a = Board::from_fen(A)?;
        let b = Board::from_fen(MOVE)?;
        assert_eq!(a.pawn_key, b.pawn_key);
        let mut e = Evaluator::default();
        for board in [&a, &b, &a, &a] {
            assert_eq!(e.evaluate(board), evaluate(board));
            let value = e.search_score(board);
            let entry = &e.cache[board.pawn_key as usize & (SLOTS - 1)];
            assert_eq!(entry.kings, network::kings(board));
            assert_eq!(i32::from(entry.correction), network::forward(board));
            assert_eq!(value, Evaluator::default().search_score(board));
        }
        Ok(())
    }

    #[test]
    fn no_endgame_extrapolation() -> Result<(), &'static str> {
        let few = Board::from_fen("r2q2k1/5ppp/8/8/8/8/5PP1/R2Q1K2 w - - 0 21")?;
        let pawns = Board::from_fen("6k1/5ppp/8/8/8/8/5PPP/5K2 w - - 0 21")?;
        let mut e = Evaluator::default();
        for board in [&few, &pawns] {
            e.search_score(board);
            let entry = &e.cache[board.pawn_key as usize & (SLOTS - 1)];
            assert_eq!(entry.kings, [0; 2]);
        }
        Ok(())
    }
}
