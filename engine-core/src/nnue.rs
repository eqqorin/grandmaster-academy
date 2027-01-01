//! Shared 768-feature transformer. Both colors have an accumulator. Only the
//! side-to-move perspective feeds the 256-wide head. No king-square buckets.
use crate::{Board, Move, Undo};
use std::sync::LazyLock;

const WIDTH: usize = 256;
const HIDDEN: usize = 32;
const INPUT: usize = 768;
const MAGIC: &[u8; 8] = b"GMANET01";
pub const NET_SIZE: usize =
    8 + INPUT * WIDTH * 2 + WIDTH * 2 + HIDDEN * WIDTH + HIDDEN * 4 + HIDDEN + 4;
const EMBEDDED: &[u8] = include_bytes!(concat!(env!("OUT_DIR"), "/embedded.nnue"));
static MODEL: LazyLock<Option<Network>> = LazyLock::new(|| Network::decode(EMBEDDED).ok());

#[cfg(not(target_arch = "wasm32"))]
pub fn verifies_weights(expected: &[u8]) -> bool {
    !expected.is_empty() && EMBEDDED == expected && embedded().is_some()
}

pub fn embedded() -> Option<&'static Network> {
    MODEL.as_ref()
}

type Row = [i16; WIDTH];
#[repr(align(32))]
#[derive(Copy, Clone, PartialEq, Debug)]
struct Accumulator([Row; 2]);

pub struct Network {
    ft: Vec<Row>,
    bias: Row,
    hidden: [[i8; WIDTH]; HIDDEN],
    hidden_bias: [i32; HIDDEN],
    output: [i8; HIDDEN],
    output_bias: i32,
}

impl Network {
    pub fn decode(bytes: &[u8]) -> Result<Self, &'static str> {
        if bytes.len() != NET_SIZE || !bytes.starts_with(MAGIC) {
            return Err("Invalid GMA v1 network size or magic");
        }
        // The exact length check above covers every read below.
        let mut data = bytes[8..].iter().copied();
        let mut row = || {
            std::array::from_fn(|_| {
                i16::from_le_bytes([data.next().unwrap(), data.next().unwrap()])
            })
        };
        let ft: Vec<Row> = (0..INPUT).map(|_| row()).collect();
        let bias: Row = row();
        // At most 32 pieces, plus the bias. Removing pieces before adding
        // replacements also keeps every intermediate sum in i16 range.
        if ft
            .iter()
            .flatten()
            .chain(&bias)
            .any(|v| v.unsigned_abs() > 992)
        {
            return Err("Unsafe feature weight");
        }
        let hidden = std::array::from_fn(|_| std::array::from_fn(|_| data.next().unwrap() as i8));
        let i32le = |it: &mut std::iter::Copied<std::slice::Iter<'_, u8>>| {
            i32::from_le_bytes(std::array::from_fn(|_| it.next().unwrap()))
        };
        let hidden_bias: [i32; HIDDEN] = std::array::from_fn(|_| i32le(&mut data));
        let output = std::array::from_fn(|_| data.next().unwrap() as i8);
        let output_bias = i32le(&mut data);
        if hidden_bias
            .iter()
            .chain([&output_bias])
            .any(|b| b.unsigned_abs() > 1_000_000)
        {
            return Err("Unsafe dense bias");
        }
        Ok(Self {
            ft,
            bias,
            hidden,
            hidden_bias,
            output,
            output_bias,
        })
    }

    pub fn evaluate(&self, board: &Board) -> i32 {
        self.forward(&self.root(board).0[board.side])
    }

    /// The starter network only seeds quiet moves at the root. Share the
    /// parent transform while keeping siblings independent, including castles.
    pub(crate) fn quiet_scores(&self, b: &Board, mut emit: impl FnMut(Move, i32)) {
        let root = self.root(b);
        b.pseudo_moves(|mv| {
            if mv.promote != 0 || crate::search::victim(b, mv).is_some() {
                return;
            }
            let mut child = *b;
            let mut acc = root;
            let _ = child.apply_move(mv, |color, kind, sq, add| {
                self.change(&mut acc, color, kind, sq, add)
            });
            if !child.checked(b.side) {
                emit(mv, self.forward(&acc.0[child.side]));
            }
        });
    }

    fn root(&self, b: &Board) -> Accumulator {
        let mut acc = Accumulator([self.bias; 2]);
        for (color, side) in b.pieces.iter().enumerate() {
            for (kind, &bits) in side.iter().enumerate() {
                let mut pieces = bits;
                while pieces != 0 {
                    self.change(
                        &mut acc,
                        color,
                        kind,
                        pieces.trailing_zeros() as usize,
                        true,
                    );
                    pieces &= pieces - 1;
                }
            }
        }
        acc
    }

    #[inline]
    fn change(&self, acc: &mut Accumulator, color: usize, kind: usize, sq: usize, add: bool) {
        for (pov, dest) in acc.0.iter_mut().enumerate() {
            let index = ((color ^ pov) * 6 + kind) * 64 + (sq ^ (pov * 56));
            let row = &self.ft[index];
            // Fixed trip counts let LLVM vectorize the add/sub loops on simd128.
            if add {
                for i in 0..WIDTH {
                    dest[i] += row[i];
                }
            } else {
                for i in 0..WIDTH {
                    dest[i] -= row[i];
                }
            }
        }
    }

    fn forward(&self, input: &Row) -> i32 {
        let x = input.map(|v| v.clamp(0, 127));
        let mut sum = self.output_bias;
        for h in 0..HIDDEN {
            let v = dot(&x, &self.hidden[h]) + self.hidden_bias[h];
            let activation = ((v + 32) >> 6).clamp(0, 127);
            sum += activation * i32::from(self.output[h]);
        }
        // Round to nearest centipawn, ties away from zero. Never enter mate range.
        (sum.signum() * ((sum.abs() * 512 + 4064) / 8128)).clamp(-20000, 20000)
    }
}

#[cfg(not(all(target_arch = "wasm32", target_feature = "simd128")))]
#[inline]
fn dot(x: &Row, w: &[i8; WIDTH]) -> i32 {
    x.iter()
        .zip(w)
        .map(|(&a, &b)| i32::from(a) * i32::from(b))
        .sum()
}

#[cfg(all(target_arch = "wasm32", target_feature = "simd128"))]
#[inline]
fn dot(x: &Row, w: &[i8; WIDTH]) -> i32 {
    use core::arch::wasm32::*;
    // SAFETY: unaligned v128 loads cover exactly 16 weights and 16
    // activations per iteration. Both arrays contain WIDTH elements.
    unsafe {
        let mut total = i32x4_splat(0);
        for i in (0..WIDTH).step_by(16) {
            let a = v128_load(x.as_ptr().add(i).cast());
            let b = v128_load(x.as_ptr().add(i + 8).cast());
            let weights = v128_load(w.as_ptr().add(i).cast());
            total = i32x4_add(total, i32x4_dot_i16x8(a, i16x8_extend_low_i8x16(weights)));
            total = i32x4_add(total, i32x4_dot_i16x8(b, i16x8_extend_high_i8x16(weights)));
        }
        i32x4_extract_lane::<0>(total)
            + i32x4_extract_lane::<1>(total)
            + i32x4_extract_lane::<2>(total)
            + i32x4_extract_lane::<3>(total)
    }
}

// Owned by one search, separate from the Copy board used for SEE/perft.
// Preallocate on the heap. A pop only changes the vector length.
#[derive(Default)]
pub(crate) struct Stack<'a> {
    net: Option<&'a Network>,
    frames: Vec<Accumulator>,
}

impl<'a> Stack<'a> {
    pub(crate) fn new(net: Option<&'a Network>, board: &Board, max_ply: usize) -> Self {
        let mut frames = Vec::new();
        if let Some(n) = net {
            frames.reserve_exact(max_ply + 1);
            frames.push(n.root(board));
        }
        Self { net, frames }
    }
    #[inline]
    pub(crate) fn score(&self, b: &Board) -> Option<i32> {
        self.net
            .map(|net| net.forward(&self.frames.last().unwrap().0[b.side]))
    }
    #[inline]
    pub(crate) fn push(&mut self) {
        if let Some(&parent) = self.frames.last() {
            self.frames.push(parent);
        }
    }
    #[inline]
    pub(crate) fn pop(&mut self) {
        if self.net.is_some() {
            debug_assert!(self.frames.len() > 1);
            self.frames.truncate(self.frames.len() - 1);
        }
    }
    #[inline]
    pub(crate) fn change(&mut self, color: usize, kind: usize, sq: usize, add: bool) {
        if let Some(net) = self.net {
            net.change(self.frames.last_mut().unwrap(), color, kind, sq, add);
        }
    }
    #[inline]
    pub(crate) fn make_move(&mut self, b: &mut Board, mv: Move) -> Undo {
        if self.net.is_none() {
            return b.make_move(mv);
        }
        self.push();
        b.apply_move(mv, |color, kind, sq, add| self.change(color, kind, sq, add))
    }
    #[inline]
    pub(crate) fn unmake_move(&mut self, b: &mut Board, undo: Undo) {
        b.unmake_move(undo);
        self.pop();
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn synthetic() -> Network {
        let mut bytes = vec![0; NET_SIZE];
        bytes[..8].copy_from_slice(MAGIC);
        let mut n = Network::decode(&bytes).unwrap();
        let mut state = 12345u32;
        for x in n.ft.iter_mut().flatten() {
            state = state.wrapping_mul(1664525).wrapping_add(1013904223);
            *x = (state >> 26) as i16 - 32;
        }
        n.hidden[0].fill(1);
        n.output[0] = 80;
        n
    }

    #[test]
    fn quiet_root_deltas_match_all_legal_rebuilds() -> Result<(), &'static str> {
        let net = synthetic();
        for fen in [
            "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq -",
            "r3k2r/8/8/8/8/8/8/R3K2R b KQkq -",
            "1r2k3/P7/8/3pP3/8/8/8/4K3 w - d6",
            "4k3/8/8/8/1b6/8/8/2B1K3 w - -",
        ] {
            let mut board = Board::from_fen(fen)?;
            let root = board;
            let mut expected = vec![];
            board.legal_moves(|mv| {
                if mv.promote == 0 && crate::search::victim(&root, mv).is_none() {
                    let mut child = root;
                    let _ = child.make_move(mv);
                    expected.push((mv.code(), net.evaluate(&child)));
                }
            });
            let mut got = vec![];
            net.quiet_scores(&board, |mv, score| got.push((mv.code(), score)));
            assert_eq!(got, expected, "{fen}");
            assert_eq!(board, root);
        }
        Ok(())
    }

    fn walk(b: &mut Board, stack: &mut Stack, depth: usize) {
        let n = stack.net.unwrap();
        assert_eq!(stack.frames.last(), Some(&n.root(b)));
        assert_eq!(stack.score(b), Some(n.evaluate(b)));
        if depth == 0 {
            return;
        }
        let parent = *b;
        let original = *stack.frames.last().unwrap();
        let mut moves = Vec::new();
        b.legal_moves(|m| moves.push(m));
        for mv in moves {
            let undo = stack.make_move(b, mv);
            walk(b, stack, depth - 1);
            stack.unmake_move(b, undo);
            assert_eq!(parent, *b);
            assert_eq!(&original, stack.frames.last().unwrap());
        }
    }

    #[test]
    fn all_special_moves_and_undo_match_rebuilds() {
        let net = synthetic();
        for fen in [
            "r3k2r/8/8/3pP3/8/8/8/R3K2R w KQkq d6",
            "1r4k1/P7/8/8/8/8/6p1/4K2R w K -",
            "4k3/8/8/8/2Pp4/8/8/4K3 b - c3",
            "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq -",
        ] {
            let mut b = Board::from_fen(fen).unwrap();
            let mut stack = Stack::new(Some(&net), &b, 3);
            walk(&mut b, &mut stack, 3);
            assert_eq!(stack.frames.len(), 1);
        }
    }

    #[test]
    fn format_and_integer_arithmetic() {
        if !EMBEDDED.is_empty() {
            Network::decode(EMBEDDED).unwrap();
        }
        let mut bytes = vec![0; NET_SIZE];
        assert!(Network::decode(&bytes).is_err());
        bytes[..8].copy_from_slice(MAGIC);
        assert!(Network::decode(&bytes[1..]).is_err());
        bytes[9] = 4;
        assert!(Network::decode(&bytes).is_err());
        bytes[9] = 0;
        bytes[NET_SIZE - 1] = 0x7f;
        assert!(Network::decode(&bytes).is_err());
        let mut n = synthetic();
        n.hidden[0].fill(64);
        n.output[0] = -64;
        assert_eq!(n.forward(&[127; WIDTH]), -512);
        assert_eq!(n.forward(&[-10; WIDTH]), 0);
        assert_eq!(n.forward(&[1024; WIDTH]), -512);
    }
}
