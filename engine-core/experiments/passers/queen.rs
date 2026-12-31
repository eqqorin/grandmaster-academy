//! Offline enumeration only. A five-piece diagram, not a game-history proof.
use crate::{board::*, tt, Move};
use std::fs::OpenOptions;
use std::io::{self, BufWriter, Write};

fn diagram(
    kind: usize,
    left: usize,
    right: usize,
    white: usize,
    black: usize,
    unit: usize,
) -> Option<Board> {
    let mut b = Board {
        pieces: [[0; 6]; 2],
        occ: [0; 2],
        side: 0,
        rights: 0,
        ep: None,
        half: 0,
        full: 1,
        key: 0,
        pawn_key: 0,
    };
    b.pieces[0][P] = (1 << left) | (1 << right);
    b.pieces[0][K] = 1 << white;
    b.pieces[1][K] = 1 << black;
    b.pieces[1][kind] = 1 << unit;
    b.occ = [
        b.pieces[0][P] | b.pieces[0][K],
        b.pieces[1][K] | b.pieces[1][kind],
    ];
    if (b.occ[0] | b.occ[1]).count_ones() != 5 || b.checked(0) || b.checked(1) {
        return None;
    }
    b.key = b.compute_key();
    b.pawn_key = tt::piece(0, P, left) ^ tt::piece(0, P, right);
    Some(b)
}

// White has at most 8 king moves and two sets of 12 promotion moves.
// Black has only its king and a single knight, bishop or rook.
fn legal(mut b: Board) -> impl Iterator<Item = Move> {
    let mut list = [None; 32];
    let mut size = 0;
    b.legal_moves(|m| {
        list[size] = Some(m);
        size += 1
    });
    list.into_iter().take(size).flatten()
}

fn can_queen(b: Board) -> bool {
    legal(b).any(|m| {
        if m.promote != Q {
            return false;
        }
        let mut child = b;
        let _ = child.make_move(m);
        let mut mobile = false;
        for response in legal(child) {
            if response.to == m.to {
                return false;
            }
            mobile = true;
        }
        mobile || child.in_check()
    })
}

fn key(b: Board) -> Option<(Move, u8)> {
    let mut chosen = None;
    'root: for m in legal(b) {
        // No pawn starts on rank seven. A pawn must reach it on this move.
        if m.kind != P || m.to / 8 != 6 {
            continue;
        }
        let mut child = b;
        let _ = child.make_move(m);
        let mut count = 0;
        for r in legal(child) {
            let mut d = child;
            let _ = d.make_move(r);
            if !can_queen(d) {
                continue 'root;
            }
            count += 1;
        }
        if count == 0 {
            continue;
        }
        if chosen.is_some() || b.occ[1] & (1 << m.to) != 0 {
            return None;
        }
        chosen = Some((m, count));
    }
    chosen
}

pub fn run(kind: usize, path: &str) -> io::Result<()> {
    assert!([N, B, R].contains(&kind));
    let mut out = BufWriter::new(OpenOptions::new().write(true).create_new(true).open(path)?);
    let mut totals = [[0u64; 3]; 3];
    // Lexicographic order within each shard. Adjacent files uniquely determine left and right.
    for (class, (lr, rr)) in [(4, 5), (5, 4), (5, 5)].into_iter().enumerate() {
        for file in 0..7 {
            let left = 8 * lr + file;
            let right = 8 * rr + file + 1;
            for w in 0..64 {
                for k in 0..64 {
                    for u in 0..64 {
                        let Some(b) = diagram(kind, left, right, w, k, u) else {
                            continue;
                        };
                        totals[class][0] += 1;
                        if let Some((m, n)) = key(b) {
                            totals[class][1] += 1;
                            totals[class][2] += u64::from(n);
                            out.write_all(&[
                                kind as u8,
                                class as u8,
                                file as u8,
                                w as u8,
                                k as u8,
                                u as u8,
                                m.from as u8,
                                n,
                            ])?;
                        }
                    }
                }
            }
        }
        eprintln!("{kind} {class} {:?}", totals[class]);
    }
    out.flush()?;
    println!("{totals:?}");
    Ok(())
}
