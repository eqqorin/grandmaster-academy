//! Single-threaded iterative deepening. Each worker request owns its search state.
use crate::{
    board::{B, K, N, P, Q, R},
    eval::evaluate,
    tt::{Flag, TTEntry, Table},
    Board, Move,
};

pub const ENGINE_ID: &str = "gma-engine-v0.2";
pub const MATE_SCORE: i32 = 30_000;
const MAX_PLY: usize = 96;
const MATE_BOUND: i32 = MATE_SCORE - MAX_PLY as i32;
const INF: i32 = MATE_SCORE + 1;
const MAX_DEPTH: u8 = 64;
const MAX_TIME_MS: u32 = 10_000;
const MAX_NODES: u64 = 8_000_000;

#[cfg(target_arch = "wasm32")]
mod clock {
    use wasm_bindgen::prelude::*;
    #[wasm_bindgen]
    extern "C" {
        #[wasm_bindgen(js_namespace = performance, js_name = now)]
        pub fn now() -> f64;
    }
}
#[cfg(not(target_arch = "wasm32"))]
mod clock {
    use std::{sync::OnceLock, time::Instant};
    pub fn now() -> f64 {
        static START: OnceLock<Instant> = OnceLock::new();
        START.get_or_init(Instant::now).elapsed().as_secs_f64() * 1000.0
    }
}

#[derive(Debug)]
pub struct SearchResult {
    pub best_move: Option<String>,
    pub score_cp: Option<i32>,
    pub mate_in: Option<i32>,
    pub pv: Vec<String>,
    pub nodes: u64,
    pub nps: u64,
    pub depth: u8,
    pub engine_id: &'static str,
}

#[derive(Clone, Copy)]
struct Candidate {
    mv: Move,
    priority: i32,
    quiet: bool,
}

#[derive(Default)]
struct Frame {
    moves: Vec<Candidate>,
    pv: Vec<Move>,
    killers: [u16; 2],
}

struct Search {
    table: Table,
    frames: Vec<Frame>,
    history: Box<[[i32; 4096]; 2]>,
    path: Vec<u64>,
    repetitions: u64,
    nodes: u64,
    limit: u64,
    deadline: f64,
}

// Checkmate scores in the TT are measured from the stored node, not the root.
fn relative_mate(score: i32, offset: i32) -> i32 {
    if score >= MATE_BOUND {
        score + offset
    } else if score <= -MATE_BOUND {
        score - offset
    } else {
        score
    }
}

fn victim(b: &Board, mv: Move) -> Option<usize> {
    if mv.kind == P && b.ep == Some(mv.to) {
        return Some(P);
    }
    let mask = 1u64 << mv.to;
    if b.occ[1 - b.side] & mask == 0 {
        return None;
    }
    b.pieces[1 - b.side].iter().position(|v| v & mask != 0)
}

fn dead_position(b: &Board) -> bool {
    let both = |kind: usize| b.pieces[0][kind] | b.pieces[1][kind];
    if both(P) | both(R) | both(Q) != 0 {
        return false;
    }
    let bishops = both(B);
    let knights = both(N);
    const LIGHT: u64 = 0x55aa_55aa_55aa_55aa;
    (bishops | knights).count_ones() <= 1
        || (knights == 0 && (bishops & LIGHT == 0 || bishops & !LIGHT == 0))
}

fn first_legal(b: &mut Board) -> Option<Move> {
    let parent = *b;
    let mut first = None;
    parent.pseudo_moves(|mv| {
        if first.is_none() {
            let undo = b.make_move(mv);
            if !b.checked(parent.side) {
                first = Some(mv);
            }
            b.unmake_move(undo);
        }
    });
    first
}

fn terminal(b: &Board, ply: usize) -> i32 {
    if b.in_check() {
        ply as i32 - MATE_SCORE
    } else {
        0
    }
}

impl Search {
    fn order(&mut self, b: &Board, ply: usize, hash_move: u16, captures_only: bool) {
        let frame = &mut self.frames[ply];
        frame.moves.clear();
        b.pseudo_moves(|mv| {
            let captured = victim(b, mv);
            let quiet = captured.is_none() && mv.promote == 0;
            if captures_only && quiet {
                return;
            }
            let code = mv.code();
            let priority = if code == hash_move {
                1_000_000
            } else if let Some(v) = captured {
                // Sort by victim first, then cheapest attacker, then promotion.
                500_000 + (v * 64 + (K - mv.kind) * 8 + mv.promote) as i32
            } else if mv.promote != 0 {
                400_000 + mv.promote as i32
            } else if frame.killers[0] == code {
                300_000
            } else if frame.killers[1] == code {
                200_000
            } else {
                self.history[b.side][code as usize]
            };
            frame.moves.push(Candidate {
                mv,
                quiet,
                priority,
            });
        });
        frame.moves.sort_unstable_by_key(|m| -m.priority);
    }

    fn cutoff(&mut self, side: usize, ply: usize, mv: Move, depth: u8) {
        let code = mv.code();
        let killers = &mut self.frames[ply].killers;
        if killers[0] != code {
            *killers = [code, killers[0]];
        }
        let value = &mut self.history[side][code as usize];
        *value = (*value + i32::from(depth).pow(2)).min(100_000);
    }

    fn set_pv(&mut self, ply: usize, mv: Move) {
        let (parents, children) = self.frames.split_at_mut(ply + 1);
        let pv = &mut parents[ply].pv;
        pv.clear();
        pv.push(mv);
        pv.extend_from_slice(&children[0].pv);
    }

    // None propagates an interrupted iteration. Never store that node as a bound.
    fn negamax(
        &mut self,
        b: &mut Board,
        depth: u8,
        ply: usize,
        mut alpha: i32,
        mut beta: i32,
    ) -> Option<i32> {
        if self.nodes >= self.limit || (self.nodes & 127 == 0 && clock::now() >= self.deadline) {
            return None;
        }
        self.nodes += 1;
        self.frames[ply].pv.clear();
        let key = b.repetition_key();
        if ply > 0 && self.path.contains(&key) {
            self.repetitions += 1;
            return Some(0);
        }
        if b.half >= 100 || dead_position(b) || ply == MAX_PLY {
            return Some(if first_legal(b).is_none() {
                terminal(b, ply)
            } else if ply == MAX_PLY && b.half < 100 && !dead_position(b) {
                evaluate(b)
            } else {
                0
            });
        }
        alpha = alpha.max(-MATE_SCORE + ply as i32);
        beta = beta.min(MATE_SCORE - ply as i32 - 1);
        if alpha >= beta {
            return Some(alpha);
        }
        self.path.push(key);
        let score = if depth == 0 {
            self.qsearch(b, ply, alpha, beta)
        } else {
            self.full_search(b, depth, ply, alpha, beta)
        };
        self.path.pop();
        score
    }

    fn full_search(
        &mut self,
        b: &mut Board,
        depth: u8,
        ply: usize,
        mut alpha: i32,
        beta: i32,
    ) -> Option<i32> {
        let mut hash_move = 0;
        if let Some(entry) = self.table.probe(b.key) {
            hash_move = entry.best_move;
            if entry.depth >= depth && u32::from(entry.halfmove) == b.half && ply != 0 {
                let score = relative_mate(i32::from(entry.score), -(ply as i32));
                // Re-search interior PV hits so the caller gets a full legal line.
                if (entry.flag != Flag::Beta && score <= alpha)
                    || (entry.flag != Flag::Alpha && score >= beta)
                {
                    return Some(score);
                }
            }
        }
        let original_alpha = alpha;
        let previous_repetitions = self.repetitions;
        self.order(b, ply, hash_move, false);
        let mut best = -INF;
        let mut best_move = 0;
        for i in 0..self.frames[ply].moves.len() {
            let candidate = self.frames[ply].moves[i];
            let mv = candidate.mv;
            let undo = b.make_move(mv);
            if b.checked(1 - b.side) {
                b.unmake_move(undo);
                continue;
            }
            let child = self.negamax(b, depth - 1, ply + 1, -beta, -alpha);
            b.unmake_move(undo);
            let score = -child?;
            if score > best {
                best = score;
                best_move = mv.code();
                self.set_pv(ply, mv);
            }
            alpha = alpha.max(score);
            if alpha >= beta {
                if candidate.quiet {
                    self.cutoff(b.side, ply, mv, depth);
                }
                break;
            }
        }
        if best_move == 0 {
            return Some(terminal(b, ply));
        }
        // Don't store a bound derived from a draw on this particular path.
        if previous_repetitions == self.repetitions {
            self.table.store(TTEntry {
                zobrist_key: b.key,
                best_move,
                depth,
                halfmove: b.half as u8,
                score: relative_mate(best, ply as i32) as i16,
                flag: if best <= original_alpha {
                    Flag::Alpha
                } else if best >= beta {
                    Flag::Beta
                } else {
                    Flag::Exact
                },
            });
        }
        Some(best)
    }

    fn qsearch(&mut self, b: &mut Board, ply: usize, mut alpha: i32, beta: i32) -> Option<i32> {
        let check = b.in_check();
        let mut best = -INF;
        if !check {
            // A stalemate isn't a stand-pat win, even on a beta cutoff.
            if first_legal(b).is_none() {
                return Some(0);
            }
            best = evaluate(b);
            if best >= beta {
                return Some(best);
            }
            alpha = alpha.max(best);
        }
        // In check all evasions (including quiet interpositions) are mandatory.
        self.order(b, ply, 0, !check);
        for i in 0..self.frames[ply].moves.len() {
            let mv = self.frames[ply].moves[i].mv;
            let undo = b.make_move(mv);
            if b.checked(1 - b.side) {
                b.unmake_move(undo);
                continue;
            }
            let child = self.negamax(b, 0, ply + 1, -beta, -alpha);
            b.unmake_move(undo);
            let score = -child?;
            if score > best {
                best = score;
                self.set_pv(ply, mv);
            }
            alpha = alpha.max(score);
            if alpha >= beta {
                break;
            }
        }
        Some(if best == -INF { terminal(b, ply) } else { best })
    }
}

/// History is oldest first. An optional trailing copy of the root is accepted.
/// Zero movetime uses the safety ceilings, never an unbounded search.
pub fn search(
    fen: &str,
    history_fens: &[&str],
    max_depth: u8,
    movetime_ms: u32,
) -> Result<SearchResult, &'static str> {
    bounded_search(fen, history_fens, max_depth, movetime_ms, MAX_NODES)
}

fn bounded_search(
    fen: &str,
    history_fens: &[&str],
    max_depth: u8,
    movetime_ms: u32,
    limit: u64,
) -> Result<SearchResult, &'static str> {
    let start = clock::now();
    let budget = if movetime_ms == 0 {
        MAX_TIME_MS
    } else {
        movetime_ms.min(MAX_TIME_MS)
    };
    if max_depth == 0 || max_depth > MAX_DEPTH {
        return Err("Search depth must be between 1 and 64");
    }
    if fen.len() > 256 || history_fens.len() > 1024 {
        return Err("Position or history too large");
    }
    let mut b = Board::from_fen(fen)?;
    if b.checked(1 - b.side) {
        return Err("Side that just moved is in check");
    }
    let mut path = Vec::with_capacity(history_fens.len() + MAX_PLY);
    for &prior in history_fens {
        if prior.len() > 256 {
            return Err("History FEN too long");
        }
        path.push(Board::from_fen(prior)?.repetition_key());
    }
    if path.last() == Some(&b.repetition_key()) {
        path.pop();
    }
    let mut state = Search {
        path,
        deadline: start + f64::from(budget),
        limit,
        nodes: 0,
        repetitions: 0,
        table: Table::new(),
        frames: (0..=MAX_PLY).map(|_| Frame::default()).collect(),
        history: Box::new([[0; 4096]; 2]),
    };
    let mut completed = 0;
    let mut pv: Vec<String> = first_legal(&mut b).map(|m| m.uci()).into_iter().collect();
    let mut score = if pv.is_empty() {
        terminal(&b, 0)
    } else {
        evaluate(&b)
    };
    if pv.is_empty() || b.half >= 100 || dead_position(&b) {
        if !pv.is_empty() {
            score = 0;
            pv.clear();
        }
        state.nodes = 1;
    } else {
        for depth in 1..=max_depth {
            if clock::now() >= state.deadline {
                break;
            }
            let Some(value) = state.negamax(&mut b, depth, 0, -INF, INF) else {
                break;
            };
            completed = depth;
            score = value;
            pv = state.frames[0].pv.iter().map(|m| m.uci()).collect();
            if score.abs() >= MATE_BOUND && MATE_SCORE - score.abs() <= i32::from(depth) {
                break;
            }
        }
    }
    let elapsed = (clock::now() - start).max(0.001);
    let mate = score.abs() >= MATE_BOUND;
    Ok(SearchResult {
        best_move: pv.first().cloned(),
        score_cp: (!mate).then_some(score),
        mate_in: mate.then_some(score.signum() * ((MATE_SCORE - score.abs() + 1) / 2)),
        pv,
        nodes: state.nodes,
        nps: (state.nodes as f64 * 1000.0 / elapsed).round() as u64,
        depth: completed,
        engine_id: ENGINE_ID,
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn interrupted_iteration_keeps_completed_line() {
        let fen = "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq -";
        let fallback = bounded_search(fen, &[], 6, 0, 0).unwrap();
        assert_eq!(fallback.depth, 0);
        assert!(fallback.best_move.is_some());
        let one = search(fen, &[], 1, 0).unwrap();
        let stopped = bounded_search(fen, &[], 6, 0, one.nodes + 3).unwrap();
        assert_eq!(stopped.depth, 1);
        assert_eq!(stopped.nodes, one.nodes + 3);
        assert_eq!(stopped.pv, one.pv);
        assert_eq!(stopped.score_cp, one.score_cp);
    }

    #[test]
    fn tt_mate_distance() {
        for sign in [-1, 1] {
            let stored = relative_mate(sign * (MATE_SCORE - 9), 6);
            assert_eq!(relative_mate(stored, -2), sign * (MATE_SCORE - 5));
        }
    }
}
