//! Per-search ordering history. The score never enters evaluation.
use super::{victim, Board, Move};

const SIDE: usize = 6 * 64 * 6;
const LIMIT: i32 = 4096;

pub(super) struct Captures([i16; 2 * SIDE]);

impl Default for Captures {
    fn default() -> Self {
        Self([0; 2 * SIDE])
    }
}

#[inline]
fn index(side: usize, kind: usize, to: usize, target: usize) -> usize {
    side * SIDE + (kind * 64 + to) * 6 + target
}

#[inline]
pub(super) fn key(b: &Board, mv: Move) -> Option<u16> {
    if mv.promote != 0 {
        return None;
    }
    victim(b, mv).map(|v| index(b.side, mv.kind, mv.to, v) as u16)
}

impl Captures {
    #[inline]
    pub(super) fn priority(&self, side: usize, mv: Move, victim: usize) -> i32 {
        if mv.promote != 0 {
            return 0;
        }
        i32::from(self.0[index(side, mv.kind, mv.to, victim)]) / 4
    }

    #[inline]
    fn update(&mut self, k: u16, change: i32) {
        let slot = &mut self.0[usize::from(k)];
        let v = i32::from(*slot);
        *slot = (v + change - v * change.abs() / LIMIT) as i16;
    }

    pub(super) fn reward(&mut self, success: u16, failed: &[u16], depth: u8) {
        let bonus = (40 * i32::from(depth).pow(2)).min(1024);
        self.update(success, bonus);
        // Two pieces of the same type can capture onto the same square.
        // Do not also penalize the rewarded key or count a key twice.
        for (i, &k) in failed.iter().enumerate() {
            if k != success && !failed[..i].contains(&k) {
                self.update(k, -bonus / 2);
            }
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::board::{B, P, Q, R};

    #[test]
    fn credit_is_local_bounded_and_deduplicated() {
        let mut h = Captures::default();
        let win = index(1, B, 12, R) as u16;
        let miss = index(1, Q, 12, R) as u16;
        h.reward(win, &[miss, win, miss], 3);
        assert_eq!(h.0[win as usize], 360);
        assert_eq!(h.0[miss as usize], -180);
        for _ in 0..128 {
            h.reward(win, &[miss], 12);
        }
        assert_eq!(i32::from(h.0[win as usize]), LIMIT);
        assert_eq!(i32::from(h.0[miss as usize]), -LIMIT);
        for k in [index(0, B, 12, R), index(1, B, 13, R), index(1, B, 12, P)] {
            assert_eq!(h.0[k], 0);
        }
    }

    #[test]
    fn en_passant_credits_a_pawn_and_promotions_do_not_train() -> Result<(), &'static str> {
        let mut b = Board::from_fen("7k/8/8/3pP3/8/8/8/1K6 w - d6 0 1")?;
        let mut ep = None;
        b.legal_moves(|mv| {
            if mv.uci() == "e5d6" {
                ep = Some(mv)
            }
        });
        let ep = ep.ok_or("no ep")?;
        assert_eq!(key(&b, ep), Some(index(0, P, 43, P) as u16));
        let mut b = Board::from_fen("2r4k/1P6/8/8/8/8/8/1K6 w - - 0 1")?;
        let mut promotion = None;
        b.legal_moves(|mv| {
            if mv.uci() == "b7c8q" {
                promotion = Some(mv)
            }
        });
        let promotion = promotion.ok_or("no promotion")?;
        assert_eq!(key(&b, promotion), None);
        Ok(())
    }
}
