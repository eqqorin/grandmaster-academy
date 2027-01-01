#![cfg(not(target_arch = "wasm32"))]
use gma_engine::search::UciSession;
use std::sync::atomic::AtomicBool;

#[test]
fn an_expired_clock_prefers_a_safe_capture_or_promotion() -> Result<(), &'static str> {
    let mut game = UciSession::default();
    for (fen, best) in [
        ("4k3/8/8/8/8/8/P3q3/4K3 w - - 0 1", "e1e2"),
        ("4k3/8/8/8/8/5q2/P5P1/4K3 w - - 0 1", "g2f3"),
        ("4k3/7P/8/8/8/8/P7/4K3 w - - 0 1", "h7h8q"),
        ("4k3/8/8/3pP3/8/8/P7/4K3 w - d6 0 2", "e5d6"),
    ] {
        for (ms, limit, stop) in [(0, 1000, false), (1000, 0, false), (1000, 1000, true)] {
            let result = game.search(fen, &[], 6, ms, limit, &AtomicBool::new(stop))?;
            assert_eq!((result.depth, result.nodes), (0, 0));
            assert_eq!(result.best_move.as_deref(), Some(best), "{fen}");
            assert_eq!(result.pv, [best]);
        }
    }
    Ok(())
}

#[test]
fn fallback_never_plays_an_illegal_capture_or_a_move_in_mate() -> Result<(), &'static str> {
    let mut game = UciSession::default();
    let stop = AtomicBool::new(false);
    for fen in [
        "4r1k1/8/8/3pP3/8/8/8/4K3 w - d6 0 2",
        "4r1k1/8/8/8/8/5q2/4P3/4K3 w - - 0 1",
    ] {
        let r = game.search(fen, &[], 6, 0, 1000, &stop)?;
        let best = r.best_move.ok_or("missing legal fallback")?;
        assert!(!matches!(best.as_str(), "e5d6" | "e2f3"));
        let mut legal = false;
        gma_engine::Board::from_fen(fen)?.legal_moves(|m| legal |= m.matches_uci(&best));
        assert!(legal);
    }
    let mate = game.search("7k/6Q1/6K1/8/8/8/8/8 b - - 0 1", &[], 6, 0, 1000, &stop)?;
    assert!(mate.best_move.is_none());
    assert_eq!(mate.mate_in, Some(0));
    Ok(())
}

#[test]
fn emergency_moves_account_for_hanging_pieces_away_from_the_destination() -> Result<(), &'static str>
{
    let stop = AtomicBool::new(false);
    let mut game = UciSession::default();
    for (fen, ignored) in [
        (
            "r1bqkb1r/p1pppppp/5nn1/3P4/1p2PP2/2N3P1/PPP4P/R1BQKBNR w KQkq - 0 7",
            "e1f2",
        ),
        (
            "3r1k1r/1QN1pbb1/2N3pp/p1Pp2Pn/3Pp3/4B2q/PP3P1P/2KR2R1 b - - 1 25",
            "h3h2",
        ),
    ] {
        let r = game.search(fen, &[], 6, 0, 1000, &stop)?;
        let mv = r.best_move.ok_or("missing fallback")?;
        assert_ne!(mv, ignored);
        assert_eq!((r.depth, r.nodes), (0, 0));
    }
    Ok(())
}

#[test]
fn dont_open_the_back_rank_when_saving_the_rook() -> Result<(), &'static str> {
    let fen = "3r1k1r/1QN1pbb1/2N3pp/p1Pp2Pn/3Pp3/4B2q/PP3P1P/2KR2R1 b - - 1 25";
    let stop = AtomicBool::new(false);
    let mut game = UciSession::default();
    for (ms, limit) in [(0, 1000), (1000, 1)] {
        let r = game.search(fen, &[], 64, ms, limit, &stop)?;
        assert_eq!(r.depth, 0);
        assert_eq!(
            r.best_move.as_deref(),
            Some("d8c8"),
            "Rd7 allows Qa8+ and mate"
        );
    }
    Ok(())
}
