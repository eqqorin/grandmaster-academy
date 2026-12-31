//! Per-search continuation history for ordinary quiet replies.
//! Index by side to move and both resulting piece/destination pairs.
use super::{reply_context, Move};

const WIDTH: usize = 6 * 64;
const LIMIT: i32 = 8192;

pub(super) struct Continuations(Box<[i16]>);

impl Default for Continuations {
    fn default() -> Self {
        Self(vec![0; 2 * WIDTH * WIDTH].into_boxed_slice())
    }
}

#[inline]
fn adjust(cell: &mut i16, reward: i32) {
    let old = i32::from(*cell);
    let updated = old + reward - old * reward.abs() / LIMIT;
    *cell = updated.clamp(-LIMIT, LIMIT) as i16;
}

impl Continuations {
    #[inline]
    pub(super) fn value(&self, side: usize, previous: Option<usize>, mv: Move) -> i32 {
        previous.map_or(0, |last| {
            i32::from(self.0[(side * WIDTH + last) * WIDTH + reply_context(mv)])
        })
    }

    #[inline]
    pub(super) fn learn(
        &mut self,
        side: usize,
        previous: usize,
        winner: Move,
        earlier: &[(u16, u16)],
        bonus: i32,
    ) {
        let start = (side * WIDTH + previous) * WIDTH;
        let row = &mut self.0[start..start + WIDTH];
        adjust(&mut row[reply_context(winner)], bonus);
        for &(_, code) in earlier {
            adjust(&mut row[usize::from(code)], -(bonus / 2));
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::board::{B, N, P, Q, R};

    fn piece(kind: usize, to: usize) -> Move {
        Move { kind, from: 8, to, promote: 0 }
    }

    #[test]
    fn split_by_side_previous_piece_and_squares() {
        let mut h = Continuations::default();
        let last = reply_context(piece(N, 18));
        let win = piece(B, 26);
        let miss = piece(P, 24);
        let tried = [(miss.code(), reply_context(miss) as u16)];
        h.learn(0, last, win, &tried, 288);
        assert_eq!(h.value(0, Some(last), win), 288);
        assert_eq!(h.value(0, Some(last), miss), -144);
        assert_eq!(h.value(1, Some(last), win), 0);
        assert_eq!(h.value(0, None, win), 0);
        assert_eq!(h.value(0, Some(last + 1), win), 0);
        assert_eq!(h.value(0, Some(reply_context(piece(B, 18))), win), 0);
        assert_eq!(h.value(0, Some(last), piece(N, 26)), 0);
        assert_eq!(h.value(0, Some(last), piece(B, 27)), 0);
        assert_eq!(Continuations::default().value(0, Some(last), win), 0);
    }

    #[test]
    fn repeated_winner_can_be_displaced_and_promotions_remain_distinct() {
        let mut h = Continuations::default();
        let mut promoted = piece(P, 56);
        promoted.from = 48;
        promoted.promote = R;
        let last = reply_context(promoted);
        assert_eq!(last, R * 64 + 56);
        let a = piece(B, 26);
        let b = piece(N, 25);
        for _ in 0..128 {
            h.learn(1, last, a, &[], 2048);
        }
        assert_eq!(h.value(1, Some(last), a), LIMIT);
        promoted.promote = Q;
        assert_eq!(h.value(1, Some(reply_context(promoted)), a), 0);
        for _ in 0..128 {
            h.learn(1, last, b, &[(a.code(), reply_context(a) as u16)], 2048);
        }
        assert_eq!(h.value(1, Some(last), a), -LIMIT);
        assert_eq!(h.value(1, Some(last), b), LIMIT);
    }

    #[test]
    fn ordering_uses_completed_quiets_and_skips_null_searches() {
        use super::super::{Board, Search, Table, MAX_NODES};
        let mut state = Search::new(Vec::new(), f64::INFINITY, MAX_NODES, None, Table::new());
        let b = Board::from_fen("4k3/8/8/8/8/8/4P3/4K3 w - -").expect("test position");
        let last = reply_context(piece(N, 42));
        let win = Move { from: 12, to: 28, kind: P, promote: 0 };
        let earlier = Move { to: 20, ..win };
        state.frames[1].previous = Some(last);
        state.frames[1].quiets.push((earlier.code(), reply_context(earlier) as u16));
        state.cutoff(b.side, 1, win, 3);
        state.frames[1].killers = [0; 2];
        let priority = |state: &mut Search<'_>, after, mv: Move| {
            state.order(&b, 1, 0, false, after);
            state.frames[1].moves.iter()
                .find(|m| m.mv.code() == mv.code()).expect("generated pawn push").priority
        };
        for (mv, change) in [(win, 288), (earlier, -144)] {
            let base = priority(&mut state, None, mv);
            assert_eq!(priority(&mut state, Some(last), mv) - base, change);
        }
        state.null_floor = Some(0);
        state.cutoff(b.side, 1, win, 4);
        assert_eq!(state.continuation.value(0, Some(last), win), 288);
        assert_eq!(state.continuation.value(0, Some(last), earlier), -144);
    }
}
