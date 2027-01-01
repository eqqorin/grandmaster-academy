//! Ordering hints for quiet threats. Never award a static score or assume
//! that a follow-up capture is legal. Search checks the actual replies.
use super::*;
use crate::movegen::attacks;

pub(super) const PRIORITY: i32 = 305_000;

#[inline(always)]
fn pawn_attacks(pawns: u64, side: usize) -> u64 {
    let front = if side == 0 { pawns << 8 } else { pawns >> 8 };
    ((front & 0xfefe_fefe_fefe_fefe) >> 1) | ((front & 0x7f7f_7f7f_7f7f) << 1)
}

#[inline]
pub(super) fn forcing(b: &Board, mv: Move) -> bool {
    let enemy = &b.pieces[1 - b.side];
    let to = 1u64 << mv.to;
    if mv.kind > R || pawn_attacks(enemy[P], 1 - b.side) & to != 0 {
        return false;
    }
    let heavy = enemy[R] | enemy[Q];
    match mv.kind {
        P => pawn_attacks(to, b.side) & (heavy | enemy[N] | enemy[B]) != 0,
        N => {
            let hits = attacks(N, mv.to, 0);
            if hits & heavy != 0 {
                return true;
            }
            // A potential capture with check while the attacking queen remains.
            // Exclude the knight's vacated square and all empty hops.
            let king = enemy[K].trailing_zeros() as usize;
            hits & attacks(N, king, 0) & (enemy[P] | enemy[B] | enemy[N]) != 0
                && b.pieces[b.side][Q] != 0
        }
        B | R => {
            let targets = if mv.kind == B { heavy } else { enemy[Q] };
            if targets == 0 {
                return false;
            }
            let occ = (b.occ[0] | b.occ[1]) & !(1u64 << mv.from);
            attacks(mv.kind, mv.to, occ) & targets != 0
        }
        _ => false,
    }
}
