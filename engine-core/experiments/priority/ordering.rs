#[cfg(test)]
mod prior_tests {
    use super::*;

    fn state() -> Search<'static> {
        Search::new(Vec::new(), f64::INFINITY, 100_000, None, Table::new())
    }

    fn priority(s: &mut Search<'_>, b: &Board, ply: usize, hash: u16, token: &str) -> Result<(Move, i32), &'static str> {
        s.order(b, ply, hash, false);
        s.frames[ply].moves.iter().find(|item| item.mv.uci() == token)
            .map(|item| (item.mv, item.priority)).ok_or("candidate missing")
    }

    #[test]
    fn ordinary_history_uses_learned_order_only_through_three() -> Result<(), &'static str> {
        let b = Board::from_fen("rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1")?;
        let mut s = state();
        let (mv, _) = priority(&mut s, &b, 4, 0, "g1f3")?;
        let weight = crate::escapes::Escapes::collect(&b).prior(&b, mv);
        assert_ne!(weight, 0);
        s.history[0][mv.code() as usize] = -314;
        for ply in [0, 1, 2, 3, 4, 5] {
            let (_, score) = priority(&mut s, &b, ply, 0, "g1f3")?;
            assert_eq!(score, -314 + if ply < 4 { weight } else { 0 }, "history prior absent");
            assert_eq!(s.history[0][mv.code() as usize], -314);
        }
        Ok(())
    }

    #[test]
    fn color_symmetry_and_protected_bands() -> Result<(), &'static str> {
        let mut s = state();
        for (w, b, white, black) in [
            ("rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1",
             "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR b KQkq - 0 1", "g1f3", "g8f6"),
            ("r3k2r/ppp2ppp/8/8/8/8/PPP2PPP/R3K2R w KQkq - 0 1",
             "r3k2r/ppp2ppp/8/8/8/8/PPP2PPP/R3K2R b KQkq - 0 1", "e1c1", "e8c8"),
        ] {
            let a = Board::from_fen(w)?;
            let z = Board::from_fen(b)?;
            let (mv, _) = priority(&mut s, &a, 1, 0, white)?;
            let (reply, _) = priority(&mut s, &z, 1, 0, black)?;
            let first = crate::escapes::Escapes::collect(&a).prior(&a, mv);
            assert!(first.abs() <= 576);
            assert_eq!(first, crate::escapes::Escapes::collect(&z).prior(&z, reply));
            assert_eq!(priority(&mut s, &a, 1, mv.code(), white)?.1, 1_000_000);
            s.frames[1].killers[0] = mv.code();
            assert_eq!(priority(&mut s, &a, 1, 0, white)?.1, 300_000);
        }
        Ok(())
    }

    #[test]
    fn keep_capture_and_promotion_order() -> Result<(), &'static str> {
        let b = Board::from_fen("r3kb1r/pp1qpp1p/4b1p1/3pP3/2P3n1/NQ2B3/PP3PPP/3RKB1R b Kkq - 2 11")?;
        let mut s = state();
        let at = priority(&mut s, &b, 1, 0, "g4e3")?.1;
        assert_eq!(at, priority(&mut s, &b, 4, 0, "g4e3")?.1);
        let end = Board::from_fen("4k3/P7/8/8/8/8/8/4K3 w - - 0 1")?;
        assert_eq!(priority(&mut s, &end, 0, 0, "a7a8q")?.1, 1_100_000);
        Ok(())
    }
}
