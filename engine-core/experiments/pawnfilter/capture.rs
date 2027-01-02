//! Private capture history for one search. Each cell has a bounded
//! influence within the exchange band. No storage survives the search.
use super::Move;

const SIZE: usize = 2 * 6 * 64 * 5;
const LIMIT: i32 = 4096;
pub(super) struct History([i16; SIZE]);

impl History {
    pub(super) const fn new() -> Self {
        Self([0; SIZE])
    }

    #[inline(always)]
    const fn key(side: usize, mv: Move, victim: usize) -> usize {
        ((side * 6 + mv.kind) * 64 + mv.to) * 5 + victim
    }

    #[inline(always)]
    pub(super) fn priority(&self, side: usize, mv: Move, victim: usize) -> i32 {
        if mv.promote != 0 || victim >= 5 {
            return 0;
        }
        i32::from(self.0[Self::key(side, mv, victim)])
    }

    #[inline]
    pub(super) fn learn(&mut self, side: usize, mv: Move, victim: usize, depth: u8, cut: bool) {
        if mv.promote != 0 || victim >= 5 {
            return;
        }
        let bonus = (32 * i32::from(depth).pow(2)).min(1024);
        let delta = if cut { bonus } else { -bonus / 2 };
        let slot = &mut self.0[Self::key(side, mv, victim)];
        let v = i32::from(*slot);
        *slot = (v + delta - v * delta.abs() / LIMIT) as i16;
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::board::{K, N, P, Q};

    #[test]
    fn bounded_and_specific() {
        let mv = Move { from: 43, to: 60, kind: N, promote: 0 };
        let mut h = History::new();
        for successful in [true, false, true] {
            for _ in 0..300 {
                h.learn(0, mv, Q, 64, successful);
                assert!(h.priority(0, mv, Q).abs() <= LIMIT);
            }
            assert_eq!(h.priority(0, mv, Q).is_positive(), successful);
        }
        assert_eq!(h.priority(1, mv, Q), 0);
        assert_eq!(h.priority(0, mv, P), 0);
        assert_eq!(h.priority(0, Move { kind: K, ..mv }, Q), 0);
        assert_eq!(h.priority(0, Move { to: 63, ..mv }, Q), 0);
        assert_eq!(h.priority(0, Move { from: 45, ..mv }, Q), LIMIT);
        assert_eq!(History::new().priority(0, mv, Q), 0);
        let last = Move { kind: K, to: 63, ..mv };
        h.learn(1, last, Q, 3, false);
        assert!(h.priority(1, last, Q) < 0);
    }

    #[test]
    fn promotion_excluded() {
        let mv = Move { from: 49, to: 56, kind: P, promote: Q };
        let mut h = History::new();
        h.learn(0, mv, Q, 3, true);
        assert_eq!(h.priority(0, Move { promote: 0, ..mv }, Q), 0);
        assert_eq!(h.priority(0, mv, Q), 0);
    }
}
