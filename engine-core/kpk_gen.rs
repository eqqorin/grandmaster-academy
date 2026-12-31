//! Build a king-and-pawn versus king table from the rules of chess.
//! Pawn moves go to higher, already solved ranks. King moves form a
//! fixed point within each rank. Unresolved cycles are draws.

fn distance(a: usize, b: usize) -> usize {
    (a % 8).abs_diff(b % 8).max((a / 8).abs_diff(b / 8))
}

fn attacks(pawn: usize, king: usize) -> bool {
    king / 8 == pawn / 8 + 1 && (pawn % 8).abs_diff(king % 8) == 1
}

fn ray(piece: usize, king: usize, blocker: usize, queen: bool) -> bool {
    let dx = (piece % 8).abs_diff(king % 8);
    let dy = (piece / 8).abs_diff(king / 8);
    (dx == 0 || dy == 0 || (queen && dx == dy))
        && !(distance(piece, blocker) + distance(blocker, king) == dx.max(dy)
            && (dx == dy || piece % 8 == blocker % 8 || piece / 8 == blocker / 8))
}

fn promotion(sq: usize, us: usize, them: usize, adjacent: &[Vec<usize>]) -> bool {
    if distance(sq, them) == 1 && distance(us, sq) > 1 {
        return false; // The new piece can be captured immediately.
    }
    // A rook may be needed to avoid stalemating with a queen.
    [true, false].into_iter().any(|queen| {
        ray(sq, them, us, queen)
            || adjacent[them]
                .iter()
                .any(|&next| next != sq && distance(next, us) > 1 && !ray(sq, next, us, queen))
    })
}

fn index(pawn: usize, us: usize, them: usize, defending: bool) -> usize {
    (((pawn / 8 - 1) * 4 + pawn % 8) * 2 + defending as usize) * 4096 + us * 64 + them
}

pub fn solve() -> Vec<u8> {
    // Normalize the pawn to White on files a through d. Zero is a draw.
    // A winning state's byte counts plies until the next winning push.
    let mut table = vec![0u8; 24 * 2 * 4096];
    let adjacent: Vec<Vec<usize>> = (0..64)
        .map(|a| (0..64).filter(|&b| distance(a, b) == 1).collect())
        .collect();
    for rank in (1..=6).rev() {
        for file in 0..4 {
            let p = 8 * rank + file;
            let to = p + 8;
            let mut positions = Vec::new();
            for us in 0..64 {
                for them in 0..64 {
                    if distance(us, them) <= 1 || p == us || p == them {
                        continue;
                    }
                    let can_push = to != us
                        && to != them
                        && !attacks(p, them)
                        && if rank == 6 {
                            promotion(to, us, them, &adjacent)
                        } else {
                            table[index(to, us, them, true)] != 0
                                || (rank == 1
                                    && to + 8 != us
                                    && to + 8 != them
                                    && table[index(to + 8, us, them, true)] != 0)
                        };
                    if can_push {
                        table[index(p, us, them, false)] = 1;
                    }
                    positions.push((us, them));
                }
            }
            // Alternate sides so the first wave to reach a state gives
            // minimax distance, independent of square traversal order.
            for ply in 2..=255u8 {
                let defending = ply % 2 == 0;
                let mut changed = false;
                for &(us, them) in &positions {
                    let id = index(p, us, them, defending);
                    if table[id] != 0 {
                        continue;
                    }
                    let win = if defending {
                        let mut escape = false;
                        let mut legal = false;
                        for &next in &adjacent[them] {
                            if distance(us, next) <= 1 || attacks(p, next) {
                                continue;
                            }
                            legal = true;
                            if next == p || table[index(p, us, next, false)] == 0 {
                                escape = true;
                                break;
                            }
                        }
                        legal && !escape
                    } else {
                        !attacks(p, them)
                            && adjacent[us].iter().any(|&next| {
                                next != p
                                    && distance(next, them) > 1
                                    && table[index(p, next, them, true)] != 0
                            })
                    };
                    if win {
                        table[id] = ply;
                        changed = true;
                    }
                }
                if !changed {
                    break;
                }
                assert!(ply < 255, "KPK failed to converge");
            }
        }
    }
    table
}
