//! Compare the two unsearched choices without passing the answer to either policy.
use super::{emergency, first_legal, Board, Move, K, P};
use crate::tt;

fn encode(m: Move) -> [u8; 2] {
    [m.from as u8, m.to as u8]
}

pub fn choices(row: &[u8; 10]) -> Result<[u8; 4], &'static str> {
    let [kind, a, c, wk, bk, unit, from, to, _, count] = *row;
    if !(1..=3).contains(&kind) || row[1..8].iter().any(|&s| s >= 64) {
        return Err("bad square or material");
    }
    let mut b = Board {
        pieces: [[0; 6]; 2],
        occ: [0, 0],
        side: 1,
        rights: 0,
        ep: None,
        half: 0,
        full: 1,
        key: 0,
        pawn_key: tt::piece(0, P, a as usize) ^ tt::piece(0, P, c as usize),
    };
    b.pieces[0][P] = (1 << a) | (1 << c);
    b.pieces[0][K] = 1 << wk;
    b.pieces[1][K] = 1 << bk;
    b.pieces[1][kind as usize] = 1 << unit;
    b.occ = [b.pieces[0][P] | b.pieces[0][K], (1 << bk) | (1 << unit)];
    b.key = b.compute_key();
    if (b.occ[0] | b.occ[1]).count_ones() != 5 || b.checked(0) || b.checked(1) {
        return Err("invalid diagram");
    }
    let old = encode(first_legal(&mut b).ok_or("empty position")?);
    let new = encode(emergency::select(&mut b).ok_or("empty fallback")?);
    let mut found = [false; 3];
    let mut legal = 0;
    b.legal_moves(|m| {
        legal += 1;
        let key = encode(m);
        for (value, ok) in [old, new, [from, to]].into_iter().zip(&mut found) {
            *ok |= value == key;
        }
    });
    if legal != count || found != [true; 3] {
        return Err("legal move disagreement");
    }
    Ok([old[0], old[1], new[0], new[1]])
}
