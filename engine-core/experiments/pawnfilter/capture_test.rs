
#[test]
fn capture_history_order() -> Result<(), &'static str> {
    let b = Board::from_fen("4k3/8/8/2p1p3/3P4/8/8/4K3 w - - 0 1")?;
    let mut s = Search::new(Vec::new(), f64::INFINITY, MAX_NODES, None, Table::new());
    s.order(&b, 1, 0, true);
    let moves = &s.frames[1].moves;
    assert_eq!(moves.len(), 2);
    let (old, new) = (moves[0].mv, moves[1].mv);
    assert_eq!(moves[0].priority, moves[1].priority);
    s.captures.learn(0, new, P, 5, true);
    s.captures.learn(0, old, P, 5, false);
    for tactical in [false, true] {
        s.order(&b, 1, 0, tactical);
        assert_eq!(s.frames[1].moves[0].mv.code(), new.code(), "missing capture preference");
        s.order(&b, 1, old.code(), tactical);
        assert_eq!(s.frames[1].moves[0].mv.code(), old.code());
    }
    Ok(())
}

#[test]
fn capture_history_feedback() -> Result<(), &'static str> {
    let mut b = Board::from_fen("4k3/8/8/2p1p3/3P4/8/8/4K3 w - - 0 1")?;
    let mut s = Search::new(Vec::new(), f64::INFINITY, MAX_NODES, None, Table::new());
    s.init_evaluation(&b);
    s.order(&b, 1, 0, true);
    let first = s.frames[1].moves[0].mv;
    let key = b.key;
    let _ = s.negamax(&mut b, 1, 1, -2001, -2000);
    assert_eq!(b.key, key);
    assert!(s.captures.priority(0, first, P) > 0, "missing beta reward");
    Ok(())
}
