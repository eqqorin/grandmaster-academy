//! A standalone enumerator. Reuse Crownforge's chess rules with no hash probes.
#![allow(dead_code)]
mod board;
mod make_move;
mod movegen;
use board::*;
use make_move::Move;
use movegen::QuietChecks;
mod search {
    pub(crate) const VALUE: [i32; 6] = [100, 320, 330, 500, 900, 20000];
}
mod tt {
    pub fn piece(_: usize, _: usize, _: usize) -> u64 {
        0
    }
    pub fn state(_: u8, _: Option<usize>) -> u64 {
        0
    }
    pub fn side_key() -> u64 {
        0
    }
}
impl Board {
    pub fn compute_key(&self) -> u64 {
        0
    }
}

fn some(b: &Board, mut test: impl FnMut(Move, &Board) -> bool) -> bool {
    let mut ok = false;
    b.pseudo_moves(|mv| {
        if ok {
            return;
        }
        let mut next = *b;
        let _ = next.make_move(mv);
        if !next.checked(b.side) && test(mv, &next) {
            ok = true
        }
    });
    ok
}
fn mate(b: &Board) -> bool {
    b.in_check() && !some(b, |_, _| true)
}
fn finish(b: &Board) -> bool {
    let possible = QuietChecks::new(b);
    let mut found = false;
    b.pseudo_moves(|mv| {
        if found || (mv.promote == 0 && Some(mv.to) != b.ep && !possible.possible(mv)) {
            return;
        }
        let mut after = *b;
        let _ = after.make_move(mv);
        if !after.checked(b.side) && mate(&after) {
            found = true
        }
    });
    found
}
fn forces(b: &Board) -> bool {
    let mut any = false;
    let fails = some(b, |_, child| {
        any = true;
        !finish(child)
    });
    any && !fails
}
fn unique(b: &Board) -> Option<Move> {
    if finish(b) {
        return None;
    }
    let mut answer = None;
    let ambiguous = some(b, |mv, child| {
        if !forces(child) {
            return false;
        }
        if answer.is_some() || child.in_check() || b.occ[1] & (1 << mv.to) != 0 || mv.promote != 0 {
            return true;
        }
        answer = Some(mv);
        false
    });
    if ambiguous {
        None
    } else {
        answer
    }
}
fn board(id: usize) -> Option<Board> {
    // 24 bits. Four king files on Black's eighth rank, a black pawn in front
    // and a white pawn one push short of attacking it. White king on rank 1 or 2.
    let file = (id >> 22) & 3;
    let squares = [
        (id >> 18) & 15,
        (id >> 12) & 63,
        (id >> 6) & 63,
        33 + file,
        56 + file,
        id & 63,
        48 + file,
    ];
    let mut pieces = [[0u64; 6]; 2];
    let mut occ = [0u64; 2];
    for (&sq, (side, k)) in
        squares
            .iter()
            .zip([(0, K), (0, Q), (0, B), (0, P), (1, K), (1, R), (1, P)])
    {
        let bit = 1u64 << sq;
        if (occ[0] | occ[1]) & bit != 0 {
            return None;
        }
        pieces[side][k] = bit;
        occ[side] |= bit;
    }
    let b = Board {
        pieces,
        occ,
        side: 0,
        rights: 0,
        ep: None,
        half: 0,
        full: 1,
        pawn_key: 0,
        key: 0,
    };
    (!b.checked(0) && !b.checked(1)).then_some(b)
}
fn main() {
    let mut legal = 0;
    let mut count = 0;
    for n in 0..(1usize << 20) {
        let id = (n * 7056419 + 1270559) & 0xff_ffff;
        if let Some(b) = board(id) {
            legal += 1;
            if let Some(mv) = unique(&b) {
                count += 1;
                println!("{}|{}|{}|{}", n, id, b.to_fen(), mv.uci());
            }
        }
        if n % 131072 == 131071 {
            eprintln!("{} {} {}", n + 1, legal, count)
        }
    }
}
