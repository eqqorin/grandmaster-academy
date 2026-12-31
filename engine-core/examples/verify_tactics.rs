//! Independently solve checking forks and skewers using Crownforge's ordinary legal moves.
//! The stored answer is read only for comparison after solving the position.
use gma_engine::{Board, Move};

fn name(sq: u8) -> [u8; 2] {
    [b'a' + sq % 8, b'1' + sq / 8]
}

fn position(key: &[u8], kind: usize) -> Board {
    let mut grid = [0u8; 64];
    for (i, piece) in key.iter().zip([
        b'k',
        if kind == 0 { b'r' } else { b'q' },
        if kind == 2 { b'R' } else { b'N' },
        b'K',
        b'P',
    ]) {
        assert_eq!(grid[*i as usize], 0);
        grid[*i as usize] = piece;
    }
    let mut fen = String::with_capacity(64);
    for rank in (0..8).rev() {
        let mut count = 0;
        for file in 0..8 {
            let piece = grid[rank * 8 + file];
            if piece == 0 {
                count += 1;
            } else {
                if count > 0 {
                    fen.push((b'0' + count) as char);
                }
                count = 0;
                fen.push(piece as char);
            }
        }
        if count > 0 {
            fen.push((b'0' + count) as char);
        }
        if rank != 0 {
            fen.push('/');
        }
    }
    let side = fen.len() + 1;
    fen.push_str(" b - - 0 1");
    assert!(!Board::from_fen(&fen).unwrap().in_check());
    fen.replace_range(side..side + 1, "w");
    let board = Board::from_fen(&fen).unwrap();
    assert!(!board.in_check());
    board
}

fn legal(mut b: Board, list: &mut Vec<Move>) {
    list.clear();
    b.legal_moves(|m| list.push(m));
}

#[derive(Default)]
struct Solver {
    checks: Vec<Move>,
    replies: Vec<Move>,
    captures: Vec<Move>,
}

impl Solver {
    fn solve(&mut self, root: Board, attacker: [u8; 2], target: [u8; 2]) -> ([u8; 2], usize) {
        legal(root, &mut self.checks);
        let mut answer = None;
        'candidate: for &mv in &self.checks {
            let mut b = root;
            let _ = b.make_move(mv);
            if !b.in_check() {
                continue;
            }
            let uci = mv.uci();
            let u = uci.as_bytes();
            if u[..2] != attacker || u[2..] == target {
                continue;
            }
            let dest = [u[2], u[3]];
            legal(b, &mut self.replies);
            if self.replies.is_empty() {
                continue;
            }
            for &reply in &self.replies {
                let mut c = b;
                let _ = c.make_move(reply);
                // The slider must still sit on its original square.
                if reply.uci().as_bytes()[..2] == target {
                    continue 'candidate;
                }
                legal(c, &mut self.captures);
                let Some(&take) = self
                    .captures
                    .iter()
                    .find(|m| m.uci().as_bytes() == [dest[0], dest[1], target[0], target[1]])
                else {
                    continue 'candidate;
                };
                let _ = c.make_move(take);
                let mut recapture = false;
                c.legal_moves(|m| recapture |= m.uci().as_bytes()[2..] == target);
                if recapture {
                    continue 'candidate;
                }
            }
            assert!(
                answer.replace((dest, self.replies.len())).is_none(),
                "ambiguous exercise"
            );
        }
        answer.expect("unsolved exercise")
    }
}

fn main() {
    let mut args = std::env::args().skip(1);
    let data = std::fs::read(args.next().expect("sweep path")).unwrap();
    let workers = args
        .next()
        .unwrap_or_else(|| "1".to_owned())
        .parse::<usize>()
        .unwrap();
    assert!((1..=16).contains(&workers) && !data.is_empty() && data.len() % 6 == 0);
    let mut previous = None;
    for record in data.as_chunks::<6>().0 {
        assert!(record[5] < 192 && record[0] % 8 < 4 && (8..56).contains(&record[4]));
        let key = (record[5] / 64, &record[..5]);
        assert!(
            previous.is_none_or(|old| old < key),
            "repeated or unordered position"
        );
        previous = Some(key);
    }
    let results = std::thread::scope(|scope| {
        let tasks: Vec<_> = data
            .chunks(6 * (data.len() / 6).div_ceil(workers))
            .map(|chunk| {
                scope.spawn(move || {
                    let mut solver = Solver::default();
                    let mut histogram = [[0u64; 9]; 3];
                    for (i, r) in chunk.as_chunks::<6>().0.iter().enumerate() {
                        let kind = usize::from(r[5] / 64);
                        let root = position(&r[..5], kind);
                        let (answer, replies) = solver.solve(root, name(r[2]), name(r[1]));
                        assert_eq!(
                            answer,
                            name(r[5] % 64),
                            "different solution for {}",
                            root.to_fen()
                        );
                        histogram[kind][replies] += 1;
                        if (i + 1) % 500000 == 0 {
                            eprintln!("worker solved {}", i + 1);
                        }
                    }
                    histogram
                })
            })
            .collect();
        let mut result = [[0u64; 9]; 3];
        for task in tasks {
            let counts = task.join().unwrap();
            for i in 0..3 {
                for j in 0..9 {
                    result[i][j] += counts[i][j];
                }
            }
        }
        result
    });
    println!("{results:?}");
}
