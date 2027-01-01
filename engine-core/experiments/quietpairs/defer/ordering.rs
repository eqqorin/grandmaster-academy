#[inline]
fn candidate_at(moves: &mut [Candidate], i: usize, first: Option<Candidate>) -> Candidate {
    if let Some(item) = first {
        if i == 0 {
            return item;
        }
        if i == 1 {
            moves.sort_unstable_by_key(|m| -m.priority);
        }
    }
    moves[i]
}

#[cfg(test)]
mod defer_tests {
    use super::*;

    #[test]
    fn unique_first_needs_no_initial_sort() {
        for length in [0, 1, 11, 12, 19, 20, 21, 32, 67, 218] {
            let mut list = Vec::with_capacity(length);
            for i in 0..length {
                list.push(Candidate {
                    mv: Move { from: i / 64, to: i % 64, kind: N, promote: 0 },
                    quiet: true, losing: false, priority: (i % 4) as i32,
                });
            }
            for k in 0..length {
                let mut test = list.clone();
                test[k].priority = 910_000;
                let mut expected = test.clone();
                expected.sort_unstable_by_key(|m| -m.priority);
                let first = deferred(&test);
                assert_eq!(first.is_some(), length >= 12, "unexpected eager sort");
                if first.is_none() {
                    test.sort_unstable_by_key(|m| -m.priority);
                } else {
                    assert_eq!(candidate_at(&mut test, 0, first).mv.code(), list[k].mv.code());
                    assert_eq!(test[k].mv.code(), list[k].mv.code());
                }
                for (i, want) in expected.iter().enumerate() {
                    assert_eq!(candidate_at(&mut test, i, first).mv.code(), want.mv.code());
                }
                if length >= 12 {
                    test[1].priority = test[0].priority;
                    assert!(deferred(&test).is_none());
                }
            }
            assert!(deferred(&list).is_none());
        }
    }
}
