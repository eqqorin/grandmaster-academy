//! Outside passed pawns in queenless positions with minor pieces.
use super::{Board, B, N, P, Q, R};
use crate::movegen::pop;

const FILE_A: u64 = 0x0101_0101_0101_0101;
const EDGE: u64 = 0x0000_0081_8181_8100;
const WEIGHT: i32 = 48;

/// Normalize the defender to White. A Black pawn on relative ranks
/// four through seven moves toward the low end of the bitboard.
#[inline(always)]
fn defense<const ROOT: bool>(b: &Board, side: usize) -> i32 {
    let us = &b.pieces[side];
    let them = &b.pieces[1 - side];
    if us[R] == 0 || us[Q] | them[Q] != 0 || us[B] | us[N] | them[B] | them[N] == 0 {
        return 0;
    }
    let orient = |mask: u64| if side == 0 { mask } else { mask.swap_bytes() };
    let mut pawns = orient(them[P]) & EDGE;
    let mut value = 0;
    while pawns != 0 {
        let sq = pop(&mut pawns);
        let path = (FILE_A << (sq % 8)) & ((1u64 << sq) - 1);
        let adjacent = if sq % 8 == 0 { path << 1 } else { path >> 1 };
        if orient(us[P]) & adjacent != 0 {
            continue;
        }
        let blockers = orient(b.occupied()) & path;
        if blockers == 0 {
            if ROOT {
                return 1;
            }
            value -= WEIGHT;
        } else if !ROOT && blockers.is_power_of_two() && blockers & orient(us[R]) != 0 {
            value += WEIGHT;
        }
    }
    value
}

#[inline]
pub(super) fn applies(b: &Board) -> bool {
    defense::<true>(b, 0) != 0 || defense::<true>(b, 1) != 0
}

#[inline]
pub(super) fn adjustment(b: &Board) -> i32 {
    defense::<false>(b, b.side) - defense::<false>(b, 1 - b.side)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn mirrored_threats_and_rook_blockades() -> Result<(), &'static str> {
        for (fen, score, active) in [
            ("6k1/8/8/p7/8/4B3/8/4R1K1 w - - 0 1", -48, true),
            ("6k1/8/8/p7/8/4B3/8/4R1K1 b - - 0 1", 48, true),
            ("6k1/8/8/p7/8/4B3/8/R5K1 w - - 0 1", 48, false),
            ("4r1k1/8/4b3/8/7P/8/8/6K1 b - - 0 1", -48, true),
            ("6kr/8/4b3/8/7P/8/8/6K1 b - - 0 1", 48, false),
        ] {
            let board = Board::from_fen(fen)?;
            assert_eq!(applies(&board), active, "{fen}");
            assert_eq!(adjustment(&board), score, "{fen}");
        }
        Ok(())
    }

    #[test]
    fn ignore_early_contested_or_obstructed_pawns() -> Result<(), &'static str> {
        for fen in [
            "6k1/8/p7/8/8/4B3/8/4R1K1 w - - 0 1",
            "6k1/8/8/p7/8/1P2B3/8/R5K1 w - - 0 1",
            "6k1/8/8/p7/8/B7/8/R5K1 w - - 0 1",
            "6k1/8/8/p7/8/B7/8/4R1K1 w - - 0 1",
            "6k1/8/8/p7/8/4B3/8/3QR1K1 w - - 0 1",
            "6k1/8/8/p7/8/8/8/4R1K1 w - - 0 1",
            "6k1/8/8/p7/8/4B3/8/6K1 w - - 0 1",
        ] {
            let board = Board::from_fen(fen)?;
            assert!(!applies(&board), "{fen}");
            assert_eq!(adjustment(&board), 0, "{fen}");
        }
        Ok(())
    }
}
