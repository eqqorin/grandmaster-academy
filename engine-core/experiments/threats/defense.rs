//! Offline root verification. Charge every searched child to the caller.
//! Limit the second pass to checking replies. A quiet mate can still slip through.
use super::*;
use crate::movegen::attacks;

const PASS: u64 = 128;

// Chess has at most 218 legal moves in a reachable position. Do not
// truncate arbitrary input silently; abandon verification on overflow.
fn legal(mut b: Board) -> Option<impl Iterator<Item = Move>> {
    let mut moves = [None; 256];
    let mut n = 0;
    b.legal_moves(|m| {
        if let Some(dest) = moves.get_mut(n) {
            *dest = Some(m);
        }
        n += 1;
    });
    (n <= moves.len()).then(|| moves.into_iter().take(n).flatten())
}

fn may_check(b: &Board, m: Move) -> bool {
    if m.promote != 0
        || (m.kind == P && b.ep == Some(m.to))
        || (m.kind == K && m.to.abs_diff(m.from) == 2)
    {
        return true;
    }
    let us = &b.pieces[b.side];
    let k = b.pieces[1 - b.side][K].trailing_zeros() as usize;
    let from = 1u64 << m.from;
    let occ = b.occ[0] | b.occ[1];
    for slider in [R, B] {
        if attacks(slider, k, occ) & from != 0
            && attacks(slider, k, occ ^ from) & (us[slider] | us[Q]) & !from != 0
        {
            return true;
        }
    }
    match m.kind {
        K => false,
        P => (k % 8).abs_diff(m.to % 8) == 1 && k / 8 + b.side == m.to / 8 + (1 - b.side),
        _ => attacks(m.kind, k, occ ^ from) & (1u64 << m.to) != 0,
    }
}

struct Check<'a> {
    past: &'a [u64],
    stop: Option<&'a AtomicBool>,
    deadline: f64,
    end: u64,
    nodes: u64,
}

impl Check<'_> {
    fn stopped(&self) -> bool {
        self.nodes >= self.end
            || self.stop.is_some_and(|s| s.load(Ordering::Relaxed))
            || clock::now() >= self.deadline
    }

    fn play(&mut self, mut b: Board, m: Move) -> Option<Board> {
        if self.stopped() {
            return None;
        }
        self.nodes += 1;
        let _ = b.make_move(m);
        Some(b)
    }

    fn draw(&self, b: &Board) -> bool {
        // No reversible position can recur in fewer than four plies. Only
        // the real history can supply earlier copies on this short path.
        b.half >= 100
            || dead_position(b)
            || (b.half >= 8
                && self
                    .past
                    .iter()
                    .filter(|&&k| k == b.repetition_key())
                    .take(2)
                    .count()
                    == 2)
    }

    fn mate_now(&mut self, b: Board) -> Option<bool> {
        for m in legal(b)? {
            if !may_check(&b, m) {
                continue;
            }
            let mut c = self.play(b, m)?;
            if c.in_check() && first_legal(&mut c).is_none() {
                return Some(true);
            }
        }
        Some(false)
    }

    fn forced_check(&mut self, b: Board) -> Option<bool> {
        'check: for m in legal(b)? {
            if !may_check(&b, m) {
                continue;
            }
            let c = self.play(b, m)?;
            if !c.in_check() {
                continue;
            }
            let mut replies = legal(c)?.peekable();
            if replies.peek().is_none() {
                return Some(true);
            }
            if self.draw(&c) {
                continue;
            }
            for reply in replies {
                let d = self.play(c, reply)?;
                if self.draw(&d) || !self.mate_now(d)? {
                    continue 'check;
                }
            }
            return Some(true);
        }
        Some(false)
    }

    fn choose(&mut self, root: Board, proposal: Move, deep: bool) -> Option<Move> {
        let rest = legal(root)?.filter(|m| m.code() != proposal.code());
        for m in std::iter::once(proposal).chain(rest) {
            let b = self.play(root, m)?;
            if self.draw(&b) {
                return Some(m);
            }
            let unsafe_move = if deep {
                self.forced_check(b)?
            } else {
                self.mate_now(b)?
            };
            if !unsafe_move {
                return Some(m);
            }
        }
        None
    }
}

// Return a legal replacement only after a complete refutation and a
// complete alternative. Never spend extra nodes on shared worker searches.
pub(super) fn verify(s: &mut Search<'_>, root: Board, proposal: Move) -> Move {
    let mut probe = Check {
        past: &s.path,
        stop: s.stop,
        deadline: s.deadline,
        end: s.limit,
        nodes: s.nodes,
    };
    let mut best = proposal;
    for deep in [false, true] {
        probe.end = probe.nodes.saturating_add(PASS).min(s.limit);
        if probe.stopped() {
            break;
        }
        match probe.choose(root, best, deep) {
            Some(m) => best = m,
            None => break,
        }
    }
    s.nodes = probe.nodes;
    best
}
