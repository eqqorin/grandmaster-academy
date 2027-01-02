#[cfg(test)]
mod frontier_checks {
    use super::*;

    fn compare(mut b: Board) {
        let mut expected = [0u16; 256];
        let mut sources = 0u64;
        let mut count = 0usize;
        b.pseudo_moves(|m| {
            if m.promote != 0 || crate::search::victim(&b, m).is_some() {
                if m.kind == P {
                    sources |= 1 << m.from;
                }
                expected[count] = m.code();
                count += 1;
            }
        });
        assert_eq!(b.tactical_pawns(), sources, "wrong pawn source mask");
        let mut actual = 0;
        b.generate(true, |mv| {
            assert_eq!(expected[actual], mv.code());
            actual += 1;
        });
        assert_eq!(actual, count);
        if !b.in_check() && b.proven_move() {
            let mut found = false;
            b.legal_moves(|_| found = true);
            assert!(found, "a witness must be legal");
        }
    }

    #[test]
    fn source_edges_promotions_and_en_passant() -> Result<(), &'static str> {
        for fen in [
            "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1",
            "1r2k1r1/P6P/8/8/8/8/8/4K3 w - - 0 1",
            "4k3/8/8/8/8/8/p6p/1R2K1R1 b - - 0 1",
            "r3k2r/P6P/8/8/8/8/8/4K3 w - - 0 1",
            "4k3/8/8/Pp6/8/8/8/4K3 w - b6 0 1",
            "4k3/8/8/8/6Pp/8/8/4K3 b - g3 0 1",
            "4r1k1/8/8/3pP3/8/8/8/4K3 w - d6 0 1",
            "4k3/8/3P4/7p/8/P7/8/4K3 w - - 0 1",
            "8/8/8/8/4k3/3P4/8/4K3 b - - 0 1",
        ] {
            compare(Board::from_fen(fen)?);
        }
        Ok(())
    }

    #[test]
    fn proof_handles_pins_and_stalemate() -> Result<(), &'static str> {
        for (fen, wanted) in [
            ("7k/5K2/6Q1/8/8/8/8/8 b - - 0 1", false),
            ("4r1k1/8/8/8/8/8/4P3/4K3 w - - 0 1", true),
            ("4r1k1/8/8/8/8/8/4N3/4K3 w - - 0 1", false),
            ("4k3/8/8/8/8/8/8/1N2K3 w - - 0 1", false),
            ("4k3/8/8/8/8/8/1N6/4K3 w - - 0 1", true),
            ("7k/8/8/8/8/8/3P4/2K5 w - - 0 1", false),
            ("4k3/1r6/8/8/8/8/8/4K3 b - - 0 1", true),
        ] {
            let b = Board::from_fen(fen)?;
            assert!(!b.in_check());
            assert_eq!(b.proven_move(), wanted, "wrong move witness");
            compare(b);
        }
        Ok(())
    }

    fn walk(mut b: Board, depth: u8) -> usize {
        compare(b);
        let mut n = 1;
        if depth > 0 {
            b.children(|_, child| n += walk(*child, depth - 1));
        }
        n
    }

    #[test]
    fn ordered_lists_on_legal_descendants() -> Result<(), &'static str> {
        let mut total = 0usize;
        for (fen, depth) in [
            ("rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1", 4),
            ("r3k2r/p1ppqpb1/bn2pnp1/3PN3/1p2P3/2N2Q1p/PPPBBPPP/R3K2R w KQkq - 0 1", 3),
            ("1r2k1r1/P6P/8/8/8/8/8/4K3 w - - 0 1", 3),
            ("4r1k1/8/8/3pP3/8/8/8/4K3 w - d6 0 1", 4),
        ] {
            total += walk(Board::from_fen(fen)?, depth);
        }
        assert!(total > 300_000);
        eprintln!("ordered tactical lists checked on {total} board visits");
        Ok(())
    }
}
