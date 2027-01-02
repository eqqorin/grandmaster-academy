#[cfg(test)]
mod raid_tests {
    use super::*;

    const WHITE: &str = "r1b2rk1/p2n1ppp/2pb1n2/1P6/3q4/2N2Q2/1P1N1PPP/R1B1KB1R w KQ - 0 13";

    fn find(b: &mut Board, text: &str) -> Result<Move, &'static str> {
        let mut result = None;
        b.legal_moves(|mv| {
            if mv.uci() == text {
                result = Some(mv);
            }
        });
        result.ok_or("missing test move")
    }

    #[test]
    fn both_colors_at_root() -> Result<(), &'static str> {
        for (fen, token) in [
            (WHITE, "f3c6"),
            ("r1b1kb1r/1p1n1ppp/2n2q2/3Q4/1p6/2PB1N2/P2N1PPP/R1B2RK1 b kq - 0 13", "f6c3"),
        ] {
            let mut b = Board::from_fen(fen)?;
            let mv = find(&mut b, token)?;
            assert!(queen_raid(&b, mv, 0, false), "missing queen raid");
            assert!(!queen_raid(&b, mv, 1, false));
            assert!(!queen_raid(&b, mv, 0, true));
        }
        Ok(())
    }

    #[test]
    fn exclude_quiets_and_unqualified_captures() -> Result<(), &'static str> {
        let mut b = Board::from_fen(WHITE)?;
        for token in ["f3e4", "b5c6"] {
            let mv = find(&mut b, token)?;
            assert!(!queen_raid(&b, mv, 0, false));
        }
        let mut b = Board::from_fen("2b3k1/p2n1ppp/2pb1n2/1P6/3q4/2N2Q2/1P1N1PPP/R1B1KB1R w KQ - 0 13")?;
        let mv = find(&mut b, "f3c6")?;
        assert!(!queen_raid(&b, mv, 0, false));
        Ok(())
    }

    #[test]
    fn interrupts_restore_extension_count_and_position() -> Result<(), &'static str> {
        let mut b = Board::from_fen(WHITE)?;
        let mv = find(&mut b, "f3c6")?;
        let before = b.to_fen();
        for limit in [1, 2, 12, 50, 100] {
            let mut s = Search::new(Vec::new(), f64::INFINITY, limit, None, Table::new());
            s.init_evaluation(&b);
            s.frames[0].killers[0] = mv.code();
            let _ = s.negamax(&mut b, 5, 0, -INF, INF);
            assert_eq!(b.to_fen(), before);
            assert_eq!(s.extensions, 0);
            assert!(s.path.is_empty());
        }
        Ok(())
    }
}
