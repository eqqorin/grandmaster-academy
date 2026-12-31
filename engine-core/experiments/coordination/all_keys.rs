//! Run the full native playing search from scratch on every generated position.
use gma_engine::{search::search_until, Board};
use std::sync::atomic::AtomicBool;

fn position(record: &[u8]) -> String {
    let mut cells = [0; 64];
    for (sq, piece) in record[..5].iter().zip(*b"kKQPp") {
        let index = usize::from(*sq);
        assert_eq!(cells[index], 0);
        cells[index] = piece;
    }
    let mut fen = String::with_capacity(60);
    for row in cells.as_chunks::<8>().0.iter().rev() {
        let mut gap = 0;
        for &p in row {
            if p == 0 {
                gap += 1;
                continue;
            }
            if gap > 0 {
                fen.push(char::from(b'0' + gap));
                gap = 0;
            }
            fen.push(char::from(p));
        }
        if gap > 0 {
            fen.push(char::from(b'0' + gap));
        }
        fen.push('/');
    }
    fen.pop();
    fen.push_str(" w - - 0 1");
    fen
}

fn check(records: &[u8]) -> [u64; 5] {
    let stop = AtomicBool::new(false);
    let mut stats = [0; 5];
    for rec in records.as_chunks::<10>().0 {
        let fen = position(rec);
        let result = search_until(&fen, &[], 64, 120000, 4000, &stop).expect("native search");
        let best = result.best_move.as_deref().expect("no move");
        assert_eq!(Some(best), result.pv.first().map(String::as_str));
        assert!((1..=4000).contains(&result.nodes));
        let hit = best.as_bytes() == &rec[5..9];
        let proven = result.mate_in == Some(2);
        let mut board = Board::from_fen(&fen).expect("bad FEN");
        for m in &result.pv {
            let mut found = None;
            board.legal_moves(|mv| {
                if mv.uci() == *m {
                    found = Some(mv);
                }
            });
            let _ = board.make_move(found.expect("illegal move"));
        }
        if proven {
            assert!(hit && result.pv.len() == 3 && board.in_check() && board.perft(1) == 0);
        }
        if !hit || !proven {
            eprintln!("{fen} {best} {:?} {}", result.mate_in, result.nodes);
        }
        stats[0] += 1;
        stats[1] += u64::from(hit);
        stats[2] += u64::from(proven);
        stats[3] += result.nodes;
        stats[4] = stats[4].max(result.nodes);
    }
    stats
}

fn main() {
    let mut args = std::env::args().skip(1);
    let data = std::fs::read(args.next().expect("stream")).expect("input");
    let threads: usize = args.next().expect("worker count").parse().expect("number");
    assert!(!data.is_empty() && data.len() % 10 == 0 && (1..=8).contains(&threads));
    let mut totals = [0; 5];
    std::thread::scope(|scope| {
        let workers: Vec<_> = data
            .chunks((data.len() / 10).div_ceil(threads) * 10)
            .map(|chunk| scope.spawn(|| check(chunk)))
            .collect();
        for job in workers {
            let part = job.join().expect("worker");
            for i in 0..4 {
                totals[i] += part[i];
            }
            totals[4] = totals[4].max(part[4]);
        }
    });
    assert_eq!(totals[0] as usize, data.len() / 10);
    println!("{totals:?}");
}
