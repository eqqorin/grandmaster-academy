//! Offline pruning study. Compare two real positions with the same side to
//! move. Compare only non-check positions at equal piece counts outside a pass.
use super::*;

#[derive(Clone, Copy, Default)]
pub(super) struct Snapshot {
    static_cp: Option<i32>,
    material: u32,
}

impl Snapshot {
    pub(super) fn new(b: &Board, cp: Option<i32>) -> Self {
        Self {
            static_cp: cp,
            material: (b.occ[0] | b.occ[1]).count_ones(),
        }
    }

    pub(super) fn trend(self, previous: Self) -> i32 {
        match (self.static_cp, previous.static_cp) {
            (Some(a), Some(b)) if self.material == previous.material && self.material >= 12 => {
                a - b
            }
            _ => 0,
        }
    }
}

pub(super) fn reduction(normal: u8, depth: u8, legal: usize, history: i32, trend: i32) -> u8 {
    if trend >= 25 && history > 0 {
        normal.saturating_sub(1)
    } else if trend <= -25 && history < 0 && legal >= 8 && depth >= 4 {
        (normal + 1).min(depth - 2)
    } else {
        normal
    }
}

// In narrow endgames a hypothetical pass can hide zugzwang. Require
// either more than one non-pawn piece or enough material on the board.
pub(super) fn null_reduction(b: &Board, depth: u8, surplus: i32, trend: i32) -> Option<u8> {
    let us = &b.pieces[b.side];
    let count = (b.occ[0] | b.occ[1]).count_ones();
    // Keep the existing KQK conversion search and its null-history rule.
    if count == 3 && us[Q] != 0 {
        return Some(NULL_REDUCTION);
    }
    if count <= 8 && (us[N] | us[B] | us[R] | us[Q]).count_ones() <= 1 {
        return None;
    }
    let r = if count >= 12 && depth >= 6 && surplus >= 100 && trend >= 0 {
        4
    } else if depth <= 5 && (surplus < 40 || trend <= -25) {
        2
    } else {
        3
    };
    Some(r)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn unstable_positions_and_changes_of_material() {
        let current = Snapshot {
            static_cp: Some(-20),
            material: 21,
        };
        assert_eq!(current.trend(Snapshot::default()), 0);
        assert_eq!(
            current.trend(Snapshot {
                static_cp: Some(120),
                material: 22
            }),
            0
        );
        assert_eq!(
            current.trend(Snapshot {
                static_cp: Some(20),
                material: 21
            }),
            -40
        );
        assert_eq!(reduction(1, 4, 8, -1, -40), 2);
        assert_eq!(reduction(2, 4, 8, -1, -40), 2);
        assert_eq!(reduction(1, 5, 4, 200, 60), 0);
        assert_eq!(reduction(1, 5, 4, -1, 60), 1);
    }

    #[test]
    fn null_is_conservative_in_endings_and_shallow_nodes() {
        let b = Board::from_fen("4k3/8/8/8/4P3/8/2N5/4K3 w - -").unwrap();
        assert_eq!(null_reduction(&b, 8, 200, 40), None);
        let b = Board::from_fen("7k/8/8/8/8/8/4Q3/K7 w - -").unwrap();
        assert_eq!(null_reduction(&b, 4, 900, 0), Some(3));
        let b = Board::from_fen("rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq -").unwrap();
        assert_eq!(null_reduction(&b, 4, 15, 0), Some(2));
        assert_eq!(null_reduction(&b, 6, 120, 25), Some(4));
        assert_eq!(null_reduction(&b, 6, 120, -55), Some(3));
    }
}
