//! Per-search classical evaluations only. No search windows or game outcomes.
use super::{lifts, Board, Evaluator};

const SLOTS: usize = 1 << 14;

#[derive(Clone, Copy, Default)]
struct Entry {
    key: u64,
    score: i32,
    valid: bool,
}

pub(super) struct Scores(Box<[Entry]>);

impl Default for Scores {
    fn default() -> Self {
        Self(vec![Entry::default(); SLOTS].into_boxed_slice())
    }
}

#[inline(always)]
fn direct(eval: &mut Evaluator, b: &Board) -> i32 {
    let bonus = 24 * (i32::from(lifts::active(b, b.side))
        - i32::from(lifts::active(b, 1 - b.side)));
    eval.search_score(b) + bonus
}

impl Scores {
    #[inline(always)]
    fn lookup(&self, key: u64) -> Option<i32> {
        let entry = self.0[key as usize & (SLOTS - 1)];
        (entry.valid && entry.key == key).then_some(entry.score)
    }

    #[inline(always)]
    fn insert(&mut self, key: u64, score: i32) {
        self.0[key as usize & (SLOTS - 1)] = Entry { key, score, valid: true };
    }

    #[inline(always)]
    pub(super) fn score(&mut self, eval: &mut Evaluator, b: &Board) -> i32 {
        if let Some(saved) = self.lookup(b.key) {
            return saved;
        }
        let score = direct(eval, b);
        self.insert(b.key, score);
        score
    }
}
