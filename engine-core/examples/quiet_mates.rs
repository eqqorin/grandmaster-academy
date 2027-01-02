//! Construct unique quiet mate-in-two keys. This offline enumerator uses
//! Crownforge's legal moves and never consults an engine score or a book.
use gma_engine::{Board, Move};
use std::fs::OpenOptions;
use std::io::{self, BufWriter, Write};

fn diagram(squares: [u8; 5]) -> Option<Board> {
    let mut grid = [0; 64];
    for (square, piece) in squares.into_iter().zip(*b"kKQPp") {
        let cell = &mut grid[usize::from(square)];
        if *cell != 0 {
            return None;
        }
        *cell = piece;
    }
    let mut fen = String::with_capacity(64);
    for (i, row) in grid.as_chunks::<8>().0.iter().rev().enumerate() {
        if i != 0 {
            fen.push('/');
        }
        let mut empty = 0;
        for &piece in row {
            if piece == 0 {
                empty += 1;
                continue;
            }
            if empty > 0 {
                fen.push(char::from(b'0' + empty));
                empty = 0;
            }
            fen.push(char::from(piece));
        }
        if empty > 0 {
            fen.push(char::from(b'0' + empty));
        }
    }
    let side = fen.len() + 1;
    fen.push_str(" b - - 0 1");
    if Board::from_fen(&fen).ok()?.in_check() {
        return None;
    }
    fen.replace_range(side..side + 1, "w");
    let b = Board::from_fen(&fen).ok()?;
    (!b.in_check()).then_some(b)
}

// The largest possible side in this family has one queen (27 moves),
// king (8), and a pawn (up to 12 promotion choices). No castling rights.
fn moves(mut b: Board) -> impl Iterator<Item = Move> {
    let mut list = [None; 48];
    let mut count = 0;
    b.legal_moves(|m| {
        list[count] = Some(m);
        count += 1;
    });
    list.into_iter().take(count).flatten()
}

fn mate_in_one(pos: Board) -> bool {
    moves(pos).any(|m| {
        let mut b = pos;
        let _ = b.make_move(m);
        b.in_check() && moves(b).next().is_none()
    })
}

fn solve(root: Board) -> Option<(Move, u8)> {
    let mut answer = None;
    'choice: for mv in moves(root) {
        let mut b = root;
        let _ = b.make_move(mv);
        let mut replies = 0;
        for reply in moves(b) {
            let mut c = b;
            let _ = c.make_move(reply);
            if !mate_in_one(c) {
                continue 'choice;
            }
            replies += 1;
        }
        // A checking key (including mate in one) disqualifies the position.
        // Stalemate never qualifies. A forcing capture is checked separately.
        if b.in_check() {
            return None;
        }
        if replies == 0 {
            continue;
        }
        if answer.is_some() {
            return None;
        }
        answer = Some((mv, replies));
    }
    answer
}

fn quiet(root: Board, squares: [u8; 5]) -> Option<([u8; 4], u8)> {
    let (mv, n) = solve(root)?;
    let bytes: [u8; 4] = mv.uci().as_bytes().try_into().ok()?;
    if (bytes[2] - b'a') + 8 * (bytes[3] - b'1') == squares[4] {
        return None;
    }
    Some((bytes, n))
}

fn main() -> io::Result<()> {
    let mut args = std::env::args().skip(1);
    let file = args.next().expect("fresh path");
    let start: u8 = args
        .next()
        .expect("first king square")
        .parse()
        .expect("index");
    let end: u8 = args
        .next()
        .expect("exclusive end square")
        .parse()
        .expect("index");
    assert!(start < end && end <= 64);
    let mut dst = BufWriter::new(OpenOptions::new().write(true).create_new(true).open(file)?);
    let (mut total, mut solved, mut lines, mut many) = (0u64, 0u64, 0u64, 0u64);
    for wk in start..end {
        if !(32..56).contains(&wk) {
            continue;
        }
        for bk in 56..60u8 {
            let distance = (wk % 8).abs_diff(bk % 8).max(7 - wk / 8);
            if !(2..=3).contains(&distance) {
                continue;
            }
            for wq in 0..64 {
                for wp in 8..48 {
                    for bp in 8..56 {
                        let squares = [bk, wk, wq, wp, bp];
                        let Some(board) = diagram(squares) else {
                            continue;
                        };
                        total += 1;
                        if let Some((uci, n)) = quiet(board, squares) {
                            dst.write_all(&squares)?;
                            dst.write_all(&uci)?;
                            dst.write_all(&[n])?;
                            solved += 1;
                            lines += u64::from(n);
                            many += u64::from(n > 1);
                        }
                    }
                }
            }
            dst.flush()?;
            eprintln!(
                "wk {wk} bk {bk} legal {total} quiet {solved} replies {lines} multiple {many}"
            );
        }
    }
    println!("{total} {solved} {lines} {many}");
    dst.flush()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn quiet_queen_king_and_pawn_keys() {
        for (squares, answer, replies) in [
            ([56, 40, 11, 35, 10], *b"d2b4", 4), // all four promotion replies
            ([58, 40, 19, 37, 45], *b"a6b6", 1),
            ([58, 40, 48, 45, 19], *b"f6f7", 2),
        ] {
            let root = diagram(squares).expect("legal quiet position");
            assert_eq!(quiet(root, squares), Some((answer, replies)));
        }
    }

    #[test]
    fn reject_checks_overlaps_and_immediate_mate() {
        assert!(diagram([56, 40, 48, 27, 12]).is_none());
        assert!(diagram([56, 40, 11, 27, 49]).is_none());
        assert!(diagram([56, 40, 11, 27, 27]).is_none());
        let root = Board::from_fen("k7/8/1QK5/8/8/8/8/8 w - - 0 1").expect("KQK");
        assert!(mate_in_one(root));
        assert!(solve(root).is_none());
    }
}
