//! Reproducible color-reversed self-play. No simulated delay or network I/O.
use gma_engine::{
    personality::{select_human_move, BotPersona},
    Board,
};
use std::{
    sync::mpsc,
    thread,
    time::{Duration, Instant},
};
const START: &str = "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1";
const OPENINGS: &[&str] = &[
    "",
    "e2e4 e7e5 g1f3 b8c6 f1c4 g8f6",
    "d2d4 d7d5 c2c4 e7e6 g1f3 g8f6",
    "e2e4 c7c5 g1f3 b8c6 d2d4 c5d4 f3d4 g7g6",
    "c2c4 e7e5 b1c3 b8c6",
    "e2e4 c7c6 d2d4 d7d5 e4d5 c6d5",
    "g1f3 d7d5 d2d4 g8f6 c2c4 c7c6",
    "d2d4 g8f6 c2c4 g7g6 b1c3 f8g7",
    "e2e4 e7e5 g1f3 g8f6 f3e5 d7d6",
    "d2d4 d7d5 c1f4 g8f6 e2e3 c7c5",
    "b2b3 e7e5 c1b2 b8c6",
    "e2e4 e7e6 d2d4 d7d5 b1c3 g8f6",
];
fn apply(board: &mut Board, uci: &str) {
    let mut found = None;
    board.legal_moves(|m| {
        if m.uci() == uci {
            found = Some(m)
        }
    });
    let m = found.unwrap_or_else(|| panic!("Illegal move {uci} in {}", board.to_fen()));
    let _ = board.make_move(m);
    assert_eq!(*board, Board::from_fen(&board.to_fen()).unwrap());
}
fn play(ratings: [u16; 2], pair: usize, tick: &mpsc::Sender<()>) -> (usize, usize, bool) {
    let mut board = Board::from_fen(START).unwrap();
    let mut history = Vec::new();
    let mut seed = (pair as u32 + 1).wrapping_mul(0x9e3779b9);
    for uci in OPENINGS[pair % OPENINGS.len()].split_whitespace() {
        history.push(board.to_fen());
        apply(&mut board, uci);
    }
    for ply in 0..=220 {
        let _ = tick.send(());
        let fen = board.to_fen();
        let turn = history.len() % 2;
        let n = board.perft(1);
        if n == 0 {
            return (if board.in_check() { 1 - turn } else { 2 }, ply, false);
        }
        if ply == 220 {
            return (2, ply, true);
        }
        let prior: Vec<_> = history.iter().map(String::as_str).collect();
        seed ^= seed << 13;
        seed ^= seed >> 17;
        seed ^= seed << 5;
        let start = Instant::now();
        // Hold style fixed across tiers to isolate the rating control.
        let result =
            select_human_move(&fen, &prior, BotPersona::AcademyGuide, ratings[turn], seed).unwrap();
        assert!(
            start.elapsed() < Duration::from_secs(8),
            "Search stalled at {fen}"
        );
        let Some(m) = result else {
            assert!(
                gma_engine::search::is_draw(&fen, &prior).unwrap(),
                "Missing move in {fen}"
            );
            return (2, ply, false);
        };
        apply(&mut board, &m.best_move);
        history.push(fen);
    }
    unreachable!()
}
fn main() {
    let pairs = std::env::var("GMA_PAIRS").map_or(6, |x| {
        x.parse::<usize>().expect("GMA_PAIRS must be 1..1000")
    });
    assert!((1..=1000).contains(&pairs));
    let (tx, rx) = mpsc::channel::<()>();
    thread::spawn(move || loop {
        match rx.recv_timeout(Duration::from_secs(20)) {
            Ok(()) => {}
            Err(mpsc::RecvTimeoutError::Disconnected) => break,
            Err(mpsc::RecvTimeoutError::Timeout) => {
                eprintln!("No search progress for 20 seconds");
                std::process::exit(2);
            }
        }
    });
    let tiers = [800, 1200, 1600, 2000];
    let mut points = [0u32; 4];
    let mut plies = 0;
    let mut separated = true;
    println!(
        "{} paired games per matchup. Academy Guide, both colors, 220-ply draw cap.",
        pairs * 2
    );
    for (i, j) in [(0, 1), (1, 2), (2, 3), (0, 2), (1, 3), (0, 3)] {
        let mut wdl = [0; 3];
        let mut capped = 0;
        for pair in 0..pairs {
            for high_side in 0..2 {
                let mut ratings = [tiers[j], tiers[i]];
                if high_side == 1 {
                    ratings.swap(0, 1)
                }
                let (winner, n, cap) = play(ratings, pair, &tx);
                plies += n;
                capped += usize::from(cap);
                if winner == 2 {
                    wdl[1] += 1;
                    points[i] += 1;
                    points[j] += 1
                } else if winner == high_side {
                    wdl[0] += 1;
                    points[j] += 2
                } else {
                    wdl[2] += 1;
                    points[i] += 2
                }
            }
        }
        let [w, d, l] = wdl;
        println!(
            "{} vs {}  W/D/L {w}/{d}/{l}  score {:.1}%  capped {capped}",
            tiers[j],
            tiers[i],
            100.0 * (w as f64 + 0.5 * d as f64) / (2 * pairs) as f64
        );
        separated &= w > l;
    }
    for (tier, score) in tiers.into_iter().zip(points) {
        println!("{tier}: {:.1}/{}", score as f64 / 2., pairs * 6)
    }
    println!(
        "{} games, {plies} verified legal plies, 0 illegal moves, 0 stalls.",
        12 * pairs
    );
    if !separated || !points.windows(2).all(|p| p[0] < p[1]) {
        eprintln!("Inconclusive tier separation. Increase GMA_PAIRS or revisit calibration.");
        std::process::exit(1)
    }
    println!(
        "Strict score ordering in this sample. Absolute Elo requires rated external opponents."
    );
}
