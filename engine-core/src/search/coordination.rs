//! Search a quiet escape from a queen fork through the reply and follow-up.
//! This is a depth hint only. It cannot by itself prove that a piece is safe.
use super::{Board, Move, B, K, N, Q, R};
use crate::movegen::{attacks, pop};

#[inline]
fn unattacked_by_mover(b: &Board, sq: usize) -> bool {
    b.attackers_to(sq).into_iter().all(|mask| mask == 0)
}

/// Keep targets from a single queen together, even after a promotion.
pub(super) fn fork(b: &Board) -> u64 {
    let us = &b.pieces[b.side];
    let targets = us[B] | us[N] | us[R];
    let mut queens = b.pieces[1 - b.side][Q];
    while queens != 0 {
        let mut hit = attacks(Q, pop(&mut queens), b.occupied()) & targets;
        if hit.count_ones() < 2 {
            continue;
        }
        let mut loose = 0u64;
        while hit != 0 {
            let sq = pop(&mut hit);
            if unattacked_by_mover(b, sq) {
                loose |= 1 << sq;
            }
        }
        if loose.count_ones() >= 2 {
            return loose;
        }
    }
    0
}

/// Called after making a legal quiet move. The opponent is now on move.
/// Recompute attacks with the origin vacant so an x-ray is visible.
#[inline]
pub(super) fn rescue(child: &Board, mv: Move, forked: u64) -> bool {
    let from = 1u64 << mv.from;
    forked & from != 0
        && attacks(mv.kind, mv.to, child.occupied()) & (forked ^ from) != 0
        && unattacked_by_mover(child, mv.to)
}

/// Only favor shelter over active counterplay when the non-pawn pieces
/// outweigh a lone queen. A rook and bishop alone still need active defense.
#[inline]
pub(super) fn defending_side(b: &Board) -> Option<usize> {
    let [white, black] = &b.pieces;
    if (white[Q] | black[Q]).count_ones() != 1 {
        return None;
    }
    let side = usize::from(white[Q] != 0);
    let us = &b.pieces[side];
    let them = &b.pieces[1 - side];
    let material = 5 * us[R].count_ones() + 3 * (us[B] | us[N]).count_ones();
    (them[B] | them[N] | them[R] == 0 && material > 9).then_some(side)
}

/// Low material normally reduces king danger in the tapered evaluator.
/// A lone queen can still attack on several axes and force perpetual checks.
#[inline]
pub(super) fn king_pressure(b: &Board, defender: usize) -> i32 {
    let us = &b.pieces[defender];
    let queens = b.pieces[1 - defender][Q];
    if queens.count_ones() != 1 || us[Q] != 0 {
        return 0;
    }
    let ring = attacks(K, us[K].trailing_zeros() as usize, 0);
    let controlled = attacks(Q, queens.trailing_zeros() as usize, b.occupied()) & ring;
    let cp = 24 * controlled.count_ones() as i32;
    if b.side == defender {
        -cp
    } else {
        cp
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    const POS: &str = "8/2N2k1p/2p5/2B1qp2/8/6RP/5PPK/8 w - - 4 46";

    #[test]
    fn queen_pressure_counts_first_blockers_for_either_color() -> Result<(), &'static str> {
        for (fen, defender, cp) in [
            (POS, Some(0), -24),
            ("8/7p/8/2BK4/8/1k5P/3R1PP1/q7 w - - 0 47", None, 0),
            ("8/7p/8/2BK4/8/1k5P/3NNPP1/q7 w - - 0 47", None, 0),
            ("8/7p/8/2RK4/8/1k5P/3R1PP1/q7 w - - 0 47", Some(0), -48),
            ("8/5ppk/6rp/8/2b1QP2/2P5/2n2K1P/8 b - - 4 46", Some(1), -24),
            ("8/2N2k1p/2p5/2B1qp2/8/6RP/5PPK/8 b - - 4 46", Some(0), 24),
            ("8/2N2k1p/2p5/2B1qp2/5P2/6RP/6PK/8 w - - 4 46", Some(0), 0),
            ("8/2N2k1p/2p5/2B1qp2/8/6RP/5PPK/1r6 w - - 4 46", None, 0),
            ("8/2N2k1p/2p5/4qp2/8/7P/5PPK/8 w - - 4 46", None, 0),
            ("8/2N2k1p/2p5/2B1qp2/8/6RP/5PPK/Q7 w - - 4 46", None, 0),
        ] {
            let b = Board::from_fen(fen)?;
            assert_eq!(defending_side(&b), defender, "{fen}");
            if let Some(side) = defender {
                assert_eq!(king_pressure(&b, side), cp, "{fen}");
            }
        }
        let exchanged = Board::from_fen("8/2N2k1p/2p5/2B2p2/8/6RP/5PPK/8 w - - 4 46")?;
        assert_eq!(king_pressure(&exchanged, 0), 0);
        Ok(())
    }

    #[test]
    fn two_escapes_get_a_full_reply_and_follow_up() -> Result<(), &'static str> {
        let mut b = Board::from_fen(POS)?;
        let forked = fork(&b);
        assert_eq!(forked, (1 << 50) | (1 << 34));
        let mut found = 0;
        let mut copy = b;
        b.legal_moves(|mv| {
            if (copy.occupied() & (1 << mv.to)) == 0 {
                let undo = copy.make_move(mv);
                if rescue(&copy, mv, forked) {
                    assert!(mv.matches_uci("c7a6") || mv.matches_uci("c5b6"));
                    found += 1;
                }
                copy.unmake_move(undo);
            }
        });
        assert_eq!(found, 2);
        assert_eq!(b, copy);
        Ok(())
    }

    #[test]
    fn no_pair_from_defended_blocked_or_unrelated_targets() -> Result<(), &'static str> {
        for fen in [
            "8/2N2k1p/2p5/2B1qp2/1P6/6RP/5PPK/8 w - - 4 46",
            "8/2N2k1p/2p5/2BPqp2/8/6RP/5PPK/8 w - - 4 46",
            "6k1/8/8/2N3B1/8/2q3q1/8/K7 w - - 0 1",
        ] {
            assert_eq!(fork(&Board::from_fen(fen)?), 0, "{fen}");
        }
        Ok(())
    }
}
