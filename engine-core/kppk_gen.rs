//! Solve two white pawns against a lone king at build time. A row is a
//! bitboard of defending king locations for one fixed attacking king.
//! Both pawn moves and captures restart the fifty-move clock.

const PAIRS: usize = 48 * 47 / 2;

fn pair(a: usize, b: usize) -> usize {
    let upper = a.max(b) - 8;
    upper * (upper - 1) / 2 + a.min(b) - 8
}

fn bit(sq: usize) -> u64 {
    1 << sq
}

fn neighbors(m: u64) -> u64 {
    let sides = ((m & 0x7f7f_7f7f_7f7f_7f7f) << 1) | ((m & 0xfefe_fefe_fefe_fefe) >> 1);
    sides | ((m | sides) << 8) | ((m | sides) >> 8)
}

fn attacks(pawns: u64) -> u64 {
    ((pawns & 0x7f7f_7f7f_7f7f_7f7f) << 9) | ((pawns & 0xfefe_fefe_fefe_fefe) << 7)
}

// After a king captures one pawn, it is the pawn side's turn.
fn remaining(kpk: &[u8], p: usize, us: usize, them: usize) -> bool {
    let flip = if p % 8 > 3 { 7 } else { 0 };
    let row = (p / 8 - 1) * 4 + (p ^ flip) % 8;
    kpk[row * 8192 + (us ^ flip) * 64 + (them ^ flip)] != 0
}

fn promotion(kpk: &[u8], to: usize, other: usize, us: usize) -> u64 {
    let safe = !(bit(us) | neighbors(bit(us)) | attacks(bit(other)));
    let can_capture = if safe & bit(to) != 0 && !remaining(kpk, other, us, to) {
        neighbors(bit(to))
    } else {
        0
    };
    let mut won = 0;
    // A queen can stalemate where a rook would win. For either officer
    // the defender must have no drawing capture and cannot be stalemated.
    for queen in [false, true] {
        let mut cover = 0;
        for (dx, dy) in [(1, 0), (-1, 0), (0, -1), (-1, -1), (1, -1)] {
            if !queen && dx * dy != 0 {
                continue;
            }
            let (mut x, mut y) = ((to % 8) as i32 + dx, 7 + dy);
            while (0..8).contains(&x) && (0..8).contains(&y) {
                let sq = (y * 8 + x) as usize;
                cover |= bit(sq);
                if sq == other || sq == us {
                    break;
                }
                x += dx;
                y += dy;
            }
        }
        won |= cover | attacks(bit(other)) | neighbors(safe & !cover);
    }
    won & !can_capture & !bit(to)
}

fn set_distances(row: &mut [u8], mut fresh: u64, distance: u8) {
    while fresh != 0 {
        row[fresh.trailing_zeros() as usize] = distance;
        fresh &= fresh - 1;
    }
}

pub fn solve(kpk: &[u8]) -> Vec<u8> {
    let mut wins = vec![[0u64; 128]; PAIRS];
    let mut out = vec![0u8; PAIRS * 8192];
    // Advancing either pawn always increases the sorted pair index.
    for q in (9..56).rev() {
        for p in (8..q).rev() {
            let id = pair(p, q);
            let pawns = bit(p) | bit(q);
            let checks = attacks(pawns);
            let mut legal = [0u64; 64];
            let mut defense = [0u64; 64];
            let mut escape = [0u64; 64];
            let mut movable = [0u64; 64];
            let mut won = [0u64; 128];
            for us in 0..64 {
                if bit(us) & pawns != 0 {
                    continue;
                }
                let vacant = !(bit(us) | neighbors(bit(us)));
                defense[us] = vacant & !pawns;
                legal[us] = defense[us] & !checks;
                let allowed = vacant & !checks;
                movable[us] = neighbors(allowed) | checks;
                for (from, other) in [(p, q), (q, p)] {
                    if allowed & bit(from) != 0 && !remaining(kpk, other, us, from) {
                        escape[us] |= neighbors(bit(from));
                    }
                    let to = from + 8;
                    if to == other || to == us {
                        continue;
                    }
                    if to >= 56 {
                        won[us] |= promotion(kpk, to, other, us);
                    } else {
                        won[us] |= wins[pair(to, other)][64 + us];
                        if from < 16 && to + 8 != other && to + 8 != us {
                            won[us] |= wins[pair(to + 8, other)][64 + us] & !bit(to);
                        }
                    }
                }
                won[us] &= legal[us];
                let base = id * 8192 + us * 64;
                set_distances(&mut out[base..], won[us], 1);
            }
            // Synchronous waves preserve minimum distance for the strong
            // king and maximum delay for the defender. Cycles are draws.
            for ply in 1..=255u8 {
                let old = won;
                for us in 0..64 {
                    if legal[us] == 0 {
                        continue;
                    }
                    let mut adjacent = neighbors(bit(us)) & !pawns;
                    while adjacent != 0 {
                        won[us] |= old[64 + adjacent.trailing_zeros() as usize] & legal[us];
                        adjacent &= adjacent - 1;
                    }
                    let exits = if ply == 1 {
                        legal[us]
                    } else {
                        legal[us] & !old[us]
                    };
                    won[64 + us] = defense[us] & movable[us] & !(escape[us] | neighbors(exits));
                }
                if ply > 1 && old == won {
                    break;
                }
                for i in 0..128 {
                    set_distances(&mut out[id * 8192 + i * 64..], won[i] & !old[i], ply);
                }
                assert!(ply < 255, "KPPK failed to converge");
            }
            wins[id] = won;
        }
    }
    out
}

// Index a dictionary of 64-square rows. Invalid king placements are never
// probed. Giving those cells the row's usual distance improves deduplication.
pub fn pack(table: &[u8]) -> Vec<u8> {
    use std::collections::BTreeMap;
    let mut rows = BTreeMap::new();
    let mut packed = Vec::with_capacity(2 * PAIRS * 128);
    let mut pool = Vec::new();
    for q in 9..56 {
        for p in 8..q {
            let pawns = bit(p) | bit(q);
            for i in 0..128 {
                let us = i % 64;
                let start = (pair(p, q) * 128 + i) * 64;
                let mut row = [0u8; 32];
                let mut invalid = bit(us) | neighbors(bit(us)) | pawns;
                if i < 64 {
                    invalid |= attacks(pawns);
                }
                for j in 0..64 {
                    let d = if invalid & bit(j) != 0 {
                        1 + (i / 64) as u8
                    } else {
                        table[start + j]
                    };
                    assert!(d < 16, "KPPK distance overflow");
                    row[j / 2] |= d << (4 * (j % 2));
                }
                let entry = rows.entry(row).or_insert_with(|| {
                    let offset = u16::try_from(pool.len() / 32).expect("KPPK row limit");
                    pool.extend_from_slice(&row);
                    offset
                });
                packed.extend_from_slice(&entry.to_le_bytes());
            }
        }
    }
    packed.extend(pool);
    packed
}
