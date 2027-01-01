//! A quiet knight can threaten a capture with check on its next turn.
//! Keep these threats at normal depth when a queen is still on the board.
//! Search verifies the tactic. The mask alone cannot establish legality.
use super::*;
use crate::movegen::attacks;

pub(super) const PRIORITY: i32 = 305_000;

#[inline]
pub(super) fn forcing(b: &Board, mv: Move) -> bool {
    if mv.kind != N || b.pieces[b.side][Q] == 0 {
        return false;
    }
    let enemy = &b.pieces[1 - b.side];
    let king = enemy[K].trailing_zeros() as usize;
    let targets = attacks(N, king, 0) & b.occ[1 - b.side];
    if attacks(N, mv.to, 0) & targets == 0 {
        return false;
    }
    let front = if b.side == 0 { enemy[P] >> 8 } else { enemy[P] << 8 };
    let danger = ((front & 0xfefe_fefe_fefe_fefe) >> 1) | ((front & 0x7f7f_7f7f_7f7f) << 1);
    danger & (1u64 << mv.to) == 0
}
