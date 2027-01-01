// Offline retrograde analysis for king and major piece against a lone king.
// The graph contains only legal checks, king steps and unobstructed slider moves.
use crate::major_index::{index, SIZE};
use std::collections::VecDeque;

const DIRECTIONS: [(i8, i8); 8] = [
    (1, 0),
    (-1, 0),
    (0, 1),
    (0, -1),
    (1, 1),
    (1, -1),
    (-1, 1),
    (-1, -1),
];

fn step(sq: usize, (dx, dy): (i8, i8)) -> Option<usize> {
    let x = (sq % 8) as i8 + dx;
    let y = (sq / 8) as i8 + dy;
    ((0..8).contains(&x) && (0..8).contains(&y)).then(|| (y * 8 + x) as usize)
}

fn close(a: usize, b: usize) -> bool {
    (a % 8).abs_diff(b % 8) <= 1 && (a / 8).abs_diff(b / 8) <= 1
}

fn rays(piece: usize, blocker: usize, queen: bool) -> u64 {
    let mut mask = 0;
    for &dir in &DIRECTIONS[..if queen { 8 } else { 4 }] {
        let mut sq = piece;
        while let Some(next) = step(sq, dir) {
            if next == blocker {
                break;
            }
            mask |= 1u64 << next;
            sq = next;
        }
    }
    mask
}

pub fn generate(queen: bool) -> Vec<u8> {
    // 0 represents a draw or unused placement. A mate is 1, all
    // other winning entries store the remaining half-moves plus one.
    let mut value = vec![0u8; SIZE];
    let mut count = vec![0u8; SIZE];
    let mut parents = vec![Vec::<u32>::new(); SIZE];
    let mut queue = VecDeque::new();
    for d in [0usize, 1, 9, 2, 10, 18, 3, 11, 19, 27] {
        for k in 0..64 {
            if close(d, k) {
                continue;
            }
            for p in 0..64 {
                if p == k || p == d {
                    continue;
                }
                let lines = rays(p, k, queen);
                let check = lines & (1 << d) != 0;
                let def = index(d, k, p, true);
                for dir in DIRECTIONS {
                    let Some(to) = step(d, dir) else {
                        continue;
                    };
                    if close(k, to) || lines & (1 << to) != 0 {
                        continue;
                    }
                    count[def] += 1;
                    // Capturing the piece escapes to a permanent draw.
                    // This edge is counted but can never become a win.
                    if to != p {
                        parents[index(to, k, p, false)].push(def as u32);
                    }
                }
                if check {
                    if count[def] == 0 {
                        value[def] = 1;
                        queue.push_back(def);
                    }
                    // The defender cannot already be in check on the attacker's turn.
                    continue;
                }
                let att = index(d, k, p, false);
                for dir in DIRECTIONS {
                    let Some(to) = step(k, dir) else {
                        continue;
                    };
                    if !close(d, to) && to != p {
                        parents[index(d, to, p, true)].push(att as u32);
                    }
                }
                let mut moves = lines;
                while moves != 0 {
                    let to = moves.trailing_zeros() as usize;
                    moves &= moves - 1;
                    parents[index(d, k, to, true)].push(att as u32);
                }
            }
        }
    }
    // In increasing distance order the attacker needs the first winning
    // continuation. The defender loses only after every escape is solved.
    while let Some(child) = queue.pop_front() {
        for &entry in &parents[child] {
            let parent = entry as usize;
            if value[parent] != 0 {
                continue;
            }
            if parent & 4096 != 0 {
                count[parent] -= 1;
                if count[parent] != 0 {
                    continue;
                }
            }
            value[parent] = value[child] + 1;
            queue.push_back(parent);
        }
    }
    value
}
