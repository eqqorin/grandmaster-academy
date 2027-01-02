//! Geometric threats. Pinned attackers can still influence search order.
//! Nothing here changes the legal move set.
use crate::board::*;
use crate::movegen::attacks;
#[cfg(any(test, feature = "escape-order"))]
use crate::{movegen::pop, Move};

#[derive(Clone, Copy, Default)]
struct Control {
    all: u64,
    pawn: u64,
    minor: u64,
    rook: u64,
}

#[derive(Default)]
pub(crate) struct Threats([Control; 2]);

impl Threats {
    #[inline]
    pub(crate) fn new(b: &Board, pawns: [u64; 2]) -> Self {
        Self(std::array::from_fn(|c| {
            let king = b.pieces[c][K].trailing_zeros() as usize;
            Control {
                pawn: pawns[c],
                all: pawns[c] | attacks(K, king, 0),
                ..Control::default()
            }
        }))
    }

    #[inline]
    pub(crate) fn add(&mut self, color: usize, piece: usize, mask: u64) {
        let map = &mut self.0[color];
        map.all |= mask;
        match piece {
            N | B => map.minor |= mask,
            R => map.rook |= mask,
            _ => {}
        }
    }

    #[inline]
    fn targets(&self, b: &Board, c: usize) -> u64 {
        let us = &b.pieces[c];
        let foe = self.0[1 - c];
        let loose = foe.all & !self.0[c].all;
        let minor = us[N] | us[B];
        let heavy = us[R] | us[Q];
        ((loose | foe.pawn) & (minor | heavy)) | (foe.minor & heavy) | (foe.rook & us[Q])
    }

    #[cfg(any(test, feature = "escape-value"))]
    #[inline]
    fn cost(&self, b: &Board, c: usize) -> i32 {
        let hits = self.targets(b, c);
        if hits == 0 {
            return 0;
        }
        let men = &b.pieces[c];
        let count = hits.count_ones() as i32;
        let value = 30 * count
            + 14 * (hits & men[R]).count_ones() as i32
            + 30 * (hits & men[Q]).count_ones() as i32;
        // The side to move may rescue one target. Multiple threats cost extra.
        (if b.side == c { value / 2 } else { value }) + 20 * (count - 1)
    }

    #[cfg(any(test, feature = "escape-value"))]
    #[inline]
    pub(crate) fn score(&self, b: &Board) -> i32 {
        (self.cost(b, 1 - b.side) - self.cost(b, b.side)).clamp(-180, 180)
    }
}

#[cfg(any(test, feature = "escape-order"))]
#[derive(Default)]
pub(crate) struct Escapes {
    from: u64,
    forbidden: u64,
}

#[cfg(any(test, feature = "escape-order"))]
impl Escapes {
    #[inline]
    fn coverage(b: &Board) -> Threats {
        let pawns = std::array::from_fn(|c| {
            let set = b.pieces[c][P];
            let front = if c == 0 { set << 8 } else { set >> 8 };
            ((front & 0xfefe_fefe_fefe_fefe) >> 1) | ((front & 0x7f7f_7f7f_7f7f_7f7f) << 1)
        });
        let mut coverage = Threats::new(b, pawns);
        let occ = b.occ[0] | b.occ[1];
        for (c, pieces) in b.pieces.iter().enumerate() {
            for (kind, &set) in pieces.iter().enumerate().take(Q + 1).skip(N) {
                let mut units = set;
                while units != 0 {
                    coverage.add(c, kind, attacks(kind, pop(&mut units), occ));
                }
            }
        }
        coverage
    }

    #[inline]
    pub(crate) fn collect(b: &Board) -> Self {
        let map = Self::coverage(b);
        Self {
            from: map.targets(b, b.side),
            forbidden: map.0[1 - b.side].all | b.occ[0] | b.occ[1],
        }
    }

    #[inline]
    pub(crate) fn rescues(&self, b: &Board, mv: Move) -> bool {
        if self.from & (1 << mv.from) == 0 || self.forbidden & (1 << mv.to) != 0 {
            return false;
        }
        // Recheck rays opened by vacating the attacked square.
        let occ = (b.occ[0] | b.occ[1]) ^ (1 << mv.from);
        let enemy = &b.pieces[1 - b.side];
        (enemy[B] | enemy[Q]) & attacks(B, mv.to, occ) == 0
            && (enemy[R] | enemy[Q]) & attacks(R, mv.to, occ) == 0
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn escape(b: &Board, uci: &str) -> Option<bool> {
        let mask = Escapes::collect(b);
        let mut found = None;
        let mut copy = *b;
        copy.legal_moves(|m| {
            if m.uci() == uci {
                found = Some(mask.rescues(b, m));
            }
        });
        found
    }

    #[test]
    fn hung_bishop_can_retreat_on_either_side() -> Result<(), &'static str> {
        let white = Board::from_fen("rnb1k2r/ppp2ppp/8/4N2n/4PB2/2P5/PP3bPP/RN1K1B1R w kq - 2 9")?;
        let black = Board::from_fen("rn1k1b1r/pp3Bpp/2p5/4pb2/4n2N/8/PPP2PPP/RNB1K2R b KQ - 2 9")?;
        assert_eq!(escape(&white, "f4c1"), Some(true));
        assert_eq!(escape(&black, "f5c8"), Some(true));
        assert_eq!(escape(&white, "f1b5"), Some(false));
        assert_eq!(escape(&white, "f4g3"), Some(false));
        let a = Escapes::coverage(&white);
        let b = Escapes::coverage(&black);
        assert_eq!(a.score(&white), b.score(&black));
        assert_eq!(a.cost(&white, 0), 15);
        Ok(())
    }

    #[test]
    fn moving_along_the_same_rook_ray_is_unsafe() -> Result<(), &'static str> {
        let b = Board::from_fen("4k3/8/8/8/3Q4/8/1K6/3r4 w - - 0 1")?;
        assert_eq!(escape(&b, "d4d5"), Some(false));
        assert_eq!(escape(&b, "d4d1"), Some(false));
        assert_eq!(escape(&b, "d4c4"), Some(true));
        Ok(())
    }

    #[test]
    fn cheaper_attackers_matter_even_when_defended() -> Result<(), &'static str> {
        let b = Board::from_fen("6k1/8/8/8/1n3p2/3R2N1/2P5/6K1 w - - 0 1")?;
        let map = Escapes::coverage(&b);
        assert_eq!(map.targets(&b, 0), b.pieces[0][N] | b.pieces[0][R]);
        assert_eq!(map.cost(&b, 0), 57);
        let equal = Board::from_fen("6k1/8/8/8/1n6/3B4/2P5/6K1 w - - 0 1")?;
        assert_eq!(Escapes::coverage(&equal).cost(&equal, 0), 0);
        Ok(())
    }
}
