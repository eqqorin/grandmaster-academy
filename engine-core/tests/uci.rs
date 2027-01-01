#![cfg(not(target_arch = "wasm32"))]
use gma_engine::Board;
use std::{
    io::Write,
    process::{Command, Stdio},
};

fn run(commands: &str) -> String {
    let mut engine = Command::new(env!("CARGO_BIN_EXE_uci"))
        .stdin(Stdio::piped())
        .stdout(Stdio::piped())
        .spawn()
        .unwrap();
    engine
        .stdin
        .take()
        .unwrap()
        .write_all(commands.as_bytes())
        .unwrap();
    let output = engine.wait_with_output().unwrap();
    assert!(output.status.success());
    String::from_utf8(output.stdout).unwrap()
}

#[test]
fn handshake_then_fen_with_moves_and_mate() {
    let out = run("uci\nisready\nucinewgame\nposition fen 7k/8/5K2/8/8/8/8/5Q2 w - - 0 1 moves f1g1 h8h7\ngo depth 4\n");
    assert!(out.contains("uciok\nreadyok\n"), "{out}");
    assert!(out.contains("score mate 1 "), "{out}");
    assert!(out.ends_with("bestmove g1g7\n"), "{out}");
}

#[test]
fn timed_search_reports_legal_black_reply() {
    let out = run("position startpos moves e2e4\ngo movetime 50\n");
    let mv = out
        .lines()
        .last()
        .unwrap()
        .strip_prefix("bestmove ")
        .unwrap();
    let mut legal = vec![];
    Board::from_fen("rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq e3 0 1")
        .unwrap()
        .legal_moves(|m| legal.push(m.uci()));
    assert!(legal.iter().any(|s| s == mv), "{out}");
    assert!(out.contains(" nodes ") && out.contains(" time "), "{out}");
}

#[test]
fn ready_and_stop_during_search_then_reuse() {
    let out=run("position startpos\ngo infinite\nisready\nstop\nposition fen 7k/6Q1/6K1/8/8/8/8/8 b - - 0 1\ngo nodes 500\n");
    assert!(out.starts_with("readyok\n"), "{out}");
    assert_eq!(out.matches("bestmove ").count(), 2, "{out}");
    assert!(out.ends_with("bestmove 0000\n"), "{out}");
}

#[test]
fn repeated_interrupts_and_new_games_return_one_move_each() -> Result<(), &'static str> {
    let mut commands = "uci\nisready\n".to_owned();
    for _ in 0..16 {
        commands.push_str("position startpos\ngo infinite\nisready\nstop\nucinewgame\n");
    }
    commands.push_str("position fen 7k/8/5K2/8/8/8/8/5Q2 w - - 0 1 moves f1g1 h8h7\ngo depth 3\n");
    let out = run(&commands);
    assert_eq!(out.matches("readyok").count(), 17);
    assert_eq!(out.matches("bestmove ").count(), 17);
    assert!(out.ends_with("bestmove g1g7\n"));
    for line in out
        .lines()
        .filter_map(|line| line.strip_prefix("bestmove "))
        .take(16)
    {
        let mut legal = false;
        Board::from_fen("rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1")?
            .legal_moves(|mv| legal |= mv.matches_uci(line));
        assert!(legal);
    }
    Ok(())
}
