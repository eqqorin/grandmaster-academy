//! Optional, quantized correction to the starter's classical evaluation.
//! A separate accumulator avoids evaluating the 256-wide starter at each leaf.
use crate::Board;
use std::sync::LazyLock;

const WIDTH: usize = 32;
const CAP: i32 = 112;
const BYTES: &[u8] = include_bytes!(concat!(env!("OUT_DIR"), "/residual.bin"));
type Row = [i16; WIDTH];

struct Network {
    features: Vec<Row>,
    bias: Row,
    head: Row,
    #[cfg(gma_dual)]
    other: Row,
    offset: i32,
}

// The build script has validated the format, length and arithmetic bounds.
static NET: LazyLock<Network> = LazyLock::new(|| {
    let mut pairs = BYTES[8..].chunks_exact(2);
    let mut row =
        || std::array::from_fn(|_| i16::from_le_bytes(pairs.next().unwrap().try_into().unwrap()));
    Network {
        features: (0..768).map(|_| row()).collect(),
        bias: row(),
        head: row(),
        #[cfg(gma_dual)]
        other: row(),
        offset: i32::from_le_bytes(BYTES[BYTES.len() - 4..].try_into().unwrap()),
    }
});

#[derive(Clone, Copy, PartialEq, Debug)]
pub(super) struct State([Row; 2]);

impl State {
    pub(super) fn root(b: &Board) -> Self {
        let mut state = Self([NET.bias; 2]);
        for (color, army) in b.pieces.iter().enumerate() {
            for (kind, &mask) in army.iter().enumerate() {
                let mut remaining = mask;
                while remaining != 0 {
                    state.change(color, kind, remaining.trailing_zeros() as usize, true);
                    remaining &= remaining - 1;
                }
            }
        }
        state
    }

    #[inline]
    pub(super) fn change(&mut self, color: usize, kind: usize, sq: usize, add: bool) {
        let net = &*NET;
        for pov in 0..2 {
            let idx = ((color ^ pov) * 6 + kind) * 64 + (sq ^ (pov * 56));
            let row = &net.features[idx];
            let dest = &mut self.0[pov];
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

    #[inline]
    pub(super) fn score(&self, side: usize) -> i32 {
        let net = &*NET;
        let mut cp = net.offset;
        for i in 0..WIDTH {
            cp += i32::from(self.0[side][i].clamp(0, 127)) * i32::from(net.head[i]);
        }
        #[cfg(gma_dual)]
        for i in 0..WIDTH {
            cp += i32::from(self.0[1 - side][i].clamp(0, 127)) * i32::from(net.other[i]);
        }
        (cp.signum() * ((cp.abs() + 32) / 64)).clamp(-CAP, CAP)
    }
}

pub fn evaluate(board: &Board) -> i32 {
    State::root(board).score(board.side)
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::nnue::Stack;
    #[test]
    fn every_special_move_and_null_restore_the_correction() {
        for fen in [
            "r3k2r/1p3ppp/8/3pP3/8/8/P4PPP/R3K2R w KQkq d6 0 11",
            "1r2k3/Ppp5/8/8/8/8/2P2PPP/4K3 w - - 0 1",
            "4k3/2p2ppp/8/8/8/8/pPP5/1R2K3 b - - 0 1",
        ] {
            let mut board = Board::from_fen(fen).unwrap();
            let original = board;
            let mut stack = Stack::default();
            stack.init_correction(&board, 4);
            let mut moves = vec![];
            board.legal_moves(|mv| moves.push(mv));
            for mv in moves {
                let undo = stack.make_move(&mut board, mv);
                assert_eq!(stack.corrections.last(), Some(&State::root(&board)));
                assert_eq!(
                    stack.corrections.last().unwrap().score(board.side),
                    evaluate(&board)
                );
                stack.push();
                assert_eq!(stack.corrections.last(), Some(&State::root(&board)));
                stack.pop();
                stack.unmake_move(&mut board, undo);
                assert_eq!(board, original);
                assert_eq!(stack.corrections.last(), Some(&State::root(&original)));
                assert_eq!(stack.corrections.len(), 1);
            }
        }
    }

    #[test]
    fn bounded_and_color_symmetric() {
        let a = Board::from_fen("4k3/1pp1p3/8/8/8/8/3Q4/4K3 w - - 0 1").unwrap();
        let b = Board::from_fen("4k3/3q4/8/8/8/8/1PP1P3/4K3 b - - 0 1").unwrap();
        assert_eq!(evaluate(&a), evaluate(&b));
        assert!(evaluate(&a).abs() <= CAP);
    }
}
