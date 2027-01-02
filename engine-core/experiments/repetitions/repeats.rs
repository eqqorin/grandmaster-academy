//! Experiment for the search tree only. The caller already excludes
//! positions before a hypothetical null move.
#[inline]
pub(super) fn third(path: &[u64], key: u64) -> bool {
    // One scan on the common miss, no auxiliary storage or path mutation.
    path.iter()
        .position(|&k| k == key)
        .is_some_and(|first| path[first + 1..].contains(&key))
}

#[cfg(test)]
mod tests {
    use super::super::{position, Search, Table, MATE_SCORE, MAX_NODES};
    use super::third;

    #[test]
    fn match_two_prior_keys_only_inside_the_visible_path() {
        let path = [5, 2, 4, 0, 5, 8, 9, 1];
        assert!(!third(&[], 5));
        assert!(!third(&path, 0));
        assert!(third(&path, 5));
        assert!(!third(&path[1..], 5));
        assert!(!third(&path, 6));
    }

    #[test]
    fn repeated_mate_is_live_until_the_third_occurrence() -> Result<(), &'static str> {
        // Qf5 Kg8 Qg6+ Kh8 cycles back to a position with Qg7#.
        // Probe ...Kh8 as one legal evasion in a full-window root iteration.
        let cycle = [
            "7k/8/5KQ1/8/8/8/8/8 w - - 0 1",
            "7k/8/5K2/5Q2/8/8/8/8 b - - 1 1",
            "6k1/8/5K2/5Q2/8/8/8/8 w - - 2 2",
            "6k1/8/5KQ1/8/8/8/8/8 b - - 3 2",
            "7k/8/5KQ1/8/8/8/8/8 w - - 4 3",
            "7k/8/5K2/5Q2/8/8/8/8 b - - 5 3",
            "6k1/8/5K2/5Q2/8/8/8/8 w - - 6 4",
            "6k1/8/5KQ1/8/8/8/8/8 b - - 7 4",
        ];
        for (i, expected) in [(3, 2 - MATE_SCORE), (7, 0)] {
            let (mut b, history, _) = position(cycle[i], &cycle[..i])?;
            let start = b;
            let mut state = Search::new(history, f64::INFINITY, MAX_NODES, None, Table::new());
            state.init_evaluation(&b);
            let lines = state.root_iteration(&mut b, 1).ok_or("interrupted")?;
            let line = lines.iter().find(|r| r.mv.uci() == "g8h8").ok_or("Kh8")?;
            assert_eq!(line.score_cp, expected);
            if i == 3 {
                assert_eq!(line.pv.get(1).ok_or("mate missing")?.uci(), "g6g7");
            }
            assert_eq!(start, b);
            assert_eq!(state.path.len(), i);
        }
        Ok(())
    }
}
