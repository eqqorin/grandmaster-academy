//! Strength and style affect move choice only. Analysis, training and UCI
//! always see the unmodified position scores.
use crate::{
    board::*,
    buffer::{Buffer, MAX_MOVES},
    eval,
    movegen::attacks,
    search::{self, RootLine, MATE_BOUND, MATE_SCORE, VALUE},
    Move,
};

#[derive(Debug, Clone)]
pub struct BotMove {
    pub best_move: String,
    pub score_cp: Option<i32>,
    pub mate_in: Option<i32>,
    pub pv: Vec<String>,
    pub depth: u8,
    pub nodes: u64,
    pub simulated_think_ms: u32,
    pub source: &'static str,
}
impl BotMove {
    fn from_line(l: &RootLine, depth: u8, nodes: u64, ms: u32) -> Self {
        let s = l.score_cp;
        let mate = s.abs() >= MATE_BOUND;
        Self {
            best_move: l.mv.uci(),
            score_cp: (!mate).then_some(s),
            mate_in: mate.then_some(s.signum() * ((MATE_SCORE - s.abs() + 1) / 2)),
            pv: l.pv.iter().map(|m| m.uci()).collect(),
            depth,
            nodes,
            simulated_think_ms: ms,
            source: "search",
        }
    }
}

// The caller provides one uniform draw in [0,1), so match runs are reproducible
// and browser requests need neither a system RNG nor an extra WASM dependency.
fn sample(weights: &[f64], roll: f64) -> usize {
    let mut at = roll * weights.iter().sum::<f64>();
    let mut last = 0;
    for (i, &w) in weights.iter().enumerate() {
        if w <= 0.0 {
            continue;
        }
        last = i;
        if at < w {
            return i;
        }
        at -= w;
    }
    last
}
pub fn temperature(target_elo: u16) -> f64 {
    let x = (f64::from(target_elo.clamp(600, 2500)) - 600.0) / 1900.0;
    285.0 * (-4.65 * x).exp()
}
fn developed(b: &Board, m: Move) -> bool {
    matches!(m.kind, N | B) && b.full <= 12 && m.from / 8 == 7 * b.side && m.to / 8 != m.from / 8
}
fn recapture_square(b: &Board, previous: Option<Board>) -> Option<usize> {
    let last = previous?;
    if last.side == b.side || last.occ[b.side].count_ones() != b.occ[b.side].count_ones() + 1 {
        return None;
    }
    let arrived = b.occ[last.side] & !last.occ[last.side];
    (arrived.count_ones() == 1).then_some(arrived.trailing_zeros() as usize)
}

#[derive(Clone, Copy, Debug, Default)]
struct Traits {
    recapture: bool,
    check: bool,
    capture: bool,
    natural: f64,
    queen_loss: bool,
}
fn traits(b: &Board, m: Move, recap: Option<usize>, elo: u16) -> Traits {
    let mut child = *b;
    let _ = child.make_move(m);
    let victim = search::victim(b, m);
    let capture = victim.is_some();
    let recapture = capture && recap == Some(m.to);
    let check = child.in_check();
    let mut prior = 0.0;
    if recapture {
        prior += 1.05
    }
    if check {
        prior += 0.42
    }
    if developed(b, m) {
        prior += 0.65
    }
    let relative = |sq: usize| (sq ^ (56 * b.side)) / 8;
    if elo < 1400 && !capture && !check && m.promote == 0 && relative(m.to) < relative(m.from) {
        prior -= if matches!(m.kind, B | Q) && m.from.abs_diff(m.to) >= 21 && m.from % 8 != m.to % 8
        {
            1.2
        } else {
            0.55
        }
    }
    // SEE filters pinned attackers and accounts for immediate recaptures.
    // Count all queens, including a queen left exposed by moving its defender.
    let credit = victim.map_or(0, |v| VALUE[v]) + VALUE[m.promote] - VALUE[P];
    let mut queens = child.pieces[b.side][Q];
    let mut queen_loss = false;
    while queens != 0 {
        let sq = crate::movegen::pop(&mut queens);
        if child.see(sq) - credit >= 400 {
            queen_loss = true;
            break;
        }
    }
    Traits {
        recapture,
        check,
        capture,
        natural: prior * (2500 - elo.min(2500)) as f64 / 1900.0,
        queen_loss,
    }
}

fn pacing(t: &Traits, gap: i32, forced: bool, check: bool, seed: u32) -> u32 {
    let jitter = seed % 240;
    if forced || (t.recapture && gap > 60) {
        280 + jitter
    } else if check || gap < 30 && (t.capture || t.check) {
        1450 + jitter * 3
    } else if t.recapture {
        480 + jitter
    } else {
        740 + jitter * 2
    }
}

#[derive(Clone, Copy, PartialEq, Eq, Debug)]
pub enum BotPersona {
    AcademyGuide,
    TacticalChallenger,
    PositionalStrategist,
    EndgameProfessor,
    GmBoss,
}

impl BotPersona {
    pub fn parse(id: &str) -> Result<Self, &'static str> {
        Ok(match id {
            "guide" => Self::AcademyGuide,
            "tactical" => Self::TacticalChallenger,
            "positional" => Self::PositionalStrategist,
            "professor" => Self::EndgameProfessor,
            "boss" => Self::GmBoss,
            _ => return Err("Unknown coach"),
        })
    }
    pub fn range(self) -> (u16, u16) {
        match self {
            Self::AcademyGuide => (800, 1200),
            Self::TacticalChallenger => (1400, 1800),
            Self::PositionalStrategist => (1600, 2100),
            Self::EndgameProfessor => (1800, 2300),
            Self::GmBoss => (2900, 2900),
        }
    }
    // A bounded, root-only correction in centipawns. Keep TT scores and
    // analysis comparable across styles and never modify a mate distance.
    fn bias(self, b: &Board, m: Move, ahead: bool) -> i32 {
        let mut child = *b;
        let _ = child.make_move(m);
        let take = search::victim(b, m);
        let us = b.side;
        let sign = if us == 0 { 1 } else { -1 };
        let (f, _) = eval::coefficients(&child);
        let term = |i: usize| i32::from(f[i]) * sign;
        let attack = (eval::RING..eval::DANGER).map(term).sum::<i32>();
        let value = match self {
            Self::AcademyGuide => {
                let center = 0x0000_0018_1800_0000u64;
                let central = if m.kind == P {
                    center & (1 << m.to)
                } else {
                    attacks(m.kind, m.to, child.occ[0] | child.occ[1]) & center
                };
                20 * developed(b, m) as i32
                    + 30 * (m.kind == K && m.from.abs_diff(m.to) == 2) as i32
                    + 6 * central.count_ones() as i32
                    + 14 * (m.kind == P && central != 0) as i32
                    - 12 * (b.full <= 8 && m.kind == Q && take.is_none()) as i32
            }
            Self::TacticalChallenger => {
                5 * attack
                    + 8 * term(eval::OPEN)
                    + 4 * term(eval::SEMI_OPEN)
                    + 16 * i32::from(child.in_check())
                    + 5 * i32::from(take.is_some())
            }
            Self::PositionalStrategist => {
                6 * term(eval::CONNECTED)
                    - 9 * (term(eval::ISOLATED) + term(eval::DOUBLED) + term(eval::BACKWARD))
                    + 15 * term(eval::OUTPOST)
                    + 14 * term(eval::BISHOP_PAIR)
                    - 5 * term(eval::SHIELD_GAP)
                    - (0..4)
                        .map(|i| i32::from(f[eval::MOBILITY + i]) * (-sign))
                        .sum::<i32>()
                    + if take == Some(Q) {
                        12
                    } else if take.is_some() {
                        4
                    } else {
                        0
                    }
            }
            Self::EndgameProfessor if ahead => {
                let traded = take.is_some_and(|v| v != P);
                let exchange = matches!(m.kind, N | B | R | Q)
                    && child.attackers_to(m.to)[m.kind] != 0
                    && child.see(m.to) == 0;
                20 * traded as i32 + 16 * (take == Some(Q)) as i32 + 10 * exchange as i32
            }
            _ => 0,
        };
        value.clamp(-45, 45)
    }
}

const MAX_CHOICES: usize = 18;

fn limits(elo: u16) -> (u8, usize, u64) {
    match elo {
        600..=999 => (1, MAX_CHOICES, 8000),
        1000..=1399 => (2, 12, 12000),
        1400..=1799 => (3, 8, 18000),
        1800..=2099 => (4, 7, 42000),
        2100..=2299 => (5, 6, 110000),
        _ => (6, 5, 260000),
    }
}

pub(crate) fn choose(
    root: &Board,
    previous: Option<Board>,
    lines: &[RootLine],
    k: usize,
    persona: BotPersona,
    elo: u16,
    seed: u32,
) -> (usize, u32) {
    let recap = recapture_square(root, previous);
    let best = lines[0].score_cp;
    let mut choices = Buffer::<_, MAX_CHOICES>::new((0, Traits::default()));
    for (i, l) in lines.iter().enumerate() {
        if best >= MATE_BOUND && l.score_cp != best {
            break;
        }
        if best > -MATE_BOUND && l.score_cp <= -MATE_BOUND {
            break;
        }
        let t = traits(root, l.mv, recap, elo);
        if elo >= 1200 && t.queen_loss && l.score_cp < MATE_BOUND {
            continue;
        }
        choices.push((i, t));
        if choices.len() >= k.min(MAX_CHOICES) {
            break;
        }
    }
    // Heavy pressure: if every non-mating alternative drops the queen,
    // prefer the best defense. Never reject the sole evasion.
    if choices.is_empty() {
        choices.push((0, traits(root, lines[0].mv, recap, elo)))
    }
    let baseline = lines[choices[0].0].score_cp;
    let mut weights = Buffer::<_, MAX_CHOICES>::new(0.0);
    for (i, t) in choices.iter() {
        let l = &lines[*i];
        let bias = if l.score_cp.abs() >= MATE_BOUND {
            0
        } else {
            persona.bias(root, l.mv, best >= 50 && l.score_cp >= 50)
        };
        weights
            .push((f64::from(l.score_cp - baseline + bias) / temperature(elo) + t.natural).exp());
    }
    let (index, t) = &choices[sample(&weights, unit(seed))];
    let gap = lines.get(1).map_or(1000, |l| best - l.score_cp);
    (
        *index,
        pacing(
            t,
            gap,
            lines.len() == 1,
            root.in_check(),
            seed.rotate_left(11),
        ),
    )
}
fn unit(seed: u32) -> f64 {
    f64::from(seed) / 4294967296.0
}

/// Recommended bands are coaching presets. Custom practice spans 600–2500.
/// No rating reduction, sampling or added think delay is applied to GM Boss.
pub fn select_human_move(
    fen: &str,
    history: &[&str],
    persona: BotPersona,
    target_elo: u16,
    seed: u32,
) -> Result<Option<BotMove>, &'static str> {
    let boss = persona == BotPersona::GmBoss;
    if if boss {
        target_elo != 2900
    } else {
        !(600..=2500).contains(&target_elo)
    } {
        return Err("Invalid target Elo");
    }
    let (root, path, last) = search::position(fen, history)?;
    if search::drawn(&root, &path) {
        return Ok(None);
    }
    if let Some(mv) = (!path.contains(&root.repetition_key()))
        .then(|| opening(&root, persona, target_elo, seed))
        .flatten()
    {
        return Ok(Some(BotMove {
            best_move: mv.uci(),
            pv: vec![mv.uci()],
            depth: 0,
            nodes: 0,
            score_cp: None,
            mate_in: None,
            source: "book",
            simulated_think_ms: if boss { 0 } else { 240 + seed % 240 },
        }));
    }
    if boss {
        let r = search::search(fen, history, 64, 0)?;
        return Ok(r.best_move.map(|best_move| BotMove {
            best_move,
            pv: r.pv,
            depth: r.depth,
            nodes: r.nodes,
            score_cp: r.score_cp,
            mate_in: r.mate_in,
            source: "search",
            simulated_think_ms: 0,
        }));
    }
    let (depth, k, nodes) = limits(target_elo);
    let ranked = search::ranked_roots(root, path, depth, 1200, nodes, usize::MAX)?;
    if ranked.lines.is_empty() {
        return Ok(None);
    }
    let (i, ms) = choose(&root, last, &ranked.lines, k, persona, target_elo, seed);
    Ok(Some(BotMove::from_line(
        &ranked.lines[i],
        ranked.depth,
        ranked.nodes,
        ms,
    )))
}

// The small supplemental book uses the same legal-move decoder as the main
// repertoire. Only Tactical Challenger consults the gambit continuations.
fn opening(b: &Board, persona: BotPersona, elo: u16, seed: u32) -> Option<Move> {
    use crate::book::{choose, STARTER};
    if persona == BotPersona::GmBoss {
        return choose(STARTER, b, seed);
    }
    let mut moves = Buffer::<_, { 2 * MAX_MOVES }>::new(Move::EMPTY);
    let mut weights = Buffer::<_, { 2 * MAX_MOVES }>::new(0.0);
    let mut add_book = |book| {
        for &(_, m, w) in crate::book::entries(book, b).iter() {
            if elo >= 1200 && traits(b, m, None, elo).queen_loss {
                continue;
            }
            let (bytes, len) = m.uci_bytes();
            let scale = match (persona, &bytes[..len]) {
                (BotPersona::AcademyGuide, b"e2e4" | b"e7e5") => 32.0,
                (
                    BotPersona::AcademyGuide,
                    b"g1f3" | b"b8c6" | b"f1c4" | b"f8c5" | b"e1g1" | b"e8g8",
                ) => 5.0,
                (BotPersona::TacticalChallenger, b"e2e4" | b"c7c5" | b"e7e5") => 4.0,
                (BotPersona::TacticalChallenger, b"f2f4" | b"b2b4" | b"b7b5" | b"c2c3") => 9.0,
                (
                    BotPersona::PositionalStrategist,
                    b"d2d4" | b"c2c4" | b"d7d5" | b"c7c6" | b"e7e6",
                ) => 18.0,
                (BotPersona::EndgameProfessor, b"d2d4" | b"d7d5" | b"g1f3" | b"g8f6") => 6.0,
                _ => 1.0,
            };
            moves.push(m);
            weights.push(f64::from(w) * scale);
        }
    };
    add_book(STARTER);
    if persona == BotPersona::TacticalChallenger {
        add_book(include_bytes!("../book/gambits.bin"));
    }
    if moves.is_empty() {
        None
    } else {
        Some(moves[sample(&weights, unit(seed))])
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    const START: &str = "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1";
    fn legal(b: &Board, uci: &str) -> Move {
        let mut found = None;
        let mut c = *b;
        c.legal_moves(|m| {
            if m.uci() == uci {
                found = Some(m)
            }
        });
        found.unwrap_or_else(|| panic!("Missing {uci} in {}", b.to_fen()))
    }
    #[test]
    fn root_order_and_every_principal_variation_are_legal() {
        for fen in [
            START,
            "4k3/P7/8/3pP3/8/8/8/4K3 w - d6 0 18",
            "r3k2r/8/8/8/8/8/8/R3K2R b KQkq - 0 20",
        ] {
            let mut b = Board::from_fen(fen).unwrap();
            let all = search::search_multi_pv(fen, &[], 2, 0, 256).unwrap();
            assert_eq!(all.depth, 2);
            assert_eq!(all.lines.len(), b.perft(1) as usize);
            let mut seen = std::collections::HashSet::new();
            assert!(all.lines.windows(2).all(|p| p[0].score_cp >= p[1].score_cp));
            for l in &all.lines {
                assert_eq!(l.mv.uci(), l.pv[0].uci());
                assert!(seen.insert(l.mv.uci()));
                let mut replay = b;
                for &m in &l.pv {
                    let _ = replay.make_move(legal(&replay, &m.uci()));
                }
            }
            let top = search::search_multi_pv(fen, &[], 2, 0, 5).unwrap();
            assert_eq!(top.lines.len(), 5);
            for (l, r) in top.lines.iter().zip(&all.lines) {
                assert_eq!(l.mv.uci(), r.mv.uci());
            }
            let stopped = search::ranked_roots(b, vec![], 6, 0, 1, 8).unwrap();
            assert_eq!(stopped.depth, 0);
            assert_eq!(stopped.lines.len(), 8);
        }
        assert!(search::search_multi_pv(START, &[], 1, 1, 0).is_err());
    }
    #[test]
    fn hanging_queen_is_removed_even_outside_first_k() {
        let b = Board::from_fen("4k3/8/8/8/8/4n3/6P1/3Q2K1 w - - 0 19").unwrap();
        let mv = legal(&b, "g2g3");
        let safe = legal(&b, "d1d4");
        assert!(traits(&b, mv, None, 1200).queen_loss);
        assert!(!traits(&b, safe, None, 1200).queen_loss);
        let lines = [mv, safe].map(|mv| RootLine {
            mv,
            score_cp: 0,
            pv: vec![mv],
        });
        for seed in [0, 1, 551, u32::MAX] {
            assert_eq!(
                choose(&b, None, &lines, 1, BotPersona::AcademyGuide, 1200, seed).0,
                1
            );
            assert_eq!(
                choose(
                    &b,
                    None,
                    &lines[..1],
                    1,
                    BotPersona::AcademyGuide,
                    1200,
                    seed
                )
                .0,
                0
            );
        }
        let b = Board::from_fen("4k3/8/4p3/8/8/8/8/3Q2K1 w - - 0 19").unwrap();
        assert!(traits(&b, legal(&b, "d1d5"), None, 1200).queen_loss);
    }
    #[test]
    fn opening_weights_distinguish_the_personas() {
        let b = Board::from_fen(START).unwrap();
        let after = Board::from_fen("rnbqkbnr/pppp1ppp/8/4p3/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 0 2")
            .unwrap();
        let count = |b: &Board, p, allowed: &[&str]| {
            (0..100)
                .filter(|n| {
                    allowed.contains(&opening(b, p, 1600, n * 42000000).unwrap().uci().as_str())
                })
                .count()
        };
        assert!(count(&b, BotPersona::AcademyGuide, &["e2e4"]) > 85);
        assert!(count(&b, BotPersona::PositionalStrategist, &["d2d4", "c2c4"]) > 85);
        assert!(count(&after, BotPersona::TacticalChallenger, &["f2f4"]) > 50);
        let ahead = Board::from_fen("3q2k1/8/8/8/8/8/8/3Q2K1 w - -").unwrap();
        let trade = legal(&ahead, "d1d8");
        assert!(
            BotPersona::EndgameProfessor.bias(&ahead, trade, true)
                > BotPersona::EndgameProfessor.bias(&ahead, trade, false)
        );
    }
    #[test]
    fn naturalness_looks_at_real_last_capture_and_relative_direction() {
        let prev = Board::from_fen("4k3/8/4p3/3P4/2P5/8/8/4K3 b - - 0 12").unwrap();
        let b = Board::from_fen("4k3/8/8/3p4/2P5/8/8/4K3 w - - 0 13").unwrap();
        let m = legal(&b, "c4d5");
        let t = traits(&b, m, recapture_square(&b, Some(prev)), 900);
        assert!(t.recapture && t.natural > 0.0);
        assert!(pacing(&t, 90, false, false, 3) < pacing(&t, 0, false, true, 3));
        for (fen, uci) in [
            ("4k3/8/8/3B4/8/8/8/4K3 w - - 0 18", "d5a2"),
            ("4k3/8/8/8/3b4/8/8/4K3 b - - 0 18", "d4a7"),
        ] {
            let b = Board::from_fen(fen).unwrap();
            let mv = legal(&b, uci);
            assert!(traits(&b, mv, None, 800).natural < 0.0);
            assert_eq!(traits(&b, mv, None, 1400).natural, 0.0);
        }
        assert!((600..2500).all(|n| temperature(n) > temperature(n + 1)));
    }
    #[test]
    fn terminal_and_repetition_never_enter_book() {
        for fen in [
            "7k/6Q1/6K1/8/8/8/8/8 b - - 0 12",
            "7k/5K2/6Q1/8/8/8/8/8 b - - 0 12",
            "7k/8/8/8/8/8/8/K7 w - - 0 1",
        ] {
            assert!(
                select_human_move(fen, &[], BotPersona::AcademyGuide, 800, 0)
                    .unwrap()
                    .is_none()
            );
        }
        assert!(
            select_human_move(START, &[START, START, START], BotPersona::GmBoss, 2900, 0)
                .unwrap()
                .is_none()
        );
    }
}
