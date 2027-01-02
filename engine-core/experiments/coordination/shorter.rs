//! Extra tests for preferring the shortest proven mate.
use super::*;

#[test]
fn an_existing_mate_in_three_must_not_hide_a_quiet_mate_in_two() {
    for (fen, expected) in [
        ("2k5/8/K3P3/4pQ2/8/8/8/8 w - - 0 1", "a6b6"),
        ("3k4/8/1K3P2/5pQ1/8/8/8/8 w - - 0 1", "b6c6"),
        ("3k4/8/1P3K2/Qp6/8/8/8/8 w - - 0 1", "f6e6"),
    ] {
        let stop = AtomicBool::new(false);
        let r = search_until(fen, &[], 64, 120000, 4000, &stop).expect("valid position");
        assert_eq!(r.best_move.as_deref(), Some(expected));
        assert_eq!(r.mate_in, Some(2));
        assert_eq!(r.pv.len(), 3);
        assert!(r.nodes <= 4000);
    }
}

#[test]
fn preserve_mate_in_one_and_obey_interruption() {
    let fen = "k7/8/1QK5/8/8/8/8/8 w - - 0 1";
    let stop = AtomicBool::new(false);
    let r = search_until(fen, &[], 5, 120000, 4000, &stop).expect("KQK");
    assert_eq!(r.mate_in, Some(1));
    let b = Board::from_fen("2k5/8/K3P3/4pQ2/8/8/8/8 w - - 0 1").expect("position");
    stop.store(true, Ordering::Relaxed);
    let mut s = Search::new(Vec::new(), f64::INFINITY, 4000, Some(&stop), Table::new());
    assert!(mate_probe::prove(&mut s, &b).is_none());
    assert_eq!(s.nodes, 0);
}
