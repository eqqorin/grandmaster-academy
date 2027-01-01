// Additional UCI integration tests, included in the scratch crate.
#[test]
fn repeated_interrupts_and_game_boundaries() {
    let mut input = String::new();
    for _ in 0..32 {
        input.push_str("ucinewgame\nposition startpos\ngo infinite\nisready\nstop\n");
        input.push_str("position fen 7k/6Q1/6K1/8/8/8/8/8 b - - 0 1\ngo infinite\nstop\n");
    }
    input.push_str("ucinewgame\nposition startpos\ngo nodes 2048\n");
    let out = run(&input);
    assert_eq!(out.matches("readyok\n").count(), 32);
    let moves: Vec<_> = out.lines().filter_map(|s| s.strip_prefix("bestmove ")).collect();
    assert_eq!(moves.len(), 65);
    for (i, mv) in moves.iter().enumerate() {
        assert_eq!(*mv == "0000", i % 2 == 1);
    }
    assert!(out.contains(" nodes 2048 "));
}

#[test]
fn eof_ends_infinite_search() {
    let out = run("position startpos\ngo infinite\n");
    assert_eq!(out.matches("bestmove ").count(), 1);
    assert!(!out.contains("bestmove 0000"));
}
