//! When minor pieces come off during a blockade search, a distant
//! king can leave the remaining pieces tied to an outside passer.
use super::{Board, Move, B, K, N, P};
use crate::movegen::pop;

const ADVANCED: u64 = 0x8181_8100;
const SIXTH: u64 = 0x81 << 16;
const STEP_CP: i32 = 96;

#[inline(always)]
pub(super) fn minors(b: &Board) -> u32 {
    let [white, black] = &b.pieces;
    (white[N] | white[B] | black[N] | black[B]).count_ones()
}

#[inline(always)]
const fn orient(mask: u64, defender: usize) -> u64 {
    if defender == 0 {
        mask
    } else {
        mask.swap_bytes()
    }
}

// Work as if Black were advancing toward rank one. The defender gets
// one move per remaining push, including a possible capture on promotion.
// This is a distance heuristic. Other pieces may still stop the pawn.
#[inline(always)]
fn distant(b: &Board, defender: usize, sq: usize) -> bool {
    let us = &b.pieces[defender];
    let king = orient(us[K], defender).trailing_zeros() as usize;
    let file = sq % 8;
    if (king % 8).abs_diff(file).max(king / 8) <= sq / 8 {
        return false;
    }
    let path = (0x0101_0101_0101_0101u64 << file) & ((1u64 << sq) - 1);
    let adjacent = if file == 0 { path << 1 } else { path >> 1 };
    path & orient(b.occupied(), defender) == 0 && adjacent & orient(us[P], defender) == 0
}

#[inline]
fn danger(b: &Board, defender: usize) -> i32 {
    let mut pawns = orient(b.pieces[1 - defender][P], defender) & ADVANCED;
    let mut score = 0;
    while pawns != 0 {
        let sq = pop(&mut pawns);
        if distant(b, defender, sq) {
            score += STEP_CP * (4 - (sq / 8) as i32);
        }
    }
    score
}

#[inline]
pub(super) fn adjustment(b: &Board, root_minors: u32) -> i32 {
    if minors(b) + 2 > root_minors {
        return 0;
    }
    danger(b, 1 - b.side) - danger(b, b.side)
}

/// Spend one extra move pair on the push to the sixth rank. The caller
/// shares the extension budget with checks and other forcing continuations.
#[inline(always)]
pub(super) fn urgent(child: &Board, mv: Move, root_minors: u32) -> bool {
    if mv.kind != P {
        return false;
    }
    let sq = if child.side == 0 { mv.to } else { mv.to ^ 56 };
    SIXTH & (1 << sq) != 0 && minors(child) + 2 <= root_minors && distant(child, child.side, sq)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn distance_and_blockers_on_both_wings() -> Result<(), &'static str> {
        for (fen, cp) in [
            ("6k1/8/8/p7/8/8/8/6K1 w - - 0 1", 0),
            ("6k1/8/8/8/p7/8/8/6K1 w - - 0 1", -96),
            ("6k1/8/8/8/8/p7/8/6K1 w - - 0 1", -192),
            ("6k1/8/8/8/8/8/p7/6K1 b - - 0 1", 288),
            ("1k6/8/7P/8/8/8/8/1K6 b - - 0 1", -192),
            ("5k2/8/7P/8/8/8/8/1K6 b - - 0 1", 0),
            ("6k1/8/8/8/8/p7/8/2K5 w - - 0 1", 0),
            ("6k1/8/8/8/8/p7/1P6/6K1 w - - 0 1", 0),
            ("6k1/8/8/8/8/p7/8/R5K1 w - - 0 1", 0),
            ("1k6/6p1/7P/8/8/8/8/1K6 b - - 0 1", 0),
            ("6k1/8/8/8/8/1p6/8/6K1 w - - 0 1", 0),
        ] {
            let b = Board::from_fen(fen)?;
            assert_eq!(adjustment(&b, 2), cp, "{fen}");
            assert_eq!(adjustment(&b, 1), 0, "{fen}");
        }
        Ok(())
    }

    #[test]
    fn only_extend_the_clear_push_to_the_sixth_after_two_minors_leave() -> Result<(), &'static str>
    {
        for (fen, code, expected) in [
            ("6k1/8/8/8/p7/8/8/6K1 b - - 0 1", "a4a3", true),
            ("1k6/8/8/7P/8/8/8/1K6 w - - 0 1", "h5h6", true),
            ("6k1/8/8/8/p7/8/8/R5K1 b - - 0 1", "a4a3", false),
            ("6k1/8/8/8/8/p7/8/6K1 b - - 0 1", "a3a2", false),
            ("1k6/8/8/7P/8/8/8/1K6 w - - 0 1", "b1c1", false),
        ] {
            let mut board = Board::from_fen(fen)?;
            let mut found = None;
            board.legal_moves(|mv| {
                if mv.matches_uci(code) {
                    found = Some(mv);
                }
            });
            let mv = found.ok_or("Missing move")?;
            let _ = board.make_move(mv);
            assert!(!urgent(&board, mv, 1));
            assert_eq!(urgent(&board, mv, 2), expected, "{fen}");
        }
        Ok(())
    }
}
