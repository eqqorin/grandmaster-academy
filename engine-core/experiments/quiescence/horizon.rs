//! Per-search memoization of completed one-centipawn quiescence requests.
//! It cannot evict an entry from the shared, positive-depth table.
use super::*;

const CAPACITY: usize = 1 << 14;
#[derive(Clone, Copy, Default)]
struct Entry {
    key: u64,
    alpha: i16,
    score: i16,
    // Ply plus one. Zero marks an unused entry even when the position hash is zero.
    level: u8,
}

pub(super) struct Horizon(Box<[Entry]>);

impl Default for Horizon {
    fn default() -> Self {
        Self(vec![Entry::default(); CAPACITY].into_boxed_slice())
    }
}

impl Search<'_> {
    #[inline]
    pub(super) fn horizon(
        &mut self,
        b: &mut Board,
        ply: usize,
        alpha: i32,
        beta: i32,
    ) -> Option<i32> {
        // An irreversible move separates future repetitions from earlier game
        // history. The same ply also fixes the mate distance and recursion cap.
        if b.half != 0
            || beta != alpha + 1
            || self.null_floor.is_some()
            || !self.wdl.0.is_empty()
            || cfg!(any(
                feature = "correction-history",
                feature = "fork-frontier"
            ))
        {
            return self.qsearch(b, ply, alpha, beta);
        }
        let slot = b.key as usize & (CAPACITY - 1);
        let entry = self.horizon.0[slot];
        let level = (ply + 1) as u8;
        if entry.level == level && entry.key == b.key && i32::from(entry.alpha) == alpha {
            return Some(i32::from(entry.score));
        }
        let before = self.repetitions;
        let score = self.qsearch(b, ply, alpha, beta)?;
        if self.repetitions == before {
            debug_assert!(score.abs() <= MATE_SCORE);
            self.horizon.0[slot] = Entry {
                key: b.key,
                level,
                alpha: alpha as i16,
                score: score as i16,
            };
        }
        Some(score)
    }
}

#[cfg(all(
    test,
    not(any(feature = "correction-history", feature = "fork-frontier"))
))]
mod tests {
    use super::*;

    fn fresh() -> Search<'static> {
        Search::new(Vec::new(), f64::INFINITY, MAX_NODES, None, Table::new())
    }

    fn fixture() -> Board {
        Board::from_fen("4k3/8/8/3q4/2P5/8/8/4K3 w - - 0 1").expect("capture available")
    }

    #[test]
    fn hit_costs_one_node_and_full_window_reconstructs_line() {
        let mut b = fixture();
        let mut s = fresh();
        s.init_evaluation(&b);
        let result = s.negamax(&mut b, 0, 0, 0, 1);
        assert!(result.is_some_and(|cp| cp > 0));
        assert!(s.nodes > 1);
        let n = s.nodes;
        assert_eq!(s.negamax(&mut b, 0, 0, 0, 1), result);
        assert_eq!(s.nodes, n + 1);
        assert!(s.frames[0].pv.is_empty());
        assert_eq!(s.negamax(&mut b, 0, 0, -INF, INF), result);
        assert_eq!(s.frames[0].pv[0].uci(), "c4d5");
        assert_eq!(b, fixture());
    }

    #[test]
    fn no_reuse_after_alias_window_ply_clock_or_context_change() {
        for variant in 0..6 {
            let mut b = fixture();
            let mut s = fresh();
            let mut entry = Entry {
                key: b.key,
                alpha: 0,
                score: -21000,
                level: 1,
            };
            match variant {
                0 => entry.key ^= CAPACITY as u64,
                1 => entry.alpha = -1,
                2 => entry.level += 1,
                3 => b.half = 1,
                4 => s.null_floor = Some(0),
                _ => {
                    s.wdl.0.insert((b.key ^ 1, 0), 1);
                }
            }
            s.horizon.0[b.key as usize & (CAPACITY - 1)] = entry;
            assert!(s.negamax(&mut b, 0, 0, 0, 1).is_some_and(|cp| cp > 0));
            assert!(s.nodes > 1);
        }
    }

    #[test]
    fn cancellation_and_repetition_cannot_poison_a_retry() {
        let mut b = fixture();
        let mut s = fresh();
        s.limit = 1;
        assert_eq!(s.negamax(&mut b, 0, 0, 0, 1), None);
        assert_eq!(b, fixture());
        let slot = b.key as usize & (CAPACITY - 1);
        assert_eq!(s.horizon.0[slot].level, 0);
        s.limit = MAX_NODES;
        // Artificial history exercises the defensive repeat guard.
        let child = Board::from_fen("4k3/8/8/3P4/8/8/8/4K3 b - - 0 1").expect("after capture");
        s.path.push(child.repetition_key());
        assert_eq!(s.negamax(&mut b, 0, 0, 0, 1), Some(0));
        assert!(s.repetitions > 0);
        assert_eq!(s.horizon.0[slot].level, 0);
        s.path.clear();
        assert!(s.negamax(&mut b, 0, 0, 0, 1).is_some_and(|cp| cp > 0));
        assert_eq!(b, fixture());
    }
}
