//! Look past a rook pin on the defender's home rank, including a minor
//! piece screened from its king by its own rook. The search verifies
//! legality and the outcome. These masks do not assign a material score.
use super::{Board, Move, B, K, N, Q, R};
use crate::{
    attacks::rank_attacks,
    movegen::{attacks, pop},
};

#[inline(always)]
const fn home(side: usize) -> u64 {
    0xff << (56 * side)
}

/// Restrict this extension to queenless roots with a potential target,
/// a rook and a second attacker. Pure rook endings have their own budget.
#[inline(always)]
pub(super) fn applies(b: &Board) -> bool {
    if b.pieces[0][Q] | b.pieces[1][Q] != 0 {
        return false;
    }
    (0..2).any(|side| {
        let us = &b.pieces[side];
        let them = &b.pieces[1 - side];
        let rank = home(side);
        us[K] & rank != 0 && (us[N] | us[B]) & rank != 0 && them[R] != 0 && them[N] | them[B] != 0
    })
}

#[derive(Default, Clone, Copy)]
pub(super) struct Pressure {
    entries: u64,
    targets: u64,
}

impl Pressure {
    #[inline]
    pub(super) fn new(b: &Board) -> Self {
        let us = &b.pieces[b.side];
        let them = &b.pieces[1 - b.side];
        let rank = home(1 - b.side);
        let minors = rank & (them[N] | them[B]);
        if minors == 0 || them[K] & rank == 0 || us[R] == 0 || us[Q] | them[Q] != 0 {
            return Self::default();
        }
        let king = them[K].trailing_zeros() as usize;
        let occ = b.occupied();
        // A defending rook behind the minor can itself be lost if the
        // minor steps aside. Keep pawns and other pieces as real blockers.
        let mut aligned = minors & rank_attacks(king, occ & !them[R]);
        let mut pressure = Self::default();
        while aligned != 0 {
            let sq = pop(&mut aligned);
            let lower = (1u64 << sq) - 1;
            let outside = if sq < king { lower } else { !lower };
            let ray = rank_attacks(sq, occ) & outside;
            if ray & us[R] != 0 {
                pressure.targets |= 1 << sq;
            } else {
                pressure.entries |= ray & !occ;
            }
        }
        pressure
    }

    /// The caller only passes quiet moves. A rook already on the ray
    /// cannot earn another extension by shuffling along the same rank.
    #[inline(always)]
    pub(super) fn threatens(self, b: &Board, mv: Move) -> bool {
        if mv.kind == R {
            return self.entries & (1 << mv.to) != 0 && mv.from / 8 != mv.to / 8;
        }
        self.targets != 0
            && matches!(mv.kind, N | B)
            && attacks(mv.kind, mv.to, b.occupied() ^ (1 << mv.from)) & self.targets != 0
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn identify_rook_entries_and_follow_ups_on_both_ranks() -> Result<(), &'static str> {
        for (fen, code, expected) in [
            (
                "r5k1/5b1p/1pp5/4Rp2/1P6/2P4P/5PP1/1N4K1 b - - 0 22",
                "a8a1",
                true,
            ),
            (
                "r5k1/5b1p/1pp5/4Rp2/1P6/2P4P/5PP1/1N4K1 b - - 0 22",
                "a8a2",
                false,
            ),
            (
                "1n4k1/5pp1/2p4p/1p6/4rP2/1PP5/5B1P/R5K1 w - - 0 22",
                "a1a8",
                true,
            ),
            (
                "6k1/5b1p/1pp5/5p2/1P6/2P4P/5PP1/rN2R1K1 b - - 2 23",
                "f7a2",
                true,
            ),
            (
                "Rn2r1k1/5pp1/2p4p/1p6/5P2/1PP5/5B1P/6K1 w - - 2 23",
                "f2a7",
                true,
            ),
            (
                "6k1/5b1p/1pp5/5p2/1P6/2P4P/5PP1/rN2R1K1 b - - 2 23",
                "f7c4",
                false,
            ),
            ("4k3/8/8/8/8/8/5n2/rB4K1 b - -", "f2d1", false),
            ("4k3/8/8/3n4/8/8/8/rB4K1 b - -", "d5c3", true),
            ("4k3/8/8/3n4/8/8/8/rB1N2K1 b - -", "d5c3", false),
            ("4k3/8/8/8/3n4/8/8/r1B3K1 b - -", "a1b1", false),
        ] {
            let mut board = Board::from_fen(fen)?;
            assert!(applies(&board));
            let side = Pressure::new(&board);
            let mut actual = None;
            board.legal_moves(|mv| {
                if mv.matches_uci(code) {
                    actual = Some(mv);
                }
            });
            let mv = actual.ok_or(code)?;
            assert_eq!(side.threatens(&board, mv), expected, "{fen} {code}");
        }
        Ok(())
    }

    #[test]
    fn skip_queens_missing_support_and_off_rank_kings() -> Result<(), &'static str> {
        for fen in [
            "4k3/3q4/8/8/3n4/8/8/rB4K1 b - -",
            "4k3/8/8/8/8/8/8/rB4K1 b - -",
            "4k3/8/8/8/3n4/8/6K1/rB6 b - -",
            "4k3/8/8/8/3n4/8/8/1B4K1 b - -",
        ] {
            assert!(!applies(&Board::from_fen(fen)?));
        }
        Ok(())
    }
}
