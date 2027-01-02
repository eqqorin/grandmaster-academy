//! Lazy SMP. Each worker owns its board, evaluator, search stack and heuristics.
use crate::{
    board::{B, K, N, P, Q, R},
    eval::Evaluator,
    tt::{self, Flag, TTEntry, Table},
    Board, Move,
};

use std::sync::{
    atomic::{AtomicBool, Ordering},
    LazyLock,
};

#[cfg(feature = "correction-history")]
mod correction;
mod emergency;
mod forks;
#[cfg(feature = "trend-pruning")]
mod trend;

pub const ENGINE_ID: &str = env!("GMA_ENGINE_ID");
const NULL_REDUCTION: u8 = 3;
const MAX_EXTENSIONS: u8 = 8;
const ASPIRATION: i32 = 25;

// Index by effective depth and one-based LEGAL move number. Logarithms
// are evaluated only once, outside the hot move loop.
static REDUCTIONS: LazyLock<Vec<[u8; 256]>> = LazyLock::new(|| {
    let log: [f64; 256] = std::array::from_fn(|i| (i.max(1) as f64).ln());
    (0..=(MAX_DEPTH + MAX_EXTENSIONS) as usize)
        .map(|depth| {
            std::array::from_fn(|number| {
                if depth < 3 || number <= 3 {
                    return 0;
                }
                let r = (0.5 + log[depth] * log[number] / 2.25) as u8;
                r.clamp(1, depth as u8 - 2)
            })
        })
        .collect()
});
pub const MATE_SCORE: i32 = 30_000;
const MAX_PLY: usize = 96;
pub(crate) const MATE_BOUND: i32 = MATE_SCORE - MAX_PLY as i32;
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
    losing: bool,
}

#[derive(Default)]
struct Frame {
    moves: Vec<Candidate>,
    pv: Vec<Move>,
    killers: [u16; 2],
    quiets: Vec<u16>,
    #[cfg(feature = "trend-pruning")]
    snapshot: trend::Snapshot,
    // A null move has no reply context. A promotion changes the piece type.
    #[cfg(feature = "reply-ordering")]
    previous: Option<usize>,
}

#[derive(Default)]
pub(crate) struct WorkerConfig<'a> {
    pub id: u8,
    pub shared: bool,
    pub wdl: &'a str,
    #[cfg(all(feature = "uci-hints", not(target_arch = "wasm32")))]
    session: Option<&'a mut UciSession>,
}

// The adapter supplies a small, per-request snapshot. A worker never
// synchronously waits on HTTP during negamax. Keys include the halfmove clock.
#[derive(Default)]
struct WdlCache(std::collections::BTreeMap<(u64, u32), i8>);

impl WdlCache {
    fn parse(lines: &str) -> Self {
        let mut cache = Self::default();
        for line in lines.lines().take(128) {
            let Some((outcome, fen)) = line.split_once(' ') else {
                continue;
            };
            let sign = match outcome {
                "1" => 1,
                "0" => 0,
                "-1" => -1,
                _ => continue,
            };
            let Ok(b) = Board::from_fen(fen) else {
                continue;
            };
            if b.rights == 0 && b.half < 100 && (b.occ[0] | b.occ[1]).count_ones() <= 5 {
                cache.0.insert((b.repetition_key(), b.half), sign);
            }
        }
        cache
    }

    // Non-PV cutoffs only. WDL supplies a bound, never a mate distance.
    fn cutoff(&self, b: &Board, key: u64, alpha: i32, beta: i32) -> Option<i32> {
        if self.0.is_empty()
            || beta != alpha + 1
            || b.rights != 0
            || (b.occ[0] | b.occ[1]).count_ones() > 5
        {
            return None;
        }
        const TB: i32 = 28_000;
        match self.0.get(&(key, b.half))? {
            1 if beta <= TB => Some(TB),
            -1 if alpha >= -TB => Some(-TB),
            0 => Some(0),
            _ => None,
        }
    }
}

struct Search<'a> {
    #[cfg(feature = "fork-frontier")]
    probing_fork: bool,
    stop: Option<&'a AtomicBool>,
    extensions: u8,
    // A hypothetical pass is a barrier for legal game history.
    null_floor: Option<usize>,
    nnue: crate::nnue::Stack<'a>,
    evaluator: Evaluator,
    #[cfg(feature = "correction-history")]
    corrections: correction::Correction,
    // Keep solved scores local to roots with one or two pawns against a king.
    pawn_ending: bool,
    major_ending: bool,
    table: Table,
    #[cfg(all(feature = "uci-hints", not(target_arch = "wasm32")))]
    prior: Option<Table>,
    thread_id: u8,
    reserved: u32,
    wdl: WdlCache,
    frames: Vec<Frame>,
    history: Box<[[i32; 4096]; 2]>,
    #[cfg(feature = "reply-ordering")]
    replies: [[u16; 6 * 64]; 2],
    // Hints from the last completed iteration, qualified by position and ply.
    #[cfg(feature = "reply-ordering")]
    line: Vec<(u64, u16)>,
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

pub(crate) fn victim(b: &Board, mv: Move) -> Option<usize> {
    if mv.kind == P && b.ep == Some(mv.to) {
        return Some(P);
    }
    let mask = 1u64 << mv.to;
    if b.occ[1 - b.side] & mask == 0 {
        return None;
    }
    b.pieces[1 - b.side].iter().position(|v| v & mask != 0)
}

pub(crate) const VALUE: [i32; 6] = [100, 320, 330, 500, 900, 20_000];

#[cfg(feature = "reply-ordering")]
fn reply_context(mv: Move) -> usize {
    let piece = if mv.promote == 0 { mv.kind } else { mv.promote };
    piece * 64 + mv.to
}

fn promotion_gain(mv: Move) -> i32 {
    VALUE[mv.promote] - VALUE[P] // No promotion is encoded as 0, like P.
}

impl Board {
    /// Best optional recapture on an occupied square using the least valuable
    /// legal attacker. A king may take only when the destination is safe.
    pub(crate) fn see(&self, square: usize) -> i32 {
        let Some(target) = self.pieces[1 - self.side]
            .iter()
            .position(|mask| mask & (1u64 << square) != 0)
        else {
            return 0;
        };
        if target == K {
            return 0;
        }
        for (kind, mut attackers) in self.attackers_to(square).into_iter().enumerate() {
            while attackers != 0 {
                let from = attackers.trailing_zeros() as usize;
                attackers &= attackers - 1;
                let promote = if kind == P && !(8..56).contains(&square) {
                    Q
                } else {
                    0
                };
                let mv = Move {
                    from,
                    to: square,
                    kind,
                    promote,
                };
                let mut child = *self;
                let _ = child.make_move(mv);
                if child.checked(self.side) {
                    continue;
                }
                let gain = VALUE[target] + promotion_gain(mv);
                return (gain - child.see(square)).max(0);
            }
        }
        0
    }

    /// Force this particular first capture, including EP or underpromotion.
    pub(crate) fn exchange(&self, mv: Move, captured: usize) -> i32 {
        self.swap_score(mv, captured)
    }

    fn null_child(&self) -> Self {
        let mut next = *self;
        next.key ^= tt::side_key() ^ tt::state(self.rights, self.ep) ^ tt::state(self.rights, None);
        next.ep = None;
        next.side ^= 1;
        // This isn't a played move. Don't advance real game counters.
        next
    }

    fn has_non_pawn_material(&self) -> bool {
        let pieces = &self.pieces[self.side];
        pieces[N] | pieces[B] | pieces[R] | pieces[Q] != 0
    }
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

fn solved_trade(b: &mut Board) -> Option<i32> {
    if b.half != 0 || (b.occ[0] | b.occ[1]).count_ones() > 4 {
        return None;
    }
    let score = crate::kpk::evaluate(b)?;
    if b.in_check() && first_legal(b).is_none() {
        return Some(terminal(b, 1));
    }
    Some(score)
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

// The regular piece-square tables encourage central activity but can
// leave a lone major piece giving endless checks without king support.
// Only guide KQK and KRK. The actual mate still has to be found by search.
fn drive_to_edge(b: &Board) -> Option<i32> {
    if (b.occ[0] | b.occ[1]).count_ones() != 3 {
        return None;
    }
    let strong = usize::from(b.occ[0].count_ones() == 1);
    let us = &b.pieces[strong];
    let base = if us[Q] != 0 {
        1000
    } else if us[R] != 0 {
        550
    } else {
        return None;
    };
    let king = |side: usize| {
        let sq = b.pieces[side][K].trailing_zeros() as i32;
        (sq % 8, sq / 8)
    };
    let (x, y) = king(1 - strong);
    let (a, c) = king(strong);
    let edge = (2 * x - 7).abs() + (2 * y - 7).abs();
    let distance = (x - a).abs() + (y - c).abs();
    let score = base + 12 * edge - 9 * distance;
    Some(if strong == b.side { score } else { -score })
}

fn terminal(b: &Board, ply: usize) -> i32 {
    if b.in_check() {
        ply as i32 - MATE_SCORE
    } else {
        0
    }
}

// A return to an actual game position can claim a draw only after two
// earlier visits. Keep two copies for the root and Multi-PV draw checks.
// The search appends its own path after this prefix, so a loop entirely
// inside a variation still cuts off on its first return. Null searches
// ignore the prefix and all earlier moves as before.
fn compact_history(path: &mut Vec<u64>) {
    path.sort_unstable();
    let mut kept = 0;
    let mut start = 0;
    while start < path.len() {
        let key = path[start];
        let mut end = start + 1;
        while end < path.len() && path[end] == key {
            end += 1;
        }
        if end - start >= 2 {
            path[kept..kept + 2].fill(key);
            kept += 2;
        }
        start = end;
    }
    path.truncate(kept);
}

impl<'a> Search<'a> {
    fn new(
        mut path: Vec<u64>,
        deadline: f64,
        limit: u64,
        stop: Option<&'a AtomicBool>,
        table: Table,
    ) -> Self {
        compact_history(&mut path);
        Self {
            stop,
            extensions: 0,
            null_floor: None,
            path,
            deadline,
            limit,
            nodes: 0,
            repetitions: 0,
            #[cfg(feature = "fork-frontier")]
            probing_fork: false,
            nnue: Default::default(),
            evaluator: Evaluator::default(),
            #[cfg(feature = "correction-history")]
            corrections: Default::default(),
            pawn_ending: false,
            major_ending: false,
            table,
            #[cfg(all(feature = "uci-hints", not(target_arch = "wasm32")))]
            prior: None,
            thread_id: 0,
            reserved: 0,
            wdl: WdlCache::default(),
            frames: (0..=MAX_PLY).map(|_| Frame::default()).collect(),
            history: Box::new([[0; 4096]; 2]),
            #[cfg(feature = "reply-ordering")]
            replies: [[0; 6 * 64]; 2],
            #[cfg(feature = "reply-ordering")]
            line: Vec::with_capacity(MAX_PLY),
        }
    }

    fn init_evaluation(&mut self, b: &Board) {
        self.pawn_ending = crate::kpk::evaluate(b).is_some();
        #[cfg(gma_residual)]
        self.nnue.init_correction(b, MAX_PLY);
        // A previously repeated position can change the outcome. Leave those
        // requests with the normal history-aware search.
        self.major_ending = self.path.is_empty() && crate::major::supported(b);
        if self.major_ending {
            for frame in self.frames.iter_mut().take(33) {
                frame.pv.reserve(32);
            }
        }
        let net = crate::nnue::embedded();
        if cfg!(gma_starter_net) {
            if let Some(model) = net {
                // Captures can only reduce the piece count. A sparse root
                // will never enter the hybrid evaluation during this search.
                #[cfg(feature = "hybrid-eval")]
                if (b.occ[0] | b.occ[1]).count_ones() >= 10 {
                    self.nnue = crate::nnue::Stack::new(net, b, MAX_PLY);
                }
                // Seed quiet ordering once, without injecting the starter
                // model's noisy material estimates into leaf scores.
                model.quiet_scores(b, |mv, score| {
                    self.history[b.side][mv.code() as usize] = -score.clamp(-80, 80);
                });
            }
        } else {
            self.nnue = crate::nnue::Stack::new(net, b, MAX_PLY);
        }
    }

    fn evaluate(&mut self, b: &Board) -> i32 {
        if self.pawn_ending {
            if let Some(score) = crate::kpk::evaluate(b) {
                return score;
            }
        }
        // Cap the starter model's contribution at 30 cp. Keep exact
        // endings and large material advantages outside this experiment.
        #[cfg(feature = "hybrid-eval")]
        if cfg!(gma_starter_net) {
            let base = drive_to_edge(b).unwrap_or_else(|| self.evaluator.evaluate(b));
            if (b.occ[0] | b.occ[1]).count_ones() >= 10 && base.abs() <= 500 {
                let net = self.nnue.score(b).unwrap_or(base);
                return base + (net - base).clamp(-240, 240) / 8;
            }
            return base;
        }
        drive_to_edge(b)
            .or_else(|| self.nnue.score(b))
            .unwrap_or_else(|| {
                let base = self.evaluator.search_score(b);
                #[cfg(gma_residual)]
                if base.abs() <= 700 {
                    // Half gain selected on disjoint validation openings.
                    // The raw correction is bounded at 112 cp before scaling.
                    return base + self.nnue.correction(b) / 2;
                }
                base
            })
    }

    // Evaluate every legal root with a full search window. A PVS fail-low
    // is a bound, not a score suitable for sampling. Publish only a complete set.
    fn root_iteration(&mut self, b: &mut Board, depth: u8) -> Option<Vec<RootLine>> {
        let mut moves = Vec::new();
        b.legal_moves(|mv| moves.push(mv));
        let mut lines = Vec::with_capacity(moves.len());
        let extra = u8::from(b.in_check());
        self.path.push(b.repetition_key());
        self.extensions += extra;
        let result = (|| {
            for mv in moves {
                let undo = self.nnue.make_move(b, mv);
                #[cfg(feature = "reply-ordering")]
                {
                    self.frames[1].previous = Some(reply_context(mv));
                }
                let child = self.negamax(b, depth - 1 + extra, 1, -INF, INF);
                self.nnue.unmake_move(b, undo);
                let score = -child?;
                let mut pv = vec![mv];
                pv.extend_from_slice(&self.frames[1].pv);
                lines.push(RootLine {
                    mv,
                    score_cp: score,
                    pv,
                });
            }
            lines.sort_by_key(|l| -l.score_cp);
            Some(lines)
        })();
        self.extensions -= extra;
        self.path.pop();
        result
    }

    fn iteration(&mut self, b: &mut Board, depth: u8, previous: i32) -> Option<i32> {
        let mut radius = if depth == 1 {
            2 * INF
        } else {
            ASPIRATION + 5 * i32::from(self.thread_id)
        };
        let mut alpha = (previous - radius).max(-INF);
        let mut beta = (previous + radius).min(INF);
        loop {
            let value = self.negamax(b, depth, 0, alpha, beta)?;
            // Widen only the failing side. Never publish a bound as an exact PV.
            radius = (radius * 2).min(2 * INF);
            if value <= alpha {
                alpha = (value - radius).max(-INF);
            } else if value >= beta {
                beta = (value + radius).min(INF);
            } else {
                return Some(value);
            }
        }
    }

    fn order(&mut self, b: &Board, ply: usize, hash_move: u16, captures_only: bool) {
        let frame = &mut self.frames[ply];
        frame.moves.clear();
        #[cfg(feature = "reply-ordering")]
        let counter = frame.previous.map_or(0, |i| self.replies[b.side][i]);
        b.generate(captures_only, |mv| {
            let captured = victim(b, mv);
            let quiet = captured.is_none() && mv.promote == 0;
            debug_assert!(!captures_only || !quiet);
            let code = mv.code();
            let exchange = captured.map_or(0, |v| b.exchange(mv, v));
            // A shallow iteration can overvalue delaying a promotion when
            // quiescence adds it beyond the horizon. Search safe queen
            // promotions first at the root so equal scores prefer converting now.
            let priority = if ply == 0 && mv.promote == Q && exchange >= 0 {
                1_100_000
            } else if code == hash_move {
                1_000_000
            } else if let Some(v) = captured {
                // SEE first, then MVV-LVA. Defer losing captures until after quiets.
                let band = match exchange.cmp(&0) {
                    std::cmp::Ordering::Greater => 600_000,
                    std::cmp::Ordering::Equal => 500_000,
                    std::cmp::Ordering::Less => -100_000,
                };
                band + exchange * 32 + (v * 8 + K - mv.kind) as i32
            } else if mv.promote != 0 {
                400_000 + mv.promote as i32
            } else if cfg!(feature = "fork-ordering") && forks::checking_fork(b, mv) {
                350_000
            } else if frame.killers[0] == code {
                300_000
            } else if frame.killers[1] == code {
                200_000
            } else {
                #[cfg(feature = "reply-ordering")]
                let bonus = if code == counter { 8000 } else { 0 };
                #[cfg(not(feature = "reply-ordering"))]
                let bonus = 0;
                self.history[b.side][code as usize] + bonus
            };
            frame.moves.push(Candidate {
                mv,
                quiet,
                losing: exchange < 0,
                priority,
            });
        });
        frame.moves.sort_unstable_by_key(|m| -m.priority);
    }

    fn cutoff(&mut self, side: usize, ply: usize, mv: Move, depth: u8) {
        let code = mv.code();
        #[cfg(feature = "reply-ordering")]
        if let Some(previous) = self.frames[ply].previous {
            self.replies[side][previous] = code;
        }
        let killers = &mut self.frames[ply].killers;
        if killers[0] != code {
            *killers = [code, killers[0]];
        }
        // Bounded history gravity lets good replies displace old refutations.
        let bonus = (32 * i32::from(depth).pow(2)).min(2048);
        let update = |v: &mut i32, delta: i32| {
            *v += delta - *v * delta.abs() / 16384;
        };
        update(&mut self.history[side][code as usize], bonus);
        for &previous in &self.frames[ply].quiets {
            update(&mut self.history[side][previous as usize], -bonus);
        }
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
        if self.nodes >= self.limit {
            return None;
        }
        if self.reserved == 0 {
            if clock::now() >= self.deadline || self.stop.is_some_and(|s| s.load(Ordering::Relaxed))
            {
                return None;
            }
            self.reserved = self.table.claim_nodes();
            if self.reserved == 0 {
                return None;
            }
        }
        self.reserved -= 1;
        self.nodes += 1;
        self.frames[ply].pv.clear();
        let key = b.repetition_key();
        if ply > 0 && self.path[self.null_floor.unwrap_or(0)..].contains(&key) {
            self.repetitions += 1;
            return Some(0);
        }
        if b.half >= 100 || dead_position(b) || ply == MAX_PLY {
            return Some(if first_legal(b).is_none() {
                terminal(b, ply)
            } else if ply == MAX_PLY && b.half < 100 && !dead_position(b) {
                self.evaluate(b)
            } else {
                0
            });
        }
        // Only roots that already had exactly one major piece qualify. A
        // subsequent capture leaves bare kings and was handled above.
        // Walk the proof one ply at a time to respect cancellation, node
        // limits and the requested depth. Report mate only with a full PV.
        if self.major_ending && ply > 0 {
            let value = crate::major::probe(b);
            if value == 0 {
                return Some(0);
            }
            if value == 1 {
                return Some(terminal(b, ply));
            }
            if depth == 0 {
                let base = if b.pieces[0][Q] | b.pieces[1][Q] != 0 {
                    1000
                } else {
                    550
                };
                let score = base - i32::from(value - 1);
                return Some(if b.occ[b.side].count_ones() == 1 {
                    -score
                } else {
                    score
                });
            }
            if let Some((mv, mut child)) = crate::major::step(b, value) {
                let score = -self.negamax(&mut child, depth - 1, ply + 1, -beta, -alpha)?;
                self.set_pv(ply, mv);
                return Some(score);
            }
        }
        // A root capture can enter a solved ending. Check its outcome
        // before pruning or applying a heuristic score to the new material.
        // Keep searching for progress if the root itself was already solved.
        if ply == 1 && !self.pawn_ending {
            if let Some(score) = solved_trade(b) {
                return Some(score);
            }
        }
        if ply > 0 && self.null_floor.is_none() {
            if let Some(bound) = self.wdl.cutoff(b, key, alpha, beta) {
                return Some(bound);
            }
        }
        // Keep exact mate scores inside the window so a cached bound cannot truncate the PV.
        alpha = alpha.max(-MATE_SCORE + ply as i32 - 1);
        beta = beta.min(MATE_SCORE - ply as i32);
        if alpha >= beta {
            return Some(alpha);
        }
        self.path.push(key);
        let score = if depth == 0 {
            self.qsearch(b, ply, alpha, beta)
        } else {
            // At depth zero qsearch already searches every check evasion.
            let check = b.in_check();
            let extra =
                u8::from(check && self.extensions < MAX_EXTENSIONS && drive_to_edge(b).is_none());
            self.extensions += extra;
            let result = self.full_search(b, depth + extra, ply, alpha, beta, check);
            self.extensions -= extra;
            result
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
        check: bool,
    ) -> Option<i32> {
        let pv_node = beta > alpha + 1;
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
        // Earlier roots may have different repetition histories. Borrow
        // only the proposed move, never the score, depth or bound.
        #[cfg(all(feature = "uci-hints", not(target_arch = "wasm32")))]
        if hash_move == 0 {
            if let Some(entry) = self.prior.as_ref().and_then(|t| t.probe(b.key)) {
                hash_move = entry.best_move;
            }
        }
        #[cfg(feature = "reply-ordering")]
        if pv_node {
            if let Some(&(key, hint)) = self.line.get(ply) {
                if key == b.key {
                    hash_move = hint;
                }
            }
        }
        let selective = !pv_node
            && !check
            && beta.abs() < MATE_BOUND
            && b.has_non_pawn_material()
            && b.half < 90;
        let estimate = selective.then(|| self.evaluate(b));
        #[cfg(feature = "correction-history")]
        let raw = estimate;
        #[cfg(feature = "correction-history")]
        let estimate = raw.map(|cp| self.corrections.estimate(b, cp));
        #[cfg(feature = "trend-pruning")]
        let progress = {
            let current = trend::Snapshot::new(b, estimate);
            self.frames[ply].snapshot = current;
            if ply >= 2 && self.null_floor.is_none() {
                current.trend(self.frames[ply - 2].snapshot)
            } else {
                0
            }
        };
        // Reverse futility at the frontier. Preserve stalemate and avoid
        // pruning check evasions, mate windows or pawn zugzwangs.
        let rich = (b.occ[0] | b.occ[1]).count_ones() >= 12;
        // Only consider a shallow fail-low in an ordinary non-PV scout.
        // A tactical recovery in quiescence must still get the full search.
        #[cfg(feature = "razoring")]
        if depth <= 2
            // A prior check extension or recent pawn move or capture can
            // signal a forcing sequence with an essential quiet follow-up.
            && self.extensions == 0
            && b.half > 0
            && rich
            && ply > 0
            && self.null_floor.is_none()
            && alpha.abs() < 2_000
            && b.ep.is_none()
            && b.pieces[0][P] & (0xffffu64 << 40) == 0
            && b.pieces[1][P] & (0xffffu64 << 8) == 0
            && estimate.is_some_and(|cp| cp + 165 + 85 * i32::from(depth).pow(2) < alpha)
        {
            let quiet = self.qsearch(b, ply, alpha, beta)?;
            if quiet <= alpha && quiet.abs() < MATE_BOUND {
                return Some(quiet);
            }
            self.frames[ply].pv.clear();
        }
        let (frontier, margin) = if cfg!(feature = "adaptive-pruning") && rich {
            (4, 88)
        } else {
            (3, 90)
        };
        if depth <= frontier
            && estimate.is_some_and(|v| v >= beta + margin * i32::from(depth))
            && (b.free_push() || first_legal(b).is_some())
        {
            return Some(beta);
        }
        // Never pass in check, in a PV, in pawn endings, near mate,
        // in stalemate or inside another hypothetical pass.
        #[cfg(feature = "trend-pruning")]
        let pass = estimate.and_then(|v| trend::null_reduction(b, depth, v - beta, progress));
        #[cfg(not(feature = "trend-pruning"))]
        let pass = estimate.map(|v| {
            NULL_REDUCTION
                + u8::from(
                    cfg!(feature = "adaptive-pruning") && depth >= 6 && rich && v - beta >= 180,
                )
        });
        if depth > NULL_REDUCTION
            && pass.is_some()
            && self.null_floor.is_none()
            && estimate.is_some_and(|v| v >= beta)
            && (b.free_push() || first_legal(b).is_some())
        {
            let reduction = pass.unwrap_or(NULL_REDUCTION);
            self.null_floor = Some(self.path.len());
            #[cfg(feature = "reply-ordering")]
            {
                self.frames[ply + 1].previous = None;
            }
            self.nnue.push();
            let probe = self.negamax(
                &mut b.null_child(),
                depth - 1 - reduction,
                ply + 1,
                -beta,
                1 - beta,
            );
            self.nnue.pop();
            self.null_floor = None;
            if -probe? >= beta {
                return Some(beta);
            }
        }
        #[cfg(feature = "probcut")]
        if depth >= 5
            && rich
            && ply > 0
            && self.null_floor.is_none()
            && beta.abs() < 2_000
            && b.ep.is_none()
            && estimate.is_some_and(|cp| cp >= beta - 220 && cp < beta)
            && self.capture_probe(b, depth, ply, beta + 180)?
        {
            return Some(beta);
        }
        let original_alpha = alpha;
        let previous_repetitions = self.repetitions;
        let protected_priority = if cfg!(feature = "adaptive-pruning") {
            6000
        } else {
            200_000
        };
        self.order(b, ply, hash_move, false);
        let mut best = -INF;
        let mut best_move = 0;
        #[cfg(feature = "correction-history")]
        let mut best_quiet = false;
        self.frames[ply].quiets.clear();
        let mut legal = 0usize;
        let mut quiet_checks = None;
        let risk = b.possible_pins(check);
        let evasions = if check { b.evasion_targets() } else { u64::MAX };
        for i in 0..self.frames[ply].moves.len() {
            let candidate = self.frames[ply].moves[i];
            let mv = candidate.mv;
            if mv.kind != K && evasions & (1 << mv.to) == 0 {
                continue;
            }
            let advanced = mv.kind == P && (if b.side == 0 { mv.to >= 40 } else { mv.to < 24 });
            let trim = selective
                && depth <= 3
                && best > -MATE_BOUND
                && candidate.quiet
                && candidate.priority < protected_priority
                && !advanced
                && (self.frames[ply].quiets.len() >= 3 + usize::from(depth).pow(2)
                    || estimate.is_some_and(|v| v + 140 * i32::from(depth) < alpha));
            if trim
                && !quiet_checks
                    .get_or_insert_with(|| crate::movegen::QuietChecks::new(b))
                    .possible(mv)
            {
                continue;
            }
            let undo = self.nnue.make_move(b, mv);
            if ((mv.kind == K || risk & (1 << mv.from) != 0) && b.checked(1 - b.side))
                || (trim && !b.in_check())
            {
                self.nnue.unmake_move(b, undo);
                continue;
            }
            legal += 1;
            let next = depth - 1;
            #[cfg(feature = "reply-ordering")]
            {
                self.frames[ply + 1].previous = Some(reply_context(mv));
            }
            // Keep all retries inside the closure so cancellation always
            // restores the real board before propagating to the caller.
            let result = (|| {
                if legal == 1 {
                    return Some(-self.negamax(b, next, ply + 1, -beta, -alpha)?);
                }
                // Preserve full depth when a bound indicates mate against the root side.
                let root_bound = if ply & 1 == 0 { alpha } else { -alpha };
                let reduce = if depth >= 3
                    && !self.major_ending
                    && root_bound > -MATE_BOUND
                    && legal > 3
                    && candidate.quiet
                    && !check
                    && !advanced
                    && !self.frames[ply].killers.contains(&mv.code())
                    && !b.in_check()
                {
                    let normal = REDUCTIONS[depth as usize][legal.min(255)];
                    #[cfg(feature = "trend-pruning")]
                    let normal = if !pv_node && self.null_floor.is_none() {
                        trend::reduction(normal, depth, legal, candidate.priority, progress)
                    } else {
                        normal
                    };
                    // Keep promising replies deep. Reduce late, consistently
                    // unsuccessful quiet moves only outside the principal line.
                    if !cfg!(feature = "adaptive-pruning") {
                        normal
                    } else if candidate.priority >= 3500 {
                        normal.saturating_sub(1)
                    } else if !pv_node && depth >= 4 && candidate.priority < -1000 {
                        (normal + 1).min(depth - 2)
                    } else {
                        normal
                    }
                } else {
                    0
                };
                let mut value = -self.negamax(b, next - reduce, ply + 1, -alpha - 1, -alpha)?;
                if reduce != 0 && value > alpha {
                    // A reduced fail-high must survive a full-depth scout.
                    value = -self.negamax(b, next, ply + 1, -alpha - 1, -alpha)?;
                }
                if value > alpha && value < beta {
                    value = -self.negamax(b, next, ply + 1, -beta, -alpha)?;
                }
                Some(value)
            })();
            self.nnue.unmake_move(b, undo);
            let score = result?;
            if score > best {
                best = score;
                best_move = mv.code();
                #[cfg(feature = "correction-history")]
                {
                    best_quiet = candidate.quiet;
                }
                self.set_pv(ply, mv);
            }
            alpha = alpha.max(score);
            if alpha >= beta {
                if candidate.quiet {
                    self.cutoff(b.side, ply, mv, depth);
                }
                break;
            }
            if candidate.quiet {
                self.frames[ply].quiets.push(mv.code());
            }
        }
        if best_move == 0 {
            return Some(terminal(b, ply));
        }
        // Don't store a bound derived from a draw on this particular path.
        if self.null_floor.is_none() && previous_repetitions == self.repetitions {
            let flag = if best <= original_alpha {
                Flag::Alpha
            } else if best >= beta {
                Flag::Beta
            } else {
                Flag::Exact
            };
            #[cfg(feature = "correction-history")]
            if best_quiet {
                if let Some(cp) = raw {
                    self.corrections.learn(b, cp, depth, best, flag);
                }
            }
            self.table.store(TTEntry {
                zobrist_key: b.key,
                best_move,
                depth,
                halfmove: b.half as u8,
                score: relative_mate(best, ply as i32) as i16,
                flag,
            });
        }
        Some(best)
    }

    // ProbCut tests a small number of sound captures at a raised threshold.
    // Confirm a quiescent fail-high with a reduced search, reporting only a
    // bound. Restore the position even when either probe is interrupted.
    #[cfg(feature = "probcut")]
    fn capture_probe(
        &mut self,
        b: &mut Board,
        depth: u8,
        ply: usize,
        threshold: i32,
    ) -> Option<bool> {
        debug_assert!(depth >= 5);
        self.order(b, ply, 0, true);
        let mut tried = 0;
        for i in 0..self.frames[ply].moves.len() {
            let candidate = self.frames[ply].moves[i];
            let mv = candidate.mv;
            if candidate.losing || mv.promote != 0 {
                continue;
            }
            let undo = self.nnue.make_move(b, mv);
            if b.checked(1 - b.side) {
                self.nnue.unmake_move(b, undo);
                continue;
            }
            #[cfg(feature = "reply-ordering")]
            {
                self.frames[ply + 1].previous = Some(reply_context(mv));
            }
            let result = (|| {
                let q = -self.negamax(b, 0, ply + 1, -threshold, 1 - threshold)?;
                if q < threshold || q.abs() >= MATE_BOUND {
                    return Some(false);
                }
                let v = -self.negamax(b, depth - 4, ply + 1, -threshold, 1 - threshold)?;
                Some(v >= threshold && v.abs() < MATE_BOUND)
            })();
            self.nnue.unmake_move(b, undo);
            if result? {
                return Some(true);
            }
            tried += 1;
            if tried >= 3 {
                break;
            }
        }
        Some(false)
    }

    fn qsearch(&mut self, b: &mut Board, ply: usize, mut alpha: i32, beta: i32) -> Option<i32> {
        let check = b.in_check();
        let mut best = -INF;
        if !check {
            // A stalemate isn't a stand-pat win, even on a beta cutoff.
            if !b.free_push() && first_legal(b).is_none() {
                return Some(0);
            }
            best = self.evaluate(b);
            #[cfg(feature = "correction-history")]
            {
                best = self.corrections.estimate(b, best);
            }
            if best >= beta {
                return Some(best);
            }
            alpha = alpha.max(best);
        }
        // In check all evasions (including quiet interpositions) are mandatory.
        self.order(b, ply, 0, !check);
        #[cfg(feature = "fork-frontier")]
        if !check && !self.probing_fork {
            forks::append(b, &mut self.frames[ply].moves);
        }
        let risk = b.possible_pins(check);
        let evasions = if check { b.evasion_targets() } else { u64::MAX };
        for i in 0..self.frames[ply].moves.len() {
            let candidate = self.frames[ply].moves[i];
            let mv = candidate.mv;
            if mv.kind != K && evasions & (1 << mv.to) == 0 {
                continue;
            }
            let undo = self.nnue.make_move(b, mv);
            // SEE measures material only. Preserve checking sacrifices,
            // promotions and all check evasions.
            if ((mv.kind == K || risk & (1 << mv.from) != 0) && b.checked(1 - b.side))
                || (!check && candidate.losing && mv.promote == 0 && !b.in_check())
            {
                self.nnue.unmake_move(b, undo);
                continue;
            }
            // One optional checking jump per quiescence line. Restore the
            // flag even on interruption. Check evasions never use this budget.
            #[cfg(feature = "fork-frontier")]
            let saved = {
                let previous = self.probing_fork;
                self.probing_fork |= !check && candidate.quiet;
                previous
            };
            let child = self.negamax(b, 0, ply + 1, -beta, -alpha);
            #[cfg(feature = "fork-frontier")]
            {
                self.probing_fork = saved;
            }
            self.nnue.unmake_move(b, undo);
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

#[derive(Default, Clone, Copy)]
pub struct PlayOptions {
    pub target_elo: Option<u16>,
    pub use_book: bool,
    pub random: u32,
}

/// A line is scored from the root player's point of view. Scores in the mate
/// band retain distance information until converted at the API boundary.
#[derive(Debug, Clone)]
pub struct RootLine {
    pub mv: Move,
    pub score_cp: i32,
    pub pv: Vec<Move>,
}
#[derive(Debug)]
pub struct MultiPv {
    pub lines: Vec<RootLine>,
    pub depth: u8,
    pub nodes: u64,
}

pub(crate) fn position(
    fen: &str,
    history: &[&str],
) -> Result<(Board, Vec<u64>, Option<Board>), &'static str> {
    if fen.len() > 256 || history.len() > 1024 {
        return Err("Position or history too large");
    }
    let root = Board::from_fen(fen)?;
    if root.checked(1 - root.side) {
        return Err("Side that just moved is in check");
    }
    let mut keys = Vec::with_capacity(history.len() + MAX_PLY);
    let mut last = None;
    for (i, &s) in history.iter().enumerate() {
        if s.len() > 256 {
            return Err("History FEN too long");
        }
        let board = Board::from_fen(s)?;
        if i + 1 == history.len() && board.repetition_key() == root.repetition_key() {
            break;
        }
        keys.push(board.repetition_key());
        last = Some(board);
    }
    Ok((root, keys, last))
}

pub fn search_multi_pv(
    fen: &str,
    history: &[&str],
    depth: u8,
    movetime_ms: u32,
    multi_pv: usize,
) -> Result<MultiPv, &'static str> {
    let (root, history, _) = position(fen, history)?;
    ranked_roots(root, history, depth, movetime_ms, MAX_NODES, multi_pv)
}

pub(crate) fn drawn(root: &Board, history: &[u64]) -> bool {
    let key = root.repetition_key();
    root.half >= 100 || dead_position(root) || history.iter().filter(|&&p| p == key).count() >= 2
}

pub(crate) fn ranked_roots(
    mut root: Board,
    history: Vec<u64>,
    depth: u8,
    ms: u32,
    nodes: u64,
    multi_pv: usize,
) -> Result<MultiPv, &'static str> {
    if !(1..=MAX_DEPTH).contains(&depth) || multi_pv == 0 {
        return Err("Invalid Multi-PV limits");
    }
    let deadline = clock::now()
        + f64::from(search_budget(if ms == 0 {
            MAX_TIME_MS
        } else {
            ms.min(MAX_TIME_MS)
        }));
    let mut result = MultiPv {
        lines: vec![],
        depth: 0,
        nodes: 0,
    };
    if drawn(&root, &history) {
        return Ok(result);
    }
    // Give every legal root a static score, even if the first iteration times out.
    let mut moves = vec![];
    root.legal_moves(|m| moves.push(m));
    if moves.is_empty() {
        return Ok(result);
    }

    let mut state = Search::new(history, deadline, nodes, None, Table::new());
    state.init_evaluation(&root);
    for &mv in &moves {
        let mut child = root;
        let _ = child.make_move(mv);
        let score_cp = if first_legal(&mut child).is_none() {
            -terminal(&child, 1)
        } else if drawn(&child, &state.path) {
            0
        } else {
            -solved_trade(&mut child).unwrap_or_else(|| crate::eval::evaluate(&child))
        };
        result.lines.push(RootLine {
            mv,
            score_cp,
            pv: vec![mv],
        });
    }
    result.lines.sort_by_key(|l| -l.score_cp);
    // Full windows at ply one. A scout fail-low does not give a usable score
    // for softmax. Publish only complete, equal-depth iterations.
    for d in 1..=depth {
        let Some(lines) = state.root_iteration(&mut root, d) else {
            break;
        };
        result.lines = lines;
        result.depth = d;
        if result.lines[0].score_cp == MATE_SCORE - 1 {
            break;
        }
    }
    result.nodes = state.nodes;
    result.lines.truncate(multi_pv);
    Ok(result)
}

/// History is oldest first. An optional trailing copy of the root is accepted.
/// Zero movetime uses the safety ceilings, never an unbounded search.
pub fn search(
    fen: &str,
    history_fens: &[&str],
    max_depth: u8,
    movetime_ms: u32,
) -> Result<SearchResult, &'static str> {
    play(
        fen,
        history_fens,
        max_depth,
        movetime_ms,
        PlayOptions::default(),
    )
}

pub fn play(
    fen: &str,
    history_fens: &[&str],
    max_depth: u8,
    movetime_ms: u32,
    options: PlayOptions,
) -> Result<SearchResult, &'static str> {
    let budget = if movetime_ms == 0 {
        MAX_TIME_MS
    } else {
        movetime_ms.min(MAX_TIME_MS)
    };
    bounded_search(
        fen,
        history_fens,
        max_depth,
        budget,
        MAX_NODES,
        None,
        options,
    )
}

/// One native UCI game. The optional previous table is a source of
/// ordering hints only. A new game always starts with an empty session.
#[cfg(not(target_arch = "wasm32"))]
#[derive(Default)]
pub struct UciSession {
    #[cfg(feature = "uci-hints")]
    previous: Option<Table>,
}

#[cfg(not(target_arch = "wasm32"))]
impl UciSession {
    pub fn search(
        &mut self,
        fen: &str,
        history: &[&str],
        depth: u8,
        ms: u32,
        nodes: u64,
        stop: &AtomicBool,
    ) -> Result<SearchResult, &'static str> {
        #[cfg(feature = "uci-hints")]
        {
            let worker = WorkerConfig {
                session: Some(self),
                ..Default::default()
            };
            worker_search(
                fen,
                history,
                depth,
                ms,
                nodes,
                Some(stop),
                PlayOptions::default(),
                worker,
            )
        }
        #[cfg(not(feature = "uci-hints"))]
        search_until(fen, history, depth, ms, nodes, stop)
    }
}

/// Native UCI can interrupt an in-progress search without blocking stdin.
#[cfg(not(target_arch = "wasm32"))]
pub fn search_until(
    fen: &str,
    history_fens: &[&str],
    depth: u8,
    movetime_ms: u32,
    nodes: u64,
    stop: &AtomicBool,
) -> Result<SearchResult, &'static str> {
    bounded_search(
        fen,
        history_fens,
        depth,
        movetime_ms,
        nodes,
        Some(stop),
        PlayOptions::default(),
    )
}

// The worker can be descheduled between clock polls. Leave a small margin
// for scheduling, unwinding the PV, serialization and the return message.
// Short requests below 20 ms keep their full budget.
fn search_budget(ms: u32) -> u32 {
    ms - (ms / 20).min(40)
}

fn bounded_search(
    fen: &str,
    history_fens: &[&str],
    max_depth: u8,
    movetime_ms: u32,
    limit: u64,
    stop: Option<&AtomicBool>,
    options: PlayOptions,
) -> Result<SearchResult, &'static str> {
    worker_search(
        fen,
        history_fens,
        max_depth,
        movetime_ms,
        limit,
        stop,
        options,
        WorkerConfig::default(),
    )
}

#[allow(clippy::too_many_arguments)]
pub(crate) fn worker_search(
    fen: &str,
    history_fens: &[&str],
    max_depth: u8,
    movetime_ms: u32,
    limit: u64,
    stop: Option<&AtomicBool>,
    options: PlayOptions,
    worker: WorkerConfig<'_>,
) -> Result<SearchResult, &'static str> {
    let start = clock::now();
    if max_depth == 0 || max_depth > MAX_DEPTH {
        return Err("Search depth must be between 1 and 64");
    }
    let (mut b, path, previous) = position(fen, history_fens)?;
    let max_depth = match options.target_elo {
        Some(elo @ 800..=2800) => max_depth.min(crate::skill::depth_cap(elo)),
        Some(_) => return Err("targetElo must be between 800 and 2800"),
        None => max_depth,
    };
    // Stay out of book on repetitions, terminal positions and later moves.
    if options.use_book && b.full <= 12 && !dead_position(&b) && !path.contains(&b.repetition_key())
    {
        if let Some(mv) = crate::book::choose(crate::book::STARTER, &b, options.random) {
            let uci = mv.uci();
            return Ok(SearchResult {
                best_move: Some(uci.clone()),
                pv: vec![uci],
                score_cp: None,
                mate_in: None,
                nodes: 0,
                nps: 0,
                depth: 0,
                engine_id: ENGINE_ID,
            });
        }
    }
    #[cfg(target_arch = "wasm32")]
    let table = if worker.shared {
        Table::Shared
    } else {
        Table::new()
    };
    #[cfg(not(target_arch = "wasm32"))]
    let table = {
        debug_assert!(!worker.shared);
        Table::new()
    };
    let mut state = Search::new(
        path,
        start + f64::from(search_budget(movetime_ms)),
        limit,
        stop,
        table,
    );
    #[cfg(all(feature = "uci-hints", not(target_arch = "wasm32")))]
    let mut session = worker.session;
    #[cfg(all(feature = "uci-hints", not(target_arch = "wasm32")))]
    if let Some(memory) = session.as_mut() {
        state.prior = memory.previous.take();
    }
    state.thread_id = worker.id;
    state.wdl = WdlCache::parse(worker.wdl);
    state.init_evaluation(&b);
    let mut completed = 0;
    // Avoid scoring every root twice on a normal search. Only the main
    // worker needs an emergency move, and only if no iteration completed.
    let mut pv = Vec::new();
    let mut score;
    if first_legal(&mut b).is_none() {
        score = terminal(&b, 0);
        state.nodes = u64::from(limit > 0 && state.table.claim_nodes() > 0);
    } else if drawn(&b, &state.path) {
        score = 0;
        state.nodes = u64::from(limit > 0 && state.table.claim_nodes() > 0);
    } else {
        score = state.evaluate(&b);
        for iteration in 1..=max_depth {
            let depth = (iteration + worker.id % 2).min(MAX_DEPTH);
            if clock::now() >= state.deadline {
                break;
            }
            let iteration = match options.target_elo {
                Some(elo) => state.root_iteration(&mut b, depth).map(|lines| {
                    let (i, _) = crate::personality::choose(
                        &b,
                        previous,
                        &lines,
                        8,
                        crate::personality::BotPersona::AcademyGuide,
                        elo.min(2500),
                        options.random,
                    );
                    state.frames[0].pv.clone_from(&lines[i].pv);
                    lines[i].score_cp
                }),
                None => state.iteration(&mut b, depth, score),
            };
            let Some(value) = iteration else {
                break;
            };
            completed = depth;
            score = value;
            #[cfg(feature = "reply-ordering")]
            if options.target_elo.is_none() {
                let mut step = b;
                state.line.clear();
                for &mv in &state.frames[0].pv {
                    state.line.push((step.key, mv.code()));
                    let _ = step.make_move(mv);
                }
            }
            if worker.id == 0 {
                pv = state.frames[0].pv.iter().map(|m| m.uci()).collect();
            }
            if score.abs() >= MATE_BOUND && MATE_SCORE - score.abs() <= i32::from(depth) {
                break;
            }
        }
        if worker.id == 0 && completed == 0 {
            if let Some((mv, mate)) = emergency::select(&mut b, &state.path) {
                pv.push(mv.uci());
                if mate {
                    score = MATE_SCORE - 1;
                }
            }
        }
    }
    if worker.id != 0 {
        pv.clear();
    }
    let elapsed = (clock::now() - start).max(0.001);
    let mate = score.abs() >= MATE_BOUND;
    #[cfg(all(feature = "uci-hints", not(target_arch = "wasm32")))]
    if let Some(memory) = session {
        if completed != 0 {
            memory.previous = Some(state.table);
        }
    }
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

/// Rule draws for callers simulating actual games. Checkmate takes priority.
pub fn is_draw(fen: &str, history: &[&str]) -> Result<bool, &'static str> {
    let (mut root, keys, _) = position(fen, history)?;
    Ok(if first_legal(&mut root).is_none() {
        !root.in_check()
    } else {
        drawn(&root, &keys)
    })
}

/// Use the same full-window move scores as Multi-PV, with a fixed node ceiling.
pub(crate) fn diagnostic_lines(
    b: &Board,
    depth: u8,
) -> Result<Vec<(i32, Vec<Move>)>, &'static str> {
    if drawn(b, &[]) || b.checked(1 - b.side) {
        return Err("Invalid or drawn position");
    }
    let mut state = Search::new(Vec::new(), f64::INFINITY, 80_000, None, Table::new());
    state.init_evaluation(b);
    let mut root = *b;
    let mut lines = state
        .root_iteration(&mut root, depth)
        .ok_or("Diagnostic node budget exceeded")?;
    if lines.is_empty() {
        return Err("No legal moves");
    }
    lines.sort_by_key(|line| (-line.score_cp, line.mv.code()));
    Ok(lines
        .into_iter()
        .map(|line| (line.score_cp, line.pv))
        .collect())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn limited_search_replays_and_keeps_only_complete_iterations() {
        let fen = "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq -";
        let mut opt = PlayOptions {
            target_elo: Some(800),
            use_book: false,
            random: 123,
        };
        let first = play(fen, &[], 10, 0, opt).unwrap();
        assert_eq!(first.depth, 1);
        opt.target_elo = Some(1800);
        let stopped = bounded_search(fen, &[], 8, 10000, first.nodes + 1, None, opt).unwrap();
        assert_eq!(stopped.depth, 1);
        let ref1 = play(fen, &[], 1, 0, opt).unwrap();
        assert_eq!(stopped.pv, ref1.pv);
        assert_eq!(stopped.score_cp, ref1.score_cp);
        opt.use_book = true;
        assert_eq!(play(fen, &[], 10, 0, opt).unwrap().nodes, 0);
        opt.target_elo = Some(799);
        assert!(play(fen, &[], 10, 0, opt).is_err());
    }

    #[test]
    fn deadline_reserves_return_time() {
        assert_eq!(search_budget(0), 0);
        assert_eq!(search_budget(10), 10);
        assert_eq!(search_budget(650), 618);
        assert_eq!(search_budget(10_000), 9960);
    }

    #[test]
    fn emergency_mate_respects_limits_and_repetition() -> Result<(), &'static str> {
        let fen = "6k1/5ppp/8/8/8/8/2P2PPP/R1qB2K1 w - - 99 60";
        for nodes in [0, 1] {
            let r = bounded_search(fen, &[], 8, 1000, nodes, None, PlayOptions::default())?;
            assert_eq!((r.nodes, r.depth), (nodes, 0));
            assert_eq!(r.pv, ["a1a8"]);
            assert_eq!(r.score_cp, None);
            assert_eq!(r.mate_in, Some(1));
        }
        let history = [
            "6k1/5ppp/8/8/8/8/2P2PPP/R1qB2K1 w - - 91 56",
            "6k1/5ppp/8/8/8/8/2P2PPP/1RqB2K1 b - - 92 56",
            "6k1/5ppp/8/8/8/8/2Pq1PPP/1R1B2K1 w - - 93 57",
            "6k1/5ppp/8/8/8/8/2Pq1PPP/R2B2K1 b - - 94 57",
            "6k1/5ppp/8/8/8/8/2P2PPP/R1qB2K1 w - - 95 58",
            "6k1/5ppp/8/8/8/8/2P2PPP/1RqB2K1 b - - 96 58",
            "6k1/5ppp/8/8/8/8/2Pq1PPP/1R1B2K1 w - - 97 59",
            "6k1/5ppp/8/8/8/8/2Pq1PPP/R2B2K1 b - - 98 59",
        ];
        let r = bounded_search(fen, &history, 8, 1000, 0, None, PlayOptions::default())?;
        assert_eq!((r.score_cp, r.best_move), (Some(0), None));
        Ok(())
    }

    #[test]
    fn interrupted_iteration_keeps_completed_line() {
        let fen = "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq -";
        let fallback = bounded_search(fen, &[], 6, 1000, 0, None, PlayOptions::default()).unwrap();
        assert_eq!(fallback.depth, 0);
        assert!(fallback.best_move.is_some());
        let one = search(fen, &[], 1, 0).unwrap();
        let stopped = bounded_search(
            fen,
            &[],
            6,
            1000,
            one.nodes + 3,
            None,
            PlayOptions::default(),
        )
        .unwrap();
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
    #[test]
    fn wdl_cutoffs_require_matching_clock_and_non_pv_window() {
        let fen = "7k/8/8/8/8/8/4Q3/K7 b - - 0 1";
        let mut b = Board::from_fen(fen).unwrap();
        let mut state = fresh();
        state.wdl = WdlCache::parse(&format!("-1 {fen}\n1 1K6/1P2k3/7p/8/8/8/r7/3R4 w - - 0 1"));
        assert_eq!(state.wdl.0.len(), 1);
        assert_eq!(state.negamax(&mut b, 5, 1, 0, 1), Some(-28000));
        assert_eq!(state.nodes, 1);
        assert_eq!(state.wdl.cutoff(&b, b.key, -INF, INF), None);
        b.half = 1;
        assert_eq!(state.wdl.cutoff(&b, b.key, 0, 1), None);
    }
    #[cfg(feature = "fork-frontier")]
    #[test]
    fn optional_fork_survives_at_the_horizon_and_restores_after_interrupt() {
        let mut b = Board::from_fen("8/8/3r4/k3N2K/8/8/7P/8 w - - 0 1").unwrap();
        let before = b;
        let mut state = fresh();
        state.init_evaluation(&b);
        state.limit = 1;
        assert_eq!(state.negamax(&mut b, 0, 0, -INF, INF), None);
        assert_eq!(b, before);
        assert!(!state.probing_fork);
        state.limit = 10000;
        assert!(state.negamax(&mut b, 0, 0, -INF, INF).unwrap() > 0);
        assert_eq!(state.frames[0].pv[0].uci(), "e5c4");
        assert_eq!(b, before);
        assert!(!state.probing_fork);
    }

    fn fresh() -> Search<'static> {
        Search::new(Vec::new(), f64::INFINITY, MAX_NODES, None, Table::new())
    }

    #[cfg(all(feature = "uci-hints", not(target_arch = "wasm32")))]
    #[test]
    fn a_previous_move_orders_but_cannot_cut_off_a_new_search() {
        let fen = "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq -";
        let mut b = Board::from_fen(fen).unwrap();
        let hint = Move {
            from: 1,
            to: 16,
            kind: N,
            promote: 0,
        };
        let mut state = fresh();
        let prior = Table::new();
        prior.store(TTEntry {
            zobrist_key: b.key,
            best_move: hint.code(),
            depth: 40,
            halfmove: 0,
            score: 20_000,
            flag: Flag::Exact,
        });
        state.prior = Some(prior);
        let value = state.negamax(&mut b, 2, 1, -1000, 1000).unwrap();
        assert!(value.abs() < 1000);
        assert_eq!(state.frames[1].moves[0].mv.uci(), "b1a3");
        assert!(state.nodes > 1);
    }

    #[cfg(all(feature = "uci-hints", not(target_arch = "wasm32")))]
    #[test]
    fn native_sessions_own_and_release_the_previous_table() {
        let fen = "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq -";
        let mut game = UciSession::default();
        let stop = AtomicBool::new(false);
        let first = game.search(fen, &[], 4, 10000, 5000, &stop).unwrap();
        let table = game.previous.as_ref().unwrap();
        assert!(table.probe(Board::from_fen(fen).unwrap().key).is_some());
        let mut next = UciSession::default();
        assert!(next.previous.is_none());
        let cold = next.search(fen, &[], 4, 10000, 5000, &stop).unwrap();
        assert_eq!(first.pv, cold.pv);
        assert_eq!(first.nodes, cold.nodes);
        stop.store(true, Ordering::Release);
        assert_eq!(
            game.search(fen, &[], 4, 10000, 5000, &stop).unwrap().depth,
            0
        );
        assert!(game.previous.is_none());
    }

    #[test]
    #[cfg(feature = "reply-ordering")]
    fn counter_uses_promoted_piece_and_actual_predecessor() {
        let mut b = Board::from_fen("4k3/8/8/8/8/8/4P3/4K3 w - -").unwrap();
        let context = reply_context(Move {
            from: 48,
            to: 56,
            kind: P,
            promote: R,
        });
        assert_eq!(context, R * 64 + 56);
        let mut state = fresh();
        let mut legal = Vec::new();
        b.legal_moves(|mv| legal.push(mv));
        let reply = *legal.iter().find(|mv| mv.uci() == "e2e4").unwrap();
        state.frames[1].previous = Some(context);
        state.cutoff(b.side, 1, reply, 3);
        state.frames[1].killers = [0; 2];
        let priority = |state: &mut Search<'_>| {
            state.order(&b, 1, 0, false);
            state.frames[1]
                .moves
                .iter()
                .find(|m| m.mv.code() == reply.code())
                .unwrap()
                .priority
        };
        let with_counter = priority(&mut state);
        state.frames[1].previous = None;
        assert_eq!(with_counter - priority(&mut state), 8000);
    }

    #[test]
    #[cfg(feature = "hybrid-eval")]
    fn hybrid_is_bounded_and_preserves_sparse_endings() {
        if !cfg!(gma_starter_net) {
            return;
        }
        for fen in [
            "rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq -",
            "8/4k3/8/4K3/4P3/8/8/8 w - -",
        ] {
            let b = Board::from_fen(fen).unwrap();
            let mut state = fresh();
            state.init_evaluation(&b);
            if state.pawn_ending {
                assert_eq!(state.evaluate(&b), 0);
            } else {
                let static_cp = crate::eval::evaluate(&b);
                let neural_cp = crate::nnue::embedded().unwrap().evaluate(&b);
                assert_eq!(
                    state.evaluate(&b),
                    static_cp + (neural_cp - static_cp).clamp(-240, 240) / 8
                );
            }
        }
    }

    #[test]
    fn exchange_accounts_for_pins_xrays_ep_and_promotions() {
        for (fen, uci, expected) in [
            ("6k1/8/4p3/3r4/8/8/8/3Q2K1 w - -", "d1d5", -400),
            ("4k3/8/4p3/3r4/8/8/8/3QR1K1 w - -", "d1d5", 500),
            ("3r2k1/8/8/3p4/8/8/3R4/3Q2K1 w - -", "d2d5", 100),
            ("3r2k1/8/8/3pP3/8/8/8/6K1 w - d6", "e5d6", 0),
            ("1r4k1/P7/8/8/8/8/8/6K1 w - -", "a7b8q", 1300),
            ("1r4k1/P7/8/8/8/8/8/6K1 w - -", "a7b8n", 720),
            ("8/8/4k3/3p4/2B5/8/8/3Q2K1 w - -", "d1d5", 100),
        ] {
            let mut b = Board::from_fen(fen).unwrap();
            let mut moves = Vec::new();
            b.legal_moves(|mv| moves.push(mv));
            let mv = moves.into_iter().find(|m| m.uci() == uci).unwrap();
            assert_eq!(
                b.exchange(mv, victim(&b, mv).unwrap()),
                expected,
                "{fen}: {uci}"
            );
        }
    }

    #[test]
    #[cfg(feature = "razoring")]
    fn razor_checks_tactics_and_preserves_pv_and_endings() {
        let mut b =
            Board::from_fen("rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 4 3").unwrap();
        let mut cut = fresh();
        assert!(cut.negamax(&mut b, 2, 1, 800, 801).unwrap() <= 800);
        assert_eq!(cut.nodes, 1);
        for (half, extensions) in [(0, 0), (1, 1)] {
            let mut forcing = fresh();
            let mut line = b;
            line.half = half;
            forcing.extensions = extensions;
            forcing.negamax(&mut line, 2, 1, 800, 801).unwrap();
            assert!(forcing.nodes > 1);
        }
        for (a, beta) in [(800, 1000), (MATE_BOUND - 2, MATE_BOUND - 1)] {
            let mut wide = fresh();
            wide.negamax(&mut b, 1, 1, a, beta).unwrap();
            assert!(wide.nodes > 1);
        }
        let mut sparse = Board::from_fen("6k1/8/8/8/8/8/5R2/6K1 w - - 1 5").unwrap();
        let mut end = fresh();
        end.negamax(&mut sparse, 1, 1, 1500, 1501).unwrap();
        assert!(end.nodes > 1);
        let mut target =
            Board::from_fen("rnb1kbnr/ppp1pppp/8/3q4/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 1 5")
                .unwrap();
        let original = target;
        let mut recovered = fresh();
        assert!(recovered.negamax(&mut target, 1, 1, 600, 601).unwrap() > 600);
        assert_eq!(recovered.frames[1].pv[0].uci(), "e4d5");
        assert_eq!(target, original);
    }

    #[test]
    #[cfg(feature = "probcut")]
    fn probcut_verifies_capture_and_restores_cancelled_probes() {
        let mut target =
            Board::from_fen("rnb1kbnr/ppp1pppp/8/3q4/4P3/8/PPPP1PPP/RNBQKBNR w KQkq -").unwrap();
        let original = target;
        for limit in [0, 1, MAX_NODES] {
            let mut s = fresh();
            s.init_evaluation(&target);
            let before = s.evaluate(&target);
            s.limit = limit;
            let probe = s.capture_probe(&mut target, 5, 1, 450);
            assert_eq!(probe, if limit == MAX_NODES { Some(true) } else { None });
            assert_eq!(target, original);
            assert!(s.path.is_empty());
            assert_eq!(s.evaluate(&target), before);
        }
    }

    #[test]
    fn losing_capture_pruned_unless_it_checks() {
        for (king, expected_nodes) in [("6k1", 1), ("7k", 1), ("3k4", 2)] {
            // Queen takes d5, where the e6 pawn can take it back. With Kd8
            // this is a check, so qsearch must visit it despite negative SEE.
            let mut b = Board::from_fen(&format!("{king}/8/4p3/3r4/8/8/8/3Q2K1 w - -")).unwrap();
            let mut state = fresh();
            state.negamax(&mut b, 0, 0, -INF, INF).unwrap();
            if expected_nodes == 1 {
                assert_eq!(state.nodes, 1);
            } else {
                assert!(state.nodes >= 2);
            }
        }
    }

    #[test]
    fn pruning_preserves_stalemates_and_tactical_move_generation() {
        for fen in [
            "7k/5K1p/7P/8/8/8/8/7R b - -",
            "4k3/1P6/8/8/8/8/6p1/4K3 w - -",
            "4k3/8/8/3pP3/8/8/8/4K3 w - d6",
            "r3k2r/8/8/8/8/8/8/R3K2R w KQkq -",
            "r3k2r/p1ppqpb1/bn2pnp1/3PN3/1p2P3/2N2Q1p/PPPBBPPP/R3K2R w KQkq -",
        ] {
            let mut b = Board::from_fen(fen).unwrap();
            let mut expected = vec![];
            b.pseudo_moves(|mv| {
                if victim(&b, mv).is_some() || mv.promote != 0 {
                    expected.push(mv.code());
                }
            });
            let mut tactical = vec![];
            b.generate(true, |mv| tactical.push(mv.code()));
            assert_eq!(tactical, expected);
            if b.free_push() && !b.in_check() {
                assert!(first_legal(&mut b).is_some());
            }
            if first_legal(&mut b).is_none() {
                for depth in 0..=3 {
                    assert_eq!(fresh().negamax(&mut b, depth, 1, -1001, -1000), Some(0));
                }
            }
        }
    }

    #[test]
    fn game_history_and_search_loops_have_separate_thresholds() -> Result<(), &'static str> {
        let mut path = vec![15, 0, 21, 15, 2, 8, 9, 9, 9, 0];
        let capacity = path.capacity();
        compact_history(&mut path);
        assert_eq!(path, [0, 0, 9, 9, 15, 15]);
        assert_eq!(path.capacity(), capacity);
        let mut b = Board::from_fen("7k/8/8/8/8/8/4Q3/K7 w - -")?;
        let mut state = Search::new(
            vec![b.repetition_key()],
            f64::INFINITY,
            MAX_NODES,
            None,
            Table::new(),
        );
        assert!(state.path.is_empty());
        state.path.push(b.repetition_key());
        assert_eq!(state.negamax(&mut b, 2, 4, -INF, INF), Some(0));
        assert_eq!(state.repetitions, 1);
        Ok(())
    }

    #[test]
    fn null_probe_clears_ep_and_isolates_history() {
        let ep = Board::from_fen("4k3/8/8/3pP3/8/8/8/4K3 w - d6").unwrap();
        let passed = ep.null_child();
        assert_eq!(passed.to_fen(), "4k3/8/8/3pP3/8/8/8/4K3 b - - 0 1");
        assert_eq!(passed.compute_key(), passed.key);
        assert!(!ep.has_non_pawn_material());

        let mut b = Board::from_fen("7k/8/8/8/8/8/4Q3/K7 w - -").unwrap();
        let saved = b;
        let mut state = fresh();
        state.path.push(b.null_child().key);
        assert_eq!(state.negamax(&mut b, 4, 1, 99, 100), Some(100));
        assert_eq!(state.nodes, 2);
        assert_eq!(state.repetitions, 0);
        assert_eq!(b, saved);
        assert_eq!(state.null_floor, None);
        state.limit = state.nodes + 1;
        assert_eq!(state.negamax(&mut b, 4, 1, 99, 100), None);
        assert_eq!(state.path, vec![b.null_child().key]);
        assert_eq!(state.null_floor, None);
        assert_eq!(b, saved);
    }

    #[test]
    fn exact_pawn_scores_are_local_to_the_solved_ending() {
        let ending = Board::from_fen("8/4k3/8/4K3/4P3/8/8/8 w - -").unwrap();
        let race = Board::from_fen("8/8/4kpp1/8/5PP1/6K1/8/8 b - - 2 52").unwrap();
        let mut state = fresh();
        state.init_evaluation(&ending);
        assert!(state.pawn_ending);
        assert_eq!(state.evaluate(&ending), 0);
        let mut racing = fresh();
        racing.init_evaluation(&race);
        assert!(!racing.pawn_ending);
        assert_eq!(
            racing.evaluate(&race),
            racing
                .nnue
                .score(&race)
                .unwrap_or_else(|| crate::eval::evaluate(&race))
        );
    }

    #[test]
    fn capture_into_solved_ending_distinguishes_two_recaptures() -> Result<(), &'static str> {
        // Kxb5 draws with the rook pawn. axb5 wins with a b-pawn.
        let fen = "8/8/p7/kN6/4K3/8/8/8 b - - 0 1";
        for depth in [1, 4, 8] {
            let result = search(fen, &[], depth, 0)?;
            assert_eq!(result.best_move.as_deref(), Some("a6b5"));
            let roots = search_multi_pv(fen, &[], depth, 0, 16)?;
            for (mv, win) in [("a6b5", true), ("a5b5", false)] {
                let line = roots
                    .lines
                    .iter()
                    .find(|r| r.mv.uci() == mv)
                    .ok_or("Missing line")?;
                if win {
                    assert!(line.score_cp > 0);
                } else {
                    assert_eq!(line.score_cp, 0);
                }
            }
        }
        Ok(())
    }

    #[test]
    fn no_null_cutoff_in_pawn_endings_or_stalemate() {
        let mut pawn = Board::from_fen("7k/8/8/8/8/8/4P3/K7 w - -").unwrap();
        let mut state = fresh();
        // Initialize the actual root as the worker does. Otherwise the
        // test looks like a capture from an unsolved root at ply one.
        state.init_evaluation(&pawn);
        state.negamax(&mut pawn, 4, 1, -1001, -1000).unwrap();
        assert!(state.nodes > 2);
        let mut stalemate = Board::from_fen("7k/5K1p/7P/8/8/8/8/7R b - -").unwrap();
        assert_eq!(stalemate.perft(1), 0);
        assert_eq!(fresh().negamax(&mut stalemate, 4, 1, -1001, -1000), Some(0));
    }

    #[test]
    fn aspiration_retries_both_directions_and_preserves_board() {
        let mut b =
            Board::from_fen("rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq -").unwrap();
        let saved = b;
        // Full root reference, every move independently gets a full window.
        let mut reference = -INF;
        let mut moves = vec![];
        b.legal_moves(|mv| moves.push(mv));
        for mv in moves {
            let undo = b.make_move(mv);
            reference = reference.max(-fresh().negamax(&mut b, 1, 1, -INF, INF).unwrap());
            b.unmake_move(undo);
        }
        for previous in [-1200, 1200] {
            let mut state = fresh();
            assert_eq!(state.iteration(&mut b, 2, previous), Some(reference));
            assert_eq!(state.frames[0].pv.len(), 2);
            assert_eq!(state.table.probe(b.key).unwrap().flag, Flag::Exact);
            assert_eq!(b, saved);
            assert!(state.path.is_empty());
        }
    }

    #[test]
    fn extensions_and_reductions_are_bounded() {
        assert_eq!(REDUCTIONS[2][100], 0);
        assert_eq!(REDUCTIONS[12][3], 0);
        assert_eq!(REDUCTIONS[3][4], 1);
        assert!(REDUCTIONS[10][50] > REDUCTIONS[5][5]);
        for depth in 3..REDUCTIONS.len() {
            assert!(REDUCTIONS[depth][255] as usize <= depth - 2);
        }
        // Ordinary checks receive an extension. In a lone-major ending,
        // bound forcing sequences to let the king approach within the horizon.
        for (fen, effective_depth) in [
            ("4r1k1/8/8/8/8/8/1P6/4K3 w - -", 2),
            ("4r1k1/8/8/8/8/8/8/4K3 w - -", 1),
        ] {
            let mut b = Board::from_fen(fen).unwrap();
            let mut state = fresh();
            assert!(b.in_check());
            state.iteration(&mut b, 1, 0).unwrap();
            assert_eq!(state.table.probe(b.key).unwrap().depth, effective_depth);
            assert_eq!(state.extensions, 0);
            assert!(state.frames[0].pv.len() >= effective_depth as usize);
        }
    }
}
