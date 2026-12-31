//! Standard big-endian Polyglot entries. No native or browser dependencies.
use crate::{
    board::{K, P},
    Board, Move,
};

const KEYS: &[u8; 781 * 8] = include_bytes!("../book/polyglot.keys");
pub const STARTER: &[u8] = include_bytes!("../book/starter.bin");

fn read_u64(data: &[u8]) -> u64 {
    u64::from_be_bytes(data[..8].try_into().unwrap())
}
fn key(index: usize) -> u64 {
    read_u64(&KEYS[8 * index..])
}

pub fn polyglot_key(board: &Board) -> u64 {
    let mut hash = if board.side == 0 { key(780) } else { 0 };
    for (side, pieces) in board.pieces.iter().enumerate() {
        for (kind, &mask) in pieces.iter().enumerate() {
            let mut pieces = mask;
            while pieces != 0 {
                let sq = pieces.trailing_zeros() as usize;
                hash ^= key((2 * kind + 1 - side) * 64 + sq);
                pieces &= pieces - 1;
            }
        }
    }
    for flag in 0..4 {
        if board.rights & (1 << flag) != 0 {
            hash ^= key(768 + flag);
        }
    }
    // Polyglot uses pseudo-capturability even when the pawn is pinned.
    if let Some(sq) = board.ep {
        let rank = sq ^ 8;
        let pawns = board.pieces[board.side][P];
        if (sq % 8 != 0 && pawns & (1 << (rank - 1)) != 0)
            || (sq % 8 != 7 && pawns & (1 << (rank + 1)) != 0)
        {
            hash ^= key(772 + sq % 8);
        }
    }
    hash
}

fn encode(mv: Move) -> u16 {
    let to = if mv.kind == K && mv.from.abs_diff(mv.to) == 2 {
        if mv.to > mv.from {
            mv.from + 3
        } else {
            mv.from - 4
        }
    } else {
        mv.to
    };
    ((mv.promote << 12) | (mv.from << 6) | to) as u16
}

/// The caller supplies randomness, making play reproducible in tests.
/// Input must be sorted by key. Skip corrupt, disabled and illegal moves.
pub fn choose(bytes: &[u8], b: &Board, random: u32) -> Option<Move> {
    let mut legal = entries(bytes, b);
    legal.truncate(4);
    let total: u64 = legal.iter().map(|p| u64::from(p.2)).sum();
    let mut draw = (u64::from(random) * total) >> 32;
    for (_, mv, w) in legal {
        if draw < u64::from(w) {
            return Some(mv);
        }
        draw -= u64::from(w);
    }
    None
}

/// Retain all legal weighted moves until the persona has adjusted them.
pub(crate) fn entries(bytes: &[u8], b: &Board) -> Vec<(u16, Move, u32)> {
    if bytes.len() % 16 != 0 || b.full > 12 || b.half >= 100 {
        return vec![];
    }
    let hash = polyglot_key(b);
    let mut lo = 0;
    let mut hi = bytes.len() / 16;
    while lo < hi {
        let mid = lo + (hi - lo) / 2;
        if read_u64(&bytes[mid * 16..]) < hash {
            lo = mid + 1;
        } else {
            hi = mid;
        }
    }
    let tail = &bytes[lo * 16..];
    if tail.is_empty() || read_u64(tail) != hash {
        return vec![];
    }
    let mut legal = Vec::new();
    let mut copy = *b;
    copy.legal_moves(|m| legal.push((encode(m), m, 0u32)));
    for entry in tail
        .as_chunks::<16>()
        .0
        .iter()
        .take_while(|r| read_u64(*r) == hash)
    {
        let code = u16::from_be_bytes([entry[8], entry[9]]);
        let weight = u16::from_be_bytes([entry[10], entry[11]]);
        if let Some((_, _, w)) = legal.iter_mut().find(|(k, _, _)| *k == code) {
            *w = w.saturating_add(u32::from(weight)).min(65535);
        }
    }
    legal.retain(|&(_, _, w)| w > 0);
    legal.sort_unstable_by_key(|&(code, _, w)| (std::cmp::Reverse(w), code));
    legal
}

#[cfg(test)]
mod tests {
    use super::*;
    const START: &str = "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq -";
    #[test]
    fn every_bundled_move_is_reachable_and_legal() {
        check_book(STARTER);
        check_book(include_bytes!("../book/gambits.bin"));
    }
    fn check_book(book: &[u8]) {
        use std::collections::{BTreeMap, HashSet};
        let mut rows = BTreeMap::<u64, Vec<u16>>::new();
        assert_eq!(book.len() % 16, 0);
        let mut last = 0;
        for entry in book.as_chunks::<16>().0 {
            let key = read_u64(entry);
            assert!(key >= last);
            last = key;
            rows.entry(key)
                .or_default()
                .push(u16::from_be_bytes([entry[8], entry[9]]));
        }
        let mut visited = HashSet::new();
        let mut todo = vec![Board::from_fen(START).unwrap()];
        while let Some(mut b) = todo.pop() {
            let hash = polyglot_key(&b);
            let Some(codes) = rows.get(&hash) else {
                continue;
            };
            if !visited.insert(hash) {
                continue;
            }
            assert!(choose(book, &b, 0).is_some());
            let mut moves = Vec::new();
            b.legal_moves(|m| moves.push(m));
            for code in codes {
                let mv = *moves.iter().find(|&&m| encode(m) == *code).unwrap();
                let mut child = b;
                let _ = child.make_move(mv);
                todo.push(child);
            }
        }
        assert_eq!(rows.len(), visited.len());
    }

    #[test]
    fn standard_keys_including_pinned_ep() {
        for (fen, expected) in [
            (START, 0x463b96181691fc9c),
            (
                "rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq e3",
                0x823c9b50fd114196,
            ),
            ("4k3/8/8/3pP3/8/8/8/4K3 w - d6", 0x5f442aad040588ec),
            ("k3r3/8/8/3pP3/8/8/8/4K3 w - d6", 0xfc93a44181d50f4e),
            ("r3k2r/8/8/8/8/8/8/R3K2R b KQkq -", 0x05741f66c60de55a),
        ] {
            assert_eq!(polyglot_key(&Board::from_fen(fen).unwrap()), expected);
        }
    }
    fn entry(b: &Board, code: u16, weight: u16) -> Vec<u8> {
        [
            polyglot_key(b).to_be_bytes().as_slice(),
            &code.to_be_bytes(),
            &weight.to_be_bytes(),
            &[0; 4],
        ]
        .concat()
    }
    #[test]
    fn legal_weighted_choices_and_special_moves() {
        let b = Board::from_fen(START).unwrap();
        assert_ne!(
            choose(STARTER, &b, 0).unwrap().uci(),
            choose(STARTER, &b, u32::MAX).unwrap().uci()
        );
        let mut data = entry(&b, 12 * 64 + 28, 3);
        data.extend(entry(&b, 11 * 64 + 27, 1));
        data.extend(entry(&b, 0xffff, 60000));
        data.extend(entry(&b, 10 * 64 + 26, 0));
        assert_eq!(choose(&data, &b, 0xbfffffff).unwrap().uci(), "e2e4");
        assert_eq!(choose(&data, &b, 0xc0000000).unwrap().uci(), "d2d4");
        assert!(choose(&data[1..], &b, 0).is_none());
        for (fen, code, uci) in [
            ("4k3/8/8/8/8/8/8/R3K2R w KQ -", 4 * 64 + 7, "e1g1"),
            ("r3k2r/8/8/8/8/8/8/4K3 b kq -", 60 * 64 + 56, "e8c8"),
            ("4k3/P7/8/8/8/8/8/4K3 w - -", 4096 + 48 * 64 + 56, "a7a8n"),
        ] {
            let b = Board::from_fen(fen).unwrap();
            assert_eq!(choose(&entry(&b, code, 1), &b, 0).unwrap().uci(), uci);
        }
    }
}
