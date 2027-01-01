//! Deterministic SplitMix64 keys and a lock-free direct-mapped table.
use crate::{Board, Move};

const SIDE: usize = 12 * 64;
const RIGHTS: usize = SIDE + 1;
const EP: usize = RIGHTS + 16;
static KEYS: [u64; EP + 8] = {
    let mut keys = [0; EP + 8];
    let mut state = 0x474d_412d_7630_2e32u64;
    let mut i = 0;
    while i < keys.len() {
        state = state.wrapping_add(0x9e37_79b9_7f4a_7c15);
        let mut z = state;
        z = (z ^ (z >> 30)).wrapping_mul(0xbf58_476d_1ce4_e5b9);
        z = (z ^ (z >> 27)).wrapping_mul(0x94d0_49bb_1331_11eb);
        keys[i] = z ^ (z >> 31);
        i += 1;
    }
    keys
};

#[inline]
pub(crate) fn piece(side: usize, kind: usize, sq: usize) -> u64 {
    KEYS[(side * 6 + kind) * 64 + sq]
}

#[inline]
pub(crate) fn state(rights: u8, ep: Option<usize>) -> u64 {
    KEYS[RIGHTS + rights as usize] ^ ep.map_or(0, |sq| KEYS[EP + sq % 8])
}

pub(crate) fn side_key() -> u64 {
    KEYS[SIDE]
}

impl Board {
    pub fn zobrist_key(&self) -> u64 {
        self.key
    }

    pub(crate) fn compute_key(&self) -> u64 {
        let mut key = state(self.rights, self.ep);
        if self.side == 1 {
            key ^= side_key();
        }
        for (color, army) in self.pieces.iter().enumerate() {
            for (kind, &mask) in army.iter().enumerate() {
                let mut bits = mask;
                while bits != 0 {
                    key ^= piece(color, kind, bits.trailing_zeros() as usize);
                    bits &= bits - 1;
                }
            }
        }
        key
    }

    // A raw FEN may report an EP square even if every capture is illegal.
    // Normalize only for repetition, retaining all four state fields in the TT.
    pub(crate) fn repetition_key(&self) -> u64 {
        match self.ep {
            Some(sq) if !self.has_legal_ep(sq) => self.key ^ KEYS[EP + sq % 8],
            _ => self.key,
        }
    }
}

#[derive(Clone, Copy, Debug, Default, PartialEq, Eq)]
#[repr(u8)]
pub enum Flag {
    #[default]
    Exact,
    Alpha, // upper bound
    Beta,  // lower bound
}

// Source, target and promotion in 15 bits. No legal move has code 0.
impl Move {
    pub(crate) fn code(self) -> u16 {
        (self.from | self.to << 6 | self.promote << 12) as u16
    }
}

#[derive(Clone, Copy, Debug, Default)]
#[repr(C)]
pub struct TTEntry {
    pub zobrist_key: u64,
    pub score: i16,
    pub best_move: u16,
    pub depth: u8, // 0 is empty, quiescence nodes are not cached
    pub flag: Flag,
    pub(crate) halfmove: u8,
}

mod slot;
use slot::{Slot, COUNT};

impl TTEntry {
    fn pack(self) -> u64 {
        self.score as u16 as u64
            | (self.best_move as u64) << 16
            | (self.depth as u64) << 32
            | (self.flag as u64) << 40
            | (self.halfmove as u64) << 48
    }
    fn unpack(zobrist_key: u64, data: u64) -> Option<Self> {
        let depth = (data >> 32) as u8;
        if depth == 0 {
            return None;
        }
        let flag = match (data >> 40) as u8 {
            0 => Flag::Exact,
            1 => Flag::Alpha,
            2 => Flag::Beta,
            _ => return None,
        };
        Some(Self {
            zobrist_key,
            depth,
            flag,
            score: data as i16,
            best_move: (data >> 16) as u16,
            halfmove: (data >> 48) as u8,
        })
    }
}

// Direct WASM-to-WASM calls. Each worker links its own sidecar instance
// to the same WebAssembly.Memory before instantiating the search engine.
#[cfg(target_arch = "wasm32")]
#[link(wasm_import_module = "../sharedTable.js")]
extern "C" {
    fn tt_read(key: u64) -> u64;
    fn tt_write(key: u64, data: u64);
    fn claim() -> u32;
}

// A worker can retain one allocation between requests. Taking ownership
// keeps simultaneous and nested searches isolated. No slot locks or new
// shared memory are required. The high byte is private to local tables.
type Storage = (Box<[Slot]>, u8);
thread_local! {
    static SPARE: std::cell::Cell<Option<Storage>> = const { std::cell::Cell::new(None) };
}

pub(crate) enum TranspositionTable {
    Local(Box<[Slot]>, u8),
    #[cfg(target_arch = "wasm32")]
    Shared,
}
pub(crate) use TranspositionTable as Table;

impl Drop for TranspositionTable {
    fn drop(&mut self) {
        match self {
            Self::Local(slots, tag) => {
                let _ = SPARE.try_with(|spare| spare.set(Some((std::mem::take(slots), *tag))));
            }
            #[cfg(target_arch = "wasm32")]
            Self::Shared => {}
        }
    }
}

impl TranspositionTable {
    pub(crate) fn new() -> Self {
        if let Ok(Some((mut slots, previous))) = SPARE.try_with(std::cell::Cell::take) {
            let tag = previous.wrapping_add(1);
            if tag == 0 {
                // The next tag would alias the oldest entries.
                slots.fill_with(Slot::empty);
            }
            return Self::Local(slots, tag);
        }
        Self::Local((0..COUNT).map(|_| Slot::empty()).collect(), 0)
    }

    pub(crate) fn probe(&self, key: u64) -> Option<TTEntry> {
        let data = match self {
            Self::Local(slots, tag) => {
                let data = slots[key as usize & (COUNT - 1)].probe(key);
                if (data >> 56) as u8 != *tag {
                    return None;
                }
                data
            }
            #[cfg(target_arch = "wasm32")]
            Self::Shared => unsafe { tt_read(key) },
        };
        TTEntry::unpack(key, data)
    }

    pub(crate) fn store(&self, entry: TTEntry) {
        let key = entry.zobrist_key;
        match self {
            Self::Local(slots, tag) => {
                let data = entry.pack() | (u64::from(*tag) << 56);
                slots[key as usize & (COUNT - 1)].store(key, data);
            }
            #[cfg(target_arch = "wasm32")]
            Self::Shared => unsafe { tt_write(key, entry.pack()) },
        }
    }

    pub(crate) fn claim_nodes(&self) -> u32 {
        match self {
            Self::Local(..) => 64,
            #[cfg(target_arch = "wasm32")]
            Self::Shared => unsafe { claim() },
        }
    }
}
#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn keys_round_trip() {
        fn walk(b: &mut Board, depth: u8) {
            assert_eq!(b.key, b.compute_key());
            assert_eq!(b.pawn_key, Board::from_fen(&b.to_fen()).unwrap().pawn_key);
            if depth == 0 {
                return;
            }
            let before = *b;
            let mut moves = vec![];
            b.legal_moves(|m| moves.push(m));
            for m in moves {
                let undo = b.make_move(m);
                walk(b, depth - 1);
                b.unmake_move(undo);
                assert_eq!(*b, before);
            }
        }
        for fen in [
            "r3k2r/8/8/8/8/8/8/R3K2R w KQkq -",
            "4k3/8/8/3pP3/8/8/8/4K3 w - d6",
            "1r2k3/P7/8/8/8/8/7p/4K1R1 w - -",
            "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR b KQkq -",
        ] {
            walk(&mut Board::from_fen(fen).unwrap(), 3);
        }
    }

    #[test]
    fn repetition_requires_legal_ep() {
        for (layout, legal) in [
            ("4k3/8/8/3pP3/8/8/8/4K3", true),
            ("4k3/8/8/3p4/8/8/8/4K3", false),
            ("k3r3/8/8/3pP3/8/8/8/4K3", false),
        ] {
            let a = Board::from_fen(&format!("{layout} w - d6")).unwrap();
            let b = Board::from_fen(&format!("{layout} w - -")).unwrap();
            assert_ne!(a.key, b.key);
            assert_eq!(a.repetition_key() != b.repetition_key(), legal);
        }
    }

    #[cfg(not(target_arch = "wasm32"))]
    #[test]
    fn recycled_tables_isolate_searches_and_clear_on_tag_wrap() {
        SPARE.with(|spare| spare.set(None));
        let entry = TTEntry {
            zobrist_key: 19,
            depth: 23,
            halfmove: 99,
            ..TTEntry::default()
        };
        let first = Table::new();
        first.store(entry);
        first.store(TTEntry {
            zobrist_key: 20,
            ..entry
        });
        let Table::Local(a, _) = &first;
        let ptr = a.as_ptr();
        {
            let other = Table::new();
            assert!(other.probe(19).is_none());
            assert!(first.probe(19).is_some());
        }
        drop(first);
        for i in 1..=256 {
            let fresh = Table::new();
            let Table::Local(b, tag) = &fresh;
            assert_eq!(ptr, b.as_ptr());
            assert_eq!(*tag, i as u8);
            assert!(fresh.probe(19).is_none() && fresh.probe(20).is_none());
            fresh.store(TTEntry { depth: 1, ..entry });
            assert_eq!(
                fresh.probe(19).map(|e| (e.depth, e.halfmove)),
                Some((1, 99))
            );
        }
    }

    #[test]
    fn full_key_and_depth() {
        assert_eq!(std::mem::size_of::<TTEntry>(), 16);
        let tt = Table::new();
        assert!(tt.probe(0).is_none());
        let entry = TTEntry {
            zobrist_key: 10,
            depth: 4,
            ..TTEntry::default()
        };
        tt.store(entry);
        tt.store(TTEntry { depth: 2, ..entry });
        assert_eq!(tt.probe(10).unwrap().depth, 4);
        assert!(tt.probe(10 + COUNT as u64).is_none());
    }

    #[test]
    fn contended_slots_and_signed_scores() {
        assert_eq!(std::mem::size_of::<Slot>(), 16);
        let table = Table::new();
        std::thread::scope(|scope| {
            for id in 0..8u64 {
                let tt = &table;
                scope.spawn(move || {
                    let key = (id << 56) | 42;
                    let entry = TTEntry {
                        zobrist_key: key,
                        score: -30000 + id as i16,
                        best_move: 1234,
                        depth: 42,
                        flag: Flag::Beta,
                        halfmove: 99,
                    };
                    for _ in 0..50000 {
                        tt.store(entry);
                        if let Some(hit) = tt.probe(key) {
                            assert_eq!(hit.pack(), entry.pack());
                        }
                    }
                });
            }
        });
    }
}
