//! A pawn driven two ranks away from its king may be a sacrifice target.
//! Search the capture one ply deeper. Never apply a static score penalty.
use super::{Board, Candidate, B, K, N, P, Q};

#[derive(Clone, Copy, Default)]
pub(super) struct Cover(u64);

impl Cover {
    #[inline]
    pub(super) fn new(b: &Board) -> Self {
        let us = &b.pieces[b.side];
        // A king on b, c or g of its back rank. Normalize to White.
        let king = us[K] >> (56 * b.side) & 0x46;
        if king == 0 || b.pieces[1 - b.side][Q] == 0 || b.in_check() {
            return Self(0);
        }
        let pawn = king << (8 + 40 * b.side);
        let through = king << (16 + 24 * b.side);
        let landing = king << (24 + 8 * b.side);
        // Spend the extra ply only on the first breach of an intact shield.
        // The accepted king files have a neighbor on both sides.
        let shield = (pawn >> 1) | pawn | (pawn << 1);
        if shield & us[P] != shield || (through | landing) & b.occupied() != 0 {
            return Self(0);
        }
        Self(landing)
    }

    #[inline(always)]
    pub(super) fn sacrifice(self, b: &Board, candidate: Candidate) -> bool {
        // At ply one only the original two-step can have put a pawn here.
        // The root destination and the intervening square were both empty.
        let mv = candidate.mv();
        candidate.losing()
            && matches!(mv.kind, N | B)
            && self.0 & b.pieces[1 - b.side][P] & (1u64 << mv.to) != 0
    }
}
