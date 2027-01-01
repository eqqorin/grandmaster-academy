//! Filter impossible check evasions after ordering. Keeping sort input
//! unchanged preserves the order of equal-scoring moves and search results.
use super::*;

impl Board {
    /// With no current check, a non-king move can only uncover an
    /// attack on the original king square by vacating a slider ray.
    /// En passant removes a second piece, so keep every test on EP plies.
    #[inline]
    pub(crate) fn possible_pins(&self, checked: bool) -> u64 {
        if checked || self.ep.is_some() {
            return u64::MAX;
        }
        let sq = self.pieces[self.side][K].trailing_zeros() as usize;
        !OFF_RAYS[sq]
    }

    /// Non-king replies must take the attacker or interpose on its ray.
    /// Always retain potential en passant captures for the full legality
    /// check, since their landing square differs from the captured pawn.
    #[inline]
    pub(crate) fn evasion_targets(&self) -> u64 {
        let king = self.pieces[self.side][K].trailing_zeros() as usize;
        let enemy = &self.pieces[1 - self.side];
        let occ = self.occ[0] | self.occ[1];
        let sliders = slides(king, occ, 0..4) & (enemy[R] | enemy[Q])
            | slides(king, occ, 4..8) & (enemy[B] | enemy[Q]);
        let checks = sliders
            | (PAWNS[self.side][king] & enemy[P])
            | (KNIGHTS[king] & enemy[N])
            | (KINGS[king] & enemy[K]);
        let ep = self.ep.map_or(0, |sq| 1u64 << sq);
        if !checks.is_power_of_two() {
            return ep;
        }
        if sliders != 0 {
            let source = sliders.trailing_zeros() as usize;
            for ray in &RAYS {
                if ray[king] & sliders != 0 {
                    return (ray[king] ^ ray[source]) | ep;
                }
            }
        }
        checks | ep
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn fast_legality_matches_make_and_test() -> Result<(), &'static str> {
        fn walk(b: &Board, depth: u8, skipped: &mut usize) {
            let risk = b.possible_pins(b.in_check());
            b.pseudo_moves(|mv| {
                let mut child = *b;
                let _ = child.make_move(mv);
                let illegal = child.checked(b.side);
                if mv.kind != K && risk & (1 << mv.from) == 0 {
                    assert!(!illegal, "{} {}", b.to_fen(), mv.uci());
                    *skipped += 1;
                }
                if !illegal && depth != 0 {
                    walk(&child, depth - 1, skipped);
                }
            });
        }
        let mut skipped = 0;
        for fen in [
            "r3k2r/p1ppqpb1/bn2pnp1/3PN3/1p2P3/2N2Q1p/PPPBBPPP/R3K2R w KQkq -",
            "k3r3/8/8/3pP3/8/8/8/4K3 w - d6",
            "4k3/8/8/r4pPK/8/8/8/8 w - f6",
            "2K5/1P6/b7/8/8/8/8/3k4 w - -",
        ] {
            walk(&Board::from_fen(fen)?, 2, &mut skipped);
        }
        assert!(skipped > 10000);
        Ok(())
    }

    #[test]
    fn check_targets_include_every_legal_evasion() -> Result<(), &'static str> {
        fn verify(b: &mut Board, depth: u8) -> usize {
            let checked = b.in_check();
            let mask = if checked {
                b.evasion_targets()
            } else {
                u64::MAX
            };
            let mut count = usize::from(checked);
            b.children(|mv, child| {
                assert!(mv.kind == K || mask & (1 << mv.to) != 0, "{}", mv.uci());
                if depth > 0 {
                    count += verify(child, depth - 1);
                }
            });
            count
        }
        let ep = Board::from_fen("7k/8/8/3pP3/4K3/8/8/8 w - d6")?;
        assert!(ep.in_check());
        assert_ne!(ep.evasion_targets() & (1 << 43), 0);
        let double = Board::from_fen("4r2k/8/8/8/1b6/8/8/4K3 w - -")?;
        assert_eq!(double.evasion_targets(), 0);
        let mut count = 0;
        for fen in [
            "r3k2r/p1ppqpb1/bn2pnp1/3PN3/1p2P3/2N2Q1p/PPPBBPPP/R3K2R w KQkq -",
            "r3k2r/8/8/8/8/8/8/R3K2R b KQkq -",
            "r6K/1P6/8/8/8/8/7k/8 w - -",
            "4k3/8/8/8/4P3/5n2/6B1/4K3 w - -",
            "7k/8/8/3pP3/4K3/8/8/8 w - d6",
        ] {
            count += verify(&mut Board::from_fen(fen)?, 3);
        }
        assert!(count > 100);
        Ok(())
    }
}
