use super::*;

#[test]
fn budgets_and_interruptions() {
    let fen = "r1b2rk1/pp3ppp/2nbp3/6q1/3PQ3/1P1B2P1/PB1N1PKP/R4R2 b - - 1 17";
    let root = Board::from_fen(fen).expect("round 66");
    let proposal = legal(root).expect("moves").next().expect("choice");
    assert_eq!(proposal.uci(), "e6e5");
    let stop = AtomicBool::new(true);
    let mut s = Search::new(Vec::new(), f64::INFINITY, 256, Some(&stop), Table::new());
    assert_eq!(verify(&mut s, root, proposal).code(), proposal.code());
    assert_eq!(s.nodes, 0);
    stop.store(false, Ordering::Relaxed);
    s.deadline = 0.0;
    assert_eq!(verify(&mut s, root, proposal).code(), proposal.code());
    assert_eq!(s.nodes, 0);
    s.deadline = f64::INFINITY;
    for cap in 0..=256 {
        s.limit = cap;
        s.nodes = 0;
        let played = verify(&mut s, root, proposal);
        assert_eq!(played.uci(), if cap < 12 { "e6e5" } else { "f7f5" });
        assert!(s.nodes <= cap);
    }
}

#[test]
fn archived_replies_and_proposals() {
    let cases = include_str!("cases.txt");
    let mut s = Search::new(Vec::new(), f64::INFINITY, 256, None, Table::new());
    let (mut games, mut turns, mut replies, mut checks, mut changed) = (0, 0, 0, 0, 0);
    for row in cases.lines() {
        if row == "start" {
            games += 1;
            s.path.clear();
            continue;
        }
        let mut fields = row.split('|');
        let board = Board::from_fen(fields.next().expect("FEN")).expect("parsed");
        if let Some(played) = fields.next() {
            let expected = fields.next().expect("verified reply");
            turns += 1;
            let mut found = None;
            for m in legal(board).expect("root moves") {
                if m.uci() == played {
                    found = Some(m);
                }
                let mut child = board;
                let _ = child.make_move(m);
                for r in legal(child).expect("reply moves") {
                    let mut after = child;
                    let _ = after.make_move(r);
                    replies += 1;
                    if after.in_check() {
                        checks += 1;
                        assert!(may_check(&child, r), "missed check in {row}");
                    }
                }
            }
            s.nodes = 0;
            let pick = verify(&mut s, board, found.expect("played move"));
            assert!(s.nodes <= 256);
            assert_eq!(pick.uci(), expected, "{row}");
            changed += usize::from(played != expected);
        }
        s.path.push(board.repetition_key());
    }
    assert_eq!(
        (games, turns, replies, checks, changed),
        (80, 3549, 3098560, 116218, 3)
    );
}

#[test]
fn rule_draws_and_terminal_priority() {
    let mut b = Board::from_fen("4k3/8/8/8/3q4/8/3R4/4K3 w - - 8 1").expect("board");
    let h = [b.repetition_key(); 2];
    let mut c = Check {
        past: &h,
        stop: None,
        deadline: f64::INFINITY,
        end: 128,
        nodes: 0,
    };
    assert!(c.draw(&b));
    c.past = &[];
    assert!(!c.draw(&b));
    b.half = 100;
    assert!(c.draw(&b));
    let mate = Board::from_fen("k7/8/1QK5/8/8/8/8/8 w - - 99 1").expect("mate in one");
    assert_eq!(c.forced_check(mate), Some(true));
}
