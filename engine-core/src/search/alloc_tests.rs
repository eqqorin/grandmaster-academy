//! Count allocations on this test thread only. Neither the worker setup
//! nor serialization of its final result is part of a search iteration.
use super::*;
use std::{
    alloc::{GlobalAlloc, Layout, System},
    cell::Cell,
};

thread_local! {
    static ALLOCATIONS: Cell<Option<usize>> = const { Cell::new(None) };
}

#[global_allocator]
static TRACKER: Tracker = Tracker;
struct Tracker;

// SAFETY: no allocator calls or formatting inside the counter. Forward
// each request to System without changing the pointer or layout.
unsafe impl GlobalAlloc for Tracker {
    unsafe fn alloc(&self, layout: Layout) -> *mut u8 {
        let _ = ALLOCATIONS.try_with(|n| {
            if let Some(count) = n.get() {
                n.set(Some(count + 1));
            }
        });
        unsafe { System.alloc(layout) }
    }
    unsafe fn dealloc(&self, ptr: *mut u8, layout: Layout) {
        unsafe { System.dealloc(ptr, layout) }
    }
}

fn without_allocating<T>(run: impl FnOnce() -> T) -> T {
    ALLOCATIONS.set(Some(0));
    let result = run();
    assert_eq!(ALLOCATIONS.replace(None), Some(0));
    result
}

const START: &str = "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1";

#[test]
fn fen_and_move_generation() -> Result<(), &'static str> {
    let mut board = without_allocating(|| Board::from_fen(START))?;
    assert_eq!(without_allocating(|| board.perft(3)), 8902);
    Ok(())
}

#[test]
fn first_and_subsequent_iterations() -> Result<(), &'static str> {
    let (mut board, history, _) = position(START, &[])?;
    let mut search = Search::new(history, f64::INFINITY, MAX_NODES, None, Table::new());
    search.init_evaluation(&board);
    let mut score = 0;
    for depth in 1..=5 {
        score = without_allocating(|| search.iteration(&mut board, depth, score))
            .ok_or("interrupted")?;
    }
    assert!(search.nodes > 100);
    Ok(())
}

#[test]
fn multiple_variations_and_persona_sampling() -> Result<(), &'static str> {
    let (mut board, history, _) = position(START, &[])?;
    let mut search = Search::new(history, f64::INFINITY, MAX_NODES, None, Table::new());
    search.init_evaluation(&board);
    let mut roots = Roots::new(&mut board);
    for depth in 1..=3 {
        without_allocating(|| {
            search
                .root_iteration(&mut board, depth, &mut roots)
                .ok_or("interrupted")?;
            let lines = &roots.lines;
            assert_eq!(lines.len(), 20);
            let (index, _) = crate::personality::choose(
                &board,
                None,
                lines,
                8,
                crate::personality::BotPersona::AcademyGuide,
                1800,
                123,
            );
            assert!(index < lines.len());
            Ok(())
        })?;
    }
    Ok(())
}

#[test]
fn opening_move_generation() -> Result<(), &'static str> {
    let board = Board::from_fen(START)?;
    let selected = without_allocating(|| crate::book::choose(crate::book::STARTER, &board, 0));
    assert!(selected.is_some());
    Ok(())
}

#[test]
fn ordered_moves_fit_in_eight_bytes() {
    let candidate_bytes = std::mem::size_of::<Candidate>();
    let frame_bytes = std::mem::size_of::<Frame>();
    eprintln!(
        "candidate={candidate_bytes} frame={frame_bytes} worker={}",
        frame_bytes * (MAX_PLY + 1)
    );
    assert!(candidate_bytes <= 8);
    assert!(frame_bytes <= 8192);
}

#[test]
fn order_preserves_piece_kind_promotion_and_capture_flags() -> Result<(), &'static str> {
    let mut search = Search::new(Vec::new(), f64::INFINITY, MAX_NODES, None, Table::new());
    for fen in [
        START,
        "r3k2r/p1ppqpb1/bn2pnp1/3PN3/1p2P3/2N2Q1p/PPPBBPPP/R3K2R w KQkq - 0 1",
        "r3k2r/8/8/3pP3/8/8/8/R3K2R w KQkq d6 0 2",
        "1r2k3/P7/8/8/8/8/8/4K3 w - -",
        "4k3/8/8/8/8/8/7p/4K1R1 b - -",
    ] {
        let board = Board::from_fen(fen)?;
        without_allocating(|| search.order(&board, 0, 0, false));
        let candidates = &search.frames[0].moves;
        let mut count = 0;
        board.pseudo_moves(|mv| {
            let mut matches = candidates.iter().filter(|c| c.mv().code() == mv.code());
            let entry = matches.next().expect("generated move survived ordering");
            assert!(matches.next().is_none());
            assert_eq!(entry.mv().kind, mv.kind);
            let taken = victim(&board, mv);
            assert_eq!(entry.quiet(), taken.is_none() && mv.promote == 0);
            assert_eq!(
                entry.losing(),
                taken.is_some_and(|piece| board.exchange(mv, piece) < 0)
            );
            count += 1;
        });
        assert_eq!(count, candidates.len());
    }
    Ok(())
}

#[test]
fn rook_exchange_restores_budget_on_interrupt_without_allocating() -> Result<(), &'static str> {
    let mut board = Board::from_fen("4k3/p7/8/8/8/2r5/1P6/4K3 w - -")?;
    let root = board;
    let mut state = Search::new(Vec::new(), f64::INFINITY, 1, None, Table::new());
    state.init_evaluation(&board);
    let attempt = without_allocating(|| state.negamax(&mut board, 1, 0, -INF, INF));
    assert_eq!(attempt, None);
    assert!(state.frames[0].moves[0].mv().matches_uci("b2c3"));
    assert_eq!(state.extensions, 0);
    assert_eq!(board, root);
    state.limit = 20_000;
    let retry = without_allocating(|| state.negamax(&mut board, 1, 0, -INF, INF));
    assert!(retry.is_some());
    assert_eq!(state.extensions, 0);
    assert_eq!(board, root);
    assert!(state.frames[0].pv.len() >= 3);
    Ok(())
}

#[test]
fn rook_ordering_cannot_leak_from_a_mixed_material_root() -> Result<(), &'static str> {
    // This position can arise when White captures the knight on c3.
    let parent = Board::from_fen("4k3/8/8/3r4/8/2n5/1P6/R5K1 w - -")?;
    let ending = Board::from_fen("4k3/8/8/3r4/8/2P5/8/R5K1 b - -")?;
    let mut state = Search::new(Vec::new(), f64::INFINITY, MAX_NODES, None, Table::new());
    for (root, enabled) in [(parent, false), (ending, true)] {
        state.init_evaluation(&root);
        without_allocating(|| state.order(&ending, 1, 0, false));
        let rook = state.frames[1]
            .moves
            .iter()
            .find(|c| c.mv().matches_uci("d5a5"))
            .ok_or("Missing rook attack")?;
        assert_eq!(rook.priority > 200_000, enabled);
    }
    Ok(())
}

#[test]
fn last_rook_race_uses_no_heap_and_restores_budget() -> Result<(), &'static str> {
    let mut board = Board::from_fen("8/1p6/2R5/3k2Pp/7P/P1p1P1K1/5P2/8 b - - 0 34")?;
    let root = board;
    let mut state = Search::new(Vec::new(), f64::INFINITY, 20_000, None, Table::new());
    state.init_evaluation(&board);
    let result = without_allocating(|| state.negamax(&mut board, 1, 0, -INF, INF));
    assert!(result.is_some());
    assert!(state.frames[0].moves[0].mv().matches_uci("b7c6"));
    assert_eq!(state.extensions, 0);
    assert_eq!(board, root);
    Ok(())
}

#[test]
fn interrupted_back_rank_search_preserves_state_without_allocating() -> Result<(), &'static str> {
    let mut board = Board::from_fen("6k1/5b1p/1pp5/5p2/1P6/2P4P/5PP1/rN2R1K1 b - - 2 23")?;
    let root = board;
    let mut search = Search::new(Vec::new(), f64::INFINITY, 1, None, Table::new());
    search.init_evaluation(&board);
    assert!(search.back_rank_root);
    let mut attack = None;
    board.legal_moves(|mv| {
        if mv.matches_uci("f7a2") {
            attack = Some(mv);
        }
    });
    let code = attack.ok_or("Missing Ba2")?.code();
    search.history[board.side][code as usize] = 16000;
    let interrupted = without_allocating(|| search.negamax(&mut board, 2, 0, -INF, INF));
    assert!(interrupted.is_none());
    assert_eq!(search.frames[0].moves[0].mv().code(), code);
    assert_eq!(search.extensions, 0);
    assert_eq!(board, root);
    search.limit = 20_000;
    let done = without_allocating(|| search.negamax(&mut board, 2, 0, -INF, INF));
    assert!(done.is_some());
    assert_eq!(search.extensions, 0);
    assert_eq!(board, root);
    Ok(())
}

#[test]
fn blockade_search_restores_board_without_allocating() -> Result<(), &'static str> {
    let mut board = Board::from_fen("5rk1/2b2b1p/2p5/p4p2/8/2P1B2P/3N1PP1/4R1K1 w - - 0 24")?;
    let root = board;
    let mut state = Search::new(
        Default::default(),
        f64::INFINITY,
        20_000,
        None,
        Table::new(),
    );
    state.init_evaluation(&board);
    assert!(state.blockade_root);
    let done = without_allocating(|| state.negamax(&mut board, 2, 0, -INF, INF));
    assert!(done.is_some());
    assert_eq!(board, root);
    Ok(())
}

#[test]
fn outside_passer_extension_unwinds_without_allocations() -> Result<(), &'static str> {
    let root = Board::from_fen("6k1/3R1b1p/3b4/2p2p2/p2B4/2P2N1P/4rPP1/6K1 w - - 0 30")?;
    let mut search = Search::new(Default::default(), f64::INFINITY, 1, None, Table::new());
    search.init_evaluation(&root);
    assert!(search.blockade_root);
    assert_eq!(search.root_minors, 4);
    // The two bishops have left and Black can now push a4-a3.
    let mut board = Board::from_fen("3r2k1/5b2/8/8/p7/8/8/4N1KR b - - 0 31")?;
    let saved = board;
    let mut push = None;
    board.legal_moves(|mv| {
        if mv.matches_uci("a4a3") {
            push = Some(mv);
        }
    });
    let code = push.ok_or("Missing pawn push")?.code();
    search.history[board.side][code as usize] = 16000;
    // No captures are available. Put the push first to interrupt inside the extension.
    search.frames[0].killers[0] = code;
    let interrupted = without_allocating(|| search.negamax(&mut board, 2, 0, -INF, INF));
    assert!(interrupted.is_none());
    assert_eq!(search.frames[0].moves[0].mv().code(), code);
    assert_eq!(search.extensions, 0);
    assert_eq!(board, saved);
    search.limit = 20_000;
    let complete = without_allocating(|| search.negamax(&mut board, 2, 0, -INF, INF));
    assert!(complete.is_some());
    assert_eq!(search.extensions, 0);
    assert_eq!(board, saved);
    Ok(())
}

#[test]
fn game_history_and_bishop_search_do_not_allocate() -> Result<(), &'static str> {
    let history = [
        "8/2N2b1p/2p3k1/8/3B4/p6P/5KP1/8 w - - 0 46",
        "8/2N2b1p/2p3k1/8/3B4/p4K1P/6P1/8 b - - 1 46",
        "8/2N2b1p/2p5/6k1/3B4/p4K1P/6P1/8 w - - 2 47",
        "8/B1N2b1p/2p5/6k1/8/p4K1P/6P1/8 b - - 3 47",
    ];
    let (mut b, keys, _) = position("8/B1N2b1p/2p5/5k2/8/p4K1P/6P1/8 w - - 4 48", &history)?;
    let initial = b;
    let previous = keys.clone();
    let mut state = Search::new(keys, f64::INFINITY, 1, None, Table::new());
    state.init_evaluation(&b);
    assert!(state.minor_root);
    let interrupted = without_allocating(|| state.negamax(&mut b, 4, 0, -INF, INF));
    assert!(interrupted.is_none());
    assert_eq!(state.path, previous);
    assert_eq!(b, initial);
    state.limit = 20_000;
    let result = without_allocating(|| state.negamax(&mut b, 4, 0, -INF, INF));
    assert!(result.is_some());
    assert_eq!(state.path, previous);
    assert_eq!(b, initial);
    Ok(())
}

#[test]
fn second_visit_uses_the_hash_move_but_neither_reads_nor_stores_a_bound() -> Result<(), &'static str>
{
    // One circuit of Nf3 Nf6 Ng1 Ng8. At ply one of the search,
    // the last move has returned to the starting position for the second time.
    let history = [
        START,
        "rnbqkbnr/pppppppp/8/8/8/5N2/PPPPPPPP/RNBQKB1R b KQkq - 1 1",
        "rnbqkb1r/pppppppp/5n2/8/8/5N2/PPPPPPPP/RNBQKB1R w KQkq - 2 2",
        "rnbqkb1r/pppppppp/5n2/8/8/8/PPPPPPPP/RNBQKBNR b KQkq - 3 2",
    ];
    let (mut b, keys, _) = position(
        "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 4 3",
        &history,
    )?;
    let hint = Move {
        from: 1,
        to: 16,
        kind: N,
        promote: 0,
    };
    for seed in [true, false] {
        let mut state = Search::new(keys.clone(), f64::INFINITY, 20_000, None, Table::new());
        state.init_evaluation(&b);
        if seed {
            state.table.store(TTEntry {
                zobrist_key: b.key,
                best_move: hint.code(),
                depth: 40,
                halfmove: 4,
                score: 20_000,
                flag: Flag::Exact,
            });
        }
        let value = without_allocating(|| state.negamax(&mut b, 2, 1, -1000, 1000));
        assert!(value.is_some_and(|s| s.abs() < 1000));
        assert!(state.nodes > 1);
        assert_eq!(state.path, keys);
        if seed {
            assert_eq!(state.frames[1].moves[0].mv().code(), hint.code());
        } else {
            assert!(state.table.probe(b.key).is_none());
        }
    }
    Ok(())
}

#[test]
fn queen_fork_restores_single_and_multi_pv_on_interrupt() -> Result<(), &'static str> {
    let (mut b, keys, _) = position("8/2N2k1p/2p5/2B1qp2/8/6RP/5PPK/8 w - - 4 46", &[])?;
    let initial = b;
    let mut roots = Roots::new(&mut b);
    // Put the defensive move first so the node limit interrupts its extension.
    let index = roots
        .moves
        .iter()
        .position(|m| m.matches_uci("c7a6"))
        .ok_or("Missing rescue")?;
    roots.moves.swap(0, index);
    let mut state = Search::new(keys, f64::INFINITY, 1, None, Table::new());
    state.init_evaluation(&b);
    assert_eq!(state.queen_defender, Some(0));
    for multi in [true, false] {
        for budget in [1, 40_000] {
            state.limit = state.nodes + budget;
            let result = without_allocating(|| {
                if multi {
                    state.root_iteration(&mut b, 2, &mut roots)
                } else {
                    state.iteration(&mut b, 3, 0).map(|_| ())
                }
            });
            assert_eq!(result.is_some(), budget > 1);
            assert_eq!(b, initial);
            assert!(state.path.is_empty());
            assert_eq!(state.extensions, 0);
        }
    }
    Ok(())
}

#[cfg(feature = "opening-development")]
#[test]
fn opening_search_restores_state_without_allocating() -> Result<(), &'static str> {
    let (mut board, history, _) = position(
        "r1b1kbnr/ppp1pppp/2n5/3q4/3P4/5N2/PPP2PPP/RNBQKB1R b KQkq - 1 4",
        &[],
    )?;
    let initial = board;
    let mut search = Search::new(history, f64::INFINITY, 1, None, Table::new());
    search.init_evaluation(&board);
    assert!(search.opening_root);
    for limit in [1, 20_000] {
        search.limit = limit;
        let result = without_allocating(|| search.iteration(&mut board, 3, 0));
        assert_eq!(result.is_some(), limit > 1);
        assert_eq!(board, initial);
        assert!(search.path.is_empty());
        assert_eq!(search.extensions, 0);
    }
    Ok(())
}

#[test]
fn root_check_targets_are_legal_quiet_and_allocation_free() -> Result<(), &'static str> {
    for (fen, count) in [
        // The knight has seven quiet discoveries and one checking capture.
        ("7k/8/8/8/3N4/5p2/8/B5K1 w - - 0 1", 7),
        // Direct rook check, promotion check, and checking capture from a second piece.
        ("7k/8/8/8/3N4/8/8/B4RK1 w - - 0 1", 0),
        ("7k/P7/8/8/3N4/8/8/B5K1 w - - 0 1", 0),
        ("5r1k/8/8/8/3N4/8/8/B4RK1 w - - 0 1", 0),
        // The pinned bishop cannot take d5 itself, but exd6 e.p. opens
        // its diagonal. The moving pawn does not start on a king ray.
        ("1R6/8/r3B2K/1N1pP3/8/1k6/8/8 w - d6 0 2", 0),
        // The rook cannot leave the first rank because it is pinned to its king.
        ("7k/8/8/8/3N4/8/8/B2r1RK1 w - - 0 1", 8),
        ("b5k1/8/8/3n4/8/8/8/7K b - - 0 1", 8),
    ] {
        let mut board = Board::from_fen(fen)?;
        let initial = board;
        let targets = without_allocating(|| discovery::Targets::new(&initial));
        let mut total = 0;
        board.legal_moves(|mv| {
            if targets.contains(mv) {
                assert_eq!(mv.kind, N);
                assert!(victim(&initial, mv).is_none());
                total += 1;
            }
        });
        assert_eq!(total, count, "{fen}");
    }
    Ok(())
}

#[cfg(feature = "quiet-discoveries")]
#[test]
fn interrupted_discovery_restores_single_and_multi_pv_without_allocating(
) -> Result<(), &'static str> {
    let (mut board, path, _) = position("7k/8/8/8/3N4/8/8/B5K1 w - - 0 1", &[])?;
    let initial = board;
    let mut roots = Roots::new(&mut board);
    let index = roots
        .moves
        .iter()
        .position(|m| m.matches_uci("d4f5"))
        .ok_or("missing discovery")?;
    roots.moves.swap(0, index);
    for multi in [false, true] {
        let mut search = Search::new(path.clone(), f64::INFINITY, 1, None, Table::new());
        search.init_evaluation(&board);
        // Make both drivers enter the discovered check first. One node
        // interrupts the line before the defending side can finish.
        search.table.store(TTEntry {
            zobrist_key: board.key,
            best_move: roots.moves[0].code(),
            halfmove: 0,
            depth: 1,
            score: 0,
            flag: Flag::Exact,
        });
        for allowance in [1, 50_000] {
            search.limit = search.nodes + allowance;
            let result = without_allocating(|| {
                if multi {
                    search.root_iteration(&mut board, 2, &mut roots)
                } else {
                    search.iteration(&mut board, 2, 0).map(|_| ())
                }
            });
            assert_eq!(result.is_some(), allowance > 1);
            assert_eq!(board, initial);
            assert_eq!(search.path, path);
            assert_eq!(search.extensions, 0);
        }
    }
    Ok(())
}

#[test]
fn check_evasions_preserve_every_legal_reply_without_allocating() -> Result<(), &'static str> {
    let mut search = Search::new(Vec::new(), f64::INFINITY, MAX_NODES, None, Table::new());
    for (fen, non_king) in [
        // Double check, a pawn checker, a knight checker, and a slider.
        ("4r1k1/8/8/8/1b6/8/8/R3K2R w KQ - 0 1", 0),
        ("4k3/8/8/3pP3/4K3/8/8/R7 w - d6 0 2", 1),
        ("4k3/8/8/8/8/5n2/6P1/R3K2R w - - 0 1", 1),
        ("4r1k1/8/8/8/8/8/8/R2BK2R w - - 0 1", 1),
        // Interpose on a diagonal. A black pawn can also answer a pawn
        // check by capturing en passant away from the checker's square.
        ("k7/4b3/8/8/1K6/8/8/3R4 w - - 1 2", 1),
        ("r7/8/8/4k3/3Pp3/8/8/4K3 b - d3 0 2", 1),
        // All four interposing promotions must survive.
        ("K6r/2P5/8/8/8/8/8/4k3 w - - 0 1", 4),
    ] {
        let board = Board::from_fen(fen)?;
        assert!(board.in_check(), "{fen}");
        without_allocating(|| search.order_evasions(&board, 0, 0));
        let kept = &search.frames[0].moves;
        assert_eq!(
            kept.iter().filter(|c| c.mv().kind != K).count(),
            non_king,
            "{fen}"
        );
        board.pseudo_moves(|mv| {
            let mut child = board;
            let _ = child.make_move(mv);
            if !child.checked(board.side) {
                assert!(
                    kept.iter().any(|c| c.mv().code() == mv.code()),
                    "{fen} {mv:?}"
                );
            }
        });
    }
    Ok(())
}

#[cfg(feature = "opening-center")]
#[test]
fn central_pawn_search_restores_both_drivers_without_allocating() -> Result<(), &'static str> {
    let (mut board, path, _) = position(
        "r1bqkb1r/ppp1pppp/2n2n2/3p4/3PP3/2N5/PPP2PPP/R1BQKBNR w KQkq - 2 4",
        &[],
    )?;
    let initial = board;
    for multi in [false, true] {
        let mut roots = Roots::new(&mut board);
        let mut search = Search::new(path.clone(), f64::INFINITY, 1, None, Table::new());
        search.init_evaluation(&board);
        assert!(search.center_root);
        for budget in [1, 50_000] {
            search.limit = search.nodes + budget;
            let result = without_allocating(|| {
                if multi {
                    search.root_iteration(&mut board, 2, &mut roots)
                } else {
                    search.iteration(&mut board, 3, 0).map(|_| ())
                }
            });
            assert_eq!(result.is_some(), budget > 1);
            assert_eq!(board, initial);
            assert_eq!(search.path, path);
            assert_eq!(search.extensions, 0);
        }
    }
    Ok(())
}

#[cfg(feature = "opening-center")]
#[test]
fn bishop_chase_extends_and_restores_the_line_on_cancellation() -> Result<(), &'static str> {
    let (mut board, path, _) = position(
        "rn1qkbnr/pp3ppp/2p1p3/3pPb2/3P3P/8/PPP2PP1/RNBQKBNR w KQkq - 0 5",
        &[],
    )?;
    let initial = board;
    for multi in [false, true] {
        let mut roots = Roots::new(&mut board);
        let idx = roots
            .moves
            .iter()
            .position(|mv| mv.matches_uci("g2g4"))
            .ok_or("missing chase")?;
        roots.moves.swap(0, idx);
        let mut search = Search::new(path.clone(), f64::INFINITY, 1, None, Table::new());
        search.init_evaluation(&board);
        without_allocating(|| search.order(&board, 0, 0, false));
        let chase = search.frames[0]
            .moves
            .iter()
            .find(|item| item.mv().matches_uci("g2g4"))
            .ok_or("missing ordered move")?;
        assert_ne!(chase.flags & Candidate::CHASE, 0);
        assert_eq!(chase.priority, 350_000);
        for budget in [1, 100_000] {
            search.limit = search.nodes + budget;
            let result = without_allocating(|| {
                if multi {
                    search.root_iteration(&mut board, 2, &mut roots)
                } else {
                    search.iteration(&mut board, 2, 0).map(|_| ())
                }
            });
            assert_eq!(result.is_some(), budget > 1);
            assert_eq!(board, initial);
            assert_eq!(search.path, path);
            assert_eq!(search.extensions, 0);
        }
    }
    Ok(())
}

#[test]
fn emergency_order_and_table_clear_are_allocation_free() -> Result<(), &'static str> {
    let fen = "4k3/8/8/8/8/5q2/P5P1/4K3 w - - 0 1";
    let (b, history, _) = position(fen, &[])?;
    let mut search = Search::new(history, 0.0, 0, None, Table::new());
    search.init_evaluation(&b);
    let key = b.zobrist_key();
    search.table.store(TTEntry {
        zobrist_key: key,
        depth: 6,
        ..Default::default()
    });
    let mv = without_allocating(|| {
        search.table.clear();
        search.emergency_move(&b)
    })
    .ok_or("no emergency move")?;
    assert!(mv.matches_uci("g2f3"));
    assert!(search.table.probe(key).is_none());
    assert_eq!(search.nodes, 0);
    Ok(())
}

#[cfg(feature = "king-defense")]
#[test]
fn defense_keeps_single_and_multi_pv_allocation_free() -> Result<(), &'static str> {
    let (mut b, path, _) = position(
        "r2qkbnr/ppp1p1pp/2n5/1B1pNb2/3Pp3/2P5/PP3PPP/RNBQK2R b KQkq - 1 7",
        &[],
    )?;
    let root = b;
    for multi in [false, true] {
        let mut search = Search::new(path.clone(), f64::INFINITY, 1, None, Table::new());
        let mut roots = Roots::new(&mut b);
        search.init_evaluation(&b);
        assert!(search.defense_root);
        for budget in [1, 100_000] {
            search.limit = search.nodes + budget;
            let done = without_allocating(|| {
                if multi {
                    search.root_iteration(&mut b, 2, &mut roots)
                } else {
                    search.iteration(&mut b, 3, 0).map(|_| ())
                }
            });
            assert_eq!(done.is_some(), budget > 1);
            assert_eq!(root, b);
            assert_eq!(path, search.path);
            assert_eq!(search.extensions, 0);
        }
    }
    Ok(())
}

#[test]
fn first_reply_agrees_with_the_full_legal_stream() -> Result<(), &'static str> {
    fn walk(b: &mut Board, depth: usize) {
        let original = *b;
        let mut moves = Buffer::<Move, MAX_MOVES>::new(Move::EMPTY);
        b.legal_moves(|m| moves.push(m));
        let first = b.first_legal();
        assert_eq!(
            first.map(|m| m.code()),
            moves.first().map(|m| m.code()),
            "{original}"
        );
        assert_eq!(*b, original);
        if depth > 0 {
            for &mv in moves.iter() {
                let undo = b.make_move(mv);
                walk(b, depth - 1);
                b.unmake_move(undo);
            }
        }
    }
    for fen in [
        START,
        "r3k2r/p1ppqpb1/bn2pnp1/3PN3/1p2P3/2N2Q1p/PPPBBPPP/R3K2R w KQkq - 0 1",
        "4k3/8/8/r4pPK/8/8/8/8 w - f6 0 2",
        "4k3/8/8/3pP3/4K3/8/8/8 w - d6 0 2",
        "K6r/2P5/8/8/8/8/8/4k3 w - - 0 1",
        "7k/6Q1/5K2/8/8/8/8/8 b - - 0 1",
        "7k/5Q2/6K1/8/8/8/8/8 b - - 0 1",
    ] {
        let mut b = Board::from_fen(fen)?;
        without_allocating(|| walk(&mut b, 2));
    }
    Ok(())
}

#[test]
fn stationary_check_needs_a_second_target() -> Result<(), &'static str> {
    for (fen, token, expected) in [
        (
            "r3k2r/ppnq2pp/2pb1p2/3p1n2/3P4/P2Q1N2/1PPBNPPP/R3R1K1 w kq - 3 14",
            "e2g3",
            true,
        ),
        (
            "r3k2r/ppnq2pp/2pb1p2/3p1n2/3P4/P2Q1N2/1PPBNPPP/R3R1K1 w kq - 3 14",
            "e2f4",
            false,
        ),
        (
            "r3r1k1/1ppbnppp/p2q1n2/3p4/3P1N2/2PB1P2/PPNQ2PP/R3K2R b KQ - 3 14",
            "e7g6",
            true,
        ),
        ("7k/8/3q4/8/3N4/8/8/B5K1 w - - 0 1", "d4f5", true),
        ("7k/8/3p4/8/3N4/8/8/B5K1 w - - 0 1", "d4f5", false),
        ("7k/4r3/8/4N3/8/8/8/6K1 w - - 0 1", "e5g6", false),
    ] {
        let mut b = Board::from_fen(fen)?;
        let mut candidate = None;
        b.legal_moves(|mv| {
            if mv.matches_uci(token) {
                candidate = Some(mv);
            }
        });
        let mv = candidate.ok_or("missing knight move")?;
        let _ = b.make_move(mv);
        assert!(b.in_check());
        assert_eq!(
            without_allocating(|| forks::discovered_attack(&b, mv)),
            expected,
            "{token}"
        );
    }
    Ok(())
}

#[cfg(feature = "opening-balance")]
#[test]
fn opening_extension_unwinds_on_interruption() -> Result<(), &'static str> {
    let fen = "r3k2r/ppnq2pp/2pb1p2/3p1n2/3P4/P2Q1N2/1PPBNPPP/R3R1K1 w kq - 3 14";
    let (mut b, path, _) = position(fen, &[])?;
    let original = b;
    let mut roots = Roots::new(&mut b);
    let index = roots
        .moves
        .iter()
        .position(|m| m.matches_uci("e2g3"))
        .ok_or("missing knight move")?;
    roots.moves.swap(0, index);
    let mv = roots.moves[0];
    for multi in [false, true] {
        let mut state = Search::new(path.clone(), f64::INFINITY, 4, None, Table::new());
        state.init_evaluation(&b);
        let mut child = b;
        let _ = child.make_move(mv);
        assert!(state.extend_discovery(&child, mv, true, 4));
        #[cfg(not(feature = "quiet-discoveries"))]
        {
            assert!(!state.extend_discovery(&child, mv, true, 3));
            assert!(!state.extend_discovery(&child, mv, false, 4));
        }
        state.table.store(TTEntry {
            zobrist_key: b.key,
            best_move: mv.code(),
            halfmove: b.half as u8,
            depth: 1,
            score: 0,
            flag: Flag::Exact,
        });
        let done = without_allocating(|| {
            if multi {
                state.root_iteration(&mut b, 4, &mut roots)
            } else {
                state.iteration(&mut b, 4, 0).map(|_| ())
            }
        });
        assert!(done.is_none());
        assert_eq!(state.extensions, 0);
        assert_eq!(state.path, path);
        assert_eq!(b, original);
    }
    Ok(())
}

#[test]
fn cover_only_extends_a_losing_minor_capture_on_the_advanced_pawn() -> Result<(), &'static str> {
    fn find(b: &mut Board, token: &str) -> Result<Move, &'static str> {
        let mut found = None;
        b.legal_moves(|m| {
            if m.matches_uci(token) {
                found = Some(m);
            }
        });
        found.ok_or("expected legal move")
    }
    for (fen, advance, reply, expected) in [
        // White and Black defending. A castle on either wing can matter.
        (
            "4k2q/8/1n6/8/8/8/1PPPB3/2K5 w - - 0 1",
            "c2c4",
            "b6c4",
            true,
        ),
        ("2b1k2q/8/8/8/8/8/4BPPP/6K1 w - - 0 1", "g2g4", "c8g4", true),
        (
            "r2q1rk1/1ppbbppp/p1n1p3/3pP3/3P1B2/2PB1N2/PP3PPP/R2QR1K1 b - - 1 11",
            "g7g5",
            "f3g5",
            true,
        ),
        // A hole on either side of the front pawn disables the extension.
        (
            "4k2q/8/1n6/8/8/8/2PPB3/2K5 w - - 0 1",
            "c2c4",
            "b6c4",
            false,
        ),
        (
            "4k2q/8/1n6/8/8/8/1PP1B3/2K5 w - - 0 1",
            "c2c4",
            "b6c4",
            false,
        ),
        // No queen, profitable capture, different file, one-step, heavy attacker.
        (
            "4k3/8/1n6/8/8/8/1PPPB3/2K5 w - - 0 1",
            "c2c4",
            "b6c4",
            false,
        ),
        (
            "4k2q/8/1n6/8/8/8/1PPP4/2K5 w - - 0 1",
            "c2c4",
            "b6c4",
            false,
        ),
        (
            "4k2q/8/1n6/8/8/8/2P1B3/1K6 w - - 0 1",
            "c2c4",
            "b6c4",
            false,
        ),
        (
            "4k2q/8/8/1n6/8/8/1PPPN3/2K5 w - - 0 1",
            "c2c3",
            "b5c3",
            false,
        ),
        (
            "2r1k2q/8/8/8/8/8/1PPPB3/2K5 w - - 0 1",
            "c2c4",
            "c8c4",
            false,
        ),
    ] {
        let mut b = Board::from_fen(fen)?;
        let probe = without_allocating(|| cover::Cover::new(&b));
        let mv = find(&mut b, advance)?;
        let _ = b.make_move(mv);
        let capture = find(&mut b, reply)?;
        let exchange = b.exchange(capture, P);
        let candidate = Candidate::new(capture, 0, false, exchange < 0);
        assert_eq!(
            without_allocating(|| probe.sacrifice(&b, candidate)),
            expected,
            "{fen} {exchange}"
        );
    }
    Ok(())
}

#[test]
fn cover_reply_restores_interrupted_and_complete_searches() -> Result<(), &'static str> {
    let (root, path, _) = position(
        "r2q1rk1/1ppbbppp/p1n1p3/3pP3/3P1B2/2PB1N2/PP3PPP/R2QR1K1 b - - 1 11",
        &[],
    )?;
    for multi in [false, true] {
        for limit in [3, 300_000] {
            let mut b = root;
            let mut roots = Roots::new(&mut b);
            let index = roots
                .moves
                .iter()
                .position(|m| m.matches_uci("g7g5"))
                .ok_or("missing pawn advance")?;
            roots.moves.swap(0, index);
            let push = roots.moves[0];
            let mut child = b;
            let _ = child.make_move(push);
            let mut take = None;
            child.legal_moves(|m| {
                if m.matches_uci("f3g5") {
                    take = Some(m)
                }
            });
            let capture = take.ok_or("missing knight capture")?;
            let mut search = Search::new(path.clone(), f64::INFINITY, limit, None, Table::new());
            search.init_evaluation(&b);
            // Put the advance and the sacrificial response first, so the
            // short run is interrupted while the extension is active.
            for (position, m) in [(b, push), (child, capture)] {
                search.table.store(TTEntry {
                    zobrist_key: position.key,
                    best_move: m.code(),
                    halfmove: position.half as u8,
                    depth: 0,
                    score: 0,
                    flag: Flag::Exact,
                });
            }
            let result = without_allocating(|| {
                if multi {
                    search.root_iteration(&mut b, 3, &mut roots)
                } else {
                    search.iteration(&mut b, 3, 0).map(|_| ())
                }
            });
            assert_eq!(result.is_some(), limit > 3);
            assert_eq!(search.extensions, 0);
            assert_eq!(search.path, path);
            assert_eq!(b, root);
        }
    }
    Ok(())
}
