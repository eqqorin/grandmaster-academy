//! Central space during the opening. A pawn pair can advance with tempo
//! against a developing knight while the other pawn protects it.
use super::{Board, Move, B, N, P, Q, R};
use crate::attacks::PAWNS;

const FOURTH: u64 = 0x18 << 24;
const FIFTH: u64 = FOURTH << 8;
const CENTER: u64 = FOURTH | FIFTH;
const ADVANCED: [u64; 2] = [FIFTH, FOURTH];

#[inline(always)]
const fn pair(pawns: u64) -> bool {
    // Fold ranks four and five onto rank four. Doubled pawns on the
    // same file count just once when deciding whether this is a pair.
    (pawns | (pawns >> 8)) & FOURTH == FOURTH
}

pub(super) fn applies(root: &Board) -> bool {
    root.rights != 0
        && root.occupied().count_ones() >= 28
        && (0..2).any(|c| pair(root.pieces[c][P]))
        && root.pieces.iter().enumerate().all(|(c, us)| {
            us[Q] != 0 && us[R].count_ones() == 2 && (us[B] | us[N]) & (0xff << (56 * c)) != 0
        })
}

#[inline(always)]
fn space(b: &Board, c: usize) -> i32 {
    let us = &b.pieces[c];
    let central = us[P] & CENTER;
    let advanced = central & ADVANCED[c];
    let base = central.count_ones() as i32 * 12 + advanced.count_ones() as i32 * 12;
    base + 20 * i32::from(pair(central))
}

#[inline(always)]
pub(super) fn adjustment(b: &Board) -> i32 {
    if b.pieces[0][Q] == 0 || b.pieces[1][Q] == 0 {
        return 0;
    }
    space(b, b.side) - space(b, 1 - b.side)
}

/// A second pawn on the same wing can help box a bishop in. The mask
/// index selects files a/b for queenside pushes and g/h for kingside
/// pushes. This is a depth hint, not proof that the bishop is trapped.
#[inline(always)]
pub(super) fn chase(b: &Board, mv: Move) -> bool {
    const FLANKS: [u64; 2] = [0x0000_0003_0300_0000, 0x0000_00c0_c000_0000];
    mv.kind == P
        && b.pieces[b.side][P] & FLANKS[(mv.to >> 2) & 1] & !(1 << mv.from) != 0
        && PAWNS[b.side][mv.to] & b.pieces[1 - b.side][B] != 0
}

#[inline(always)]
pub(super) fn pawn_tempo(b: &Board, mv: Move) -> bool {
    let them = &b.pieces[1 - b.side];
    mv.kind == P && (1 << mv.to) & CENTER != 0 && PAWNS[b.side][mv.to] & (them[N] | them[B]) != 0
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn pair_needs_both_files_and_the_correct_ranks() {
        for a in 0..64 {
            for b in 0..64 {
                let d = |sq| matches!(sq, 27 | 35);
                let e = |sq| matches!(sq, 28 | 36);
                assert_eq!(pair((1 << a) | (1 << b)), (d(a) && e(b)) || (e(a) && d(b)));
            }
        }
    }

    #[test]
    fn space_is_color_relative_and_requires_queens() -> Result<(), &'static str> {
        for (fen, cp) in [
            (
                "r1bqkbnr/ppp1pppp/2n5/3p4/3PP3/2N5/PPP2PPP/R1BQKBNR b KQkq - 1 3",
                -32,
            ),
            (
                "r1bqkbnr/ppp2ppp/2n5/3pp3/3P4/2N5/PPP1PPPP/R1BQKBNR w KQkq - 1 3",
                -32,
            ),
            (
                "r2qkbnr/ppp1pppp/2n5/3pPb2/3P4/5N2/PPP2PPP/RNBQKB1R b KQkq - 2 4",
                -44,
            ),
            (
                "r2qkbnr/ppp1pppp/2n5/3pPb2/3P4/5N2/PPP2PPP/RNBQKB1R w KQkq - 2 4",
                44,
            ),
        ] {
            let b = Board::from_fen(fen)?;
            assert!(applies(&b));
            assert_eq!(adjustment(&b), cp);
        }
        let no_queen =
            Board::from_fen("r1b1kbnr/ppp1pppp/2n5/3p4/3PP3/2N5/PPP2PPP/R1BQKBNR b KQkq - 1 3")?;
        assert!(!applies(&no_queen));
        assert_eq!(adjustment(&no_queen), 0);
        Ok(())
    }

    #[test]
    fn exclude_ending_and_noncentral_roots() -> Result<(), &'static str> {
        for fen in [
            "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1",
            "r1bqkbnr/ppp1pppp/2n5/3p4/3PP3/2N5/PPP2PPP/R1BQKBNR w - - 1 3",
            "r2qkbnr/8/8/8/3PP3/8/8/RNBQK2R w KQkq - 0 1",
            "r2qk2r/ppp1pppp/2nbbn2/3p4/3PP3/2N5/PPP2PPP/R1BQKBNR b KQkq - 1 3",
        ] {
            assert!(!applies(&Board::from_fen(fen)?), "{fen}");
        }
        Ok(())
    }

    #[test]
    fn both_colors_can_attack_a_minor_with_a_push() -> Result<(), &'static str> {
        for (fen, token, expected) in [
            ("4k3/8/5n2/8/4P3/8/8/4K3 w - - 0 1", "e4e5", true),
            ("4k3/8/8/3p4/8/2B5/8/4K3 b - - 0 1", "d5d4", true),
            ("4k3/8/5r2/8/4P3/8/8/4K3 w - - 0 1", "e4e5", false),
            ("k7/8/5N2/8/4P3/8/8/4K3 w - - 0 1", "e4e5", false),
            ("4k3/8/1b6/8/2P5/8/8/4K3 w - - 0 1", "c4c5", false),
            ("k7/8/5n2/8/4R3/8/8/K7 w - - 0 1", "e4e5", false),
        ] {
            let mut b = Board::from_fen(fen)?;
            let mut chosen = None;
            b.legal_moves(|mv| {
                if mv.matches_uci(token) {
                    chosen = Some(mv);
                }
            });
            let mv = chosen.ok_or("expected legal move")?;
            assert_eq!(pawn_tempo(&b, mv), expected, "{fen}");
        }
        Ok(())
    }
    #[test]
    fn a_bishop_chase_needs_a_second_pawn_on_the_same_wing() -> Result<(), &'static str> {
        for (fen, token, expected) in [
            ("4k3/8/8/5b2/7P/8/6P1/4K3 w - - 0 1", "g2g4", true),
            ("4k3/8/8/5b2/P7/8/6P1/4K3 w - - 0 1", "g2g4", false),
            ("4k3/8/8/5n2/7P/8/6P1/4K3 w - - 0 1", "g2g4", false),
            ("4k3/8/5b2/8/6P1/8/8/4K3 w - - 0 1", "g4g5", false),
            ("4k3/1p6/8/p7/2B5/8/8/4K3 b - - 0 1", "b7b5", true),
            ("4k3/1p6/8/7p/2B5/8/8/4K3 b - - 0 1", "b7b5", false),
        ] {
            let mut b = Board::from_fen(fen)?;
            let mut chosen = None;
            b.legal_moves(|mv| {
                if mv.matches_uci(token) {
                    chosen = Some(mv);
                }
            });
            assert_eq!(
                chase(&b, chosen.ok_or("expected legal move")?),
                expected,
                "{fen}"
            );
        }
        Ok(())
    }
}
