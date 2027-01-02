// Private research crate only. Generate all moves with Crownforge, then
// look up each successor directly, independently of Fathom's root list.
use crate::board::{Board, B, K, N, P, R};
use std::io::{self, Read};

extern "C" {
    fn prepare_table() -> i32;
    fn raw_wdl(w: u64, b: u64, k: u64, r: u64, bishop: u64, n: u64, p: u64, side: u32) -> u32;
}

fn probe(b: Board) -> u32 {
    let [w, black] = b.pieces;
    // SAFETY: the bridge takes only integers. Initialization is checked
    // before reading the file. This verifier runs on a single thread.
    let value = unsafe {
        raw_wdl(b.occ[0], b.occ[1], w[K] | black[K], black[R], black[B], black[N], w[P], b.side as u32)
    };
    assert!(matches!(value, 0 | 2 | 4));
    value
}

pub fn run() -> io::Result<()> {
    // SAFETY: called exactly once in the offline command, with no concurrent env writes.
    assert_eq!(unsafe { prepare_table() }, 1);
    let mut data = Vec::new();
    io::stdin().read_to_end(&mut data)?;
    assert!(!data.is_empty() && data.len() % 10 == 0);
    let mut prev = [0u8; 6];
    let mut totals = [[0u64; 3]; 4];
    for a in data.chunks_exact(10) {
        assert!(prev.as_slice() < &a[..6]);
        prev.copy_from_slice(&a[..6]);
        let [kind, group, file, wk, bk, unit] = prev.map(usize::from);
        assert!((1..=3).contains(&kind) && group < 4 && file < 6 && wk < 64 && bk < 64 && unit < 64);
        let left = [32, 40, 32, 40][group] + file;
        let right = [34, 34, 42, 42][group] + file;
        let mut pieces = [[0; 6]; 2];
        pieces[0][K] = 1 << wk;
        pieces[0][P] = (1 << left) | (1 << right);
        pieces[1][K] = 1 << bk;
        pieces[1][kind] = 1 << unit;
        let occ = [pieces[0][K] | pieces[0][P], pieces[1][K] | pieces[1][kind]];
        let mut board = Board { pieces, occ, side: 0, rights: 0, ep: None, half: 0, full: 1, key: 0, pawn_key: 0 };
        assert_eq!((occ[0] | occ[1]).count_ones(), 5);
        assert!(!board.checked(0) && !board.checked(1));
        board.key = board.compute_key();
        board.pawn_key = crate::tt::piece(0, P, left) ^ crate::tt::piece(0, P, right);
        let root = u32::from(a[8]);
        assert!(matches!(root, 2 | 4) && probe(board) == root);
        let original = board;
        let (mut count, mut hits) = (0, 0);
        board.legal_moves(|m| {
            count += 1;
            let mut child = original;
            let _ = child.make_move(m);
            let value = 4 - probe(child);
            assert!(value <= root);
            if value == root {
                hits += 1;
                assert_eq!([m.from as u8, m.to as u8], [a[6], a[7]]);
            }
        });
        assert!(count >= 3 && count == a[9] && hits == 1);
        totals[group][usize::from(root==2)] += 1;
        totals[group][2] += u64::from(count);
    }
    println!("{totals:?}");
    Ok(())
}
