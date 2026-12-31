//! A bounded three-ply proof search, independent of heuristic scores.
use super::*;
use crate::movegen::QuietChecks;

pub(super) fn eligible(b: &Board) -> bool {
    const EDGE: u64 = 0xff818181818181ff;
    (b.occ[0] | b.occ[1]).count_ones() <= 8
        && (b.pieces[b.side][Q] | b.pieces[b.side][R]) != 0
        && b.pieces[1 - b.side][K] & EDGE != 0
}

// Even seven promoted queens and a king have at most 7*27+8 destinations.
// The first two plies use the complete list, including underpromotions.
fn moves(b: &Board) -> impl Iterator<Item = Move> {
    let mut list = [None; 200];
    let mut n = 0;
    b.pseudo_moves(|m| {
        list[n] = Some(m);
        n += 1;
    });
    list.into_iter().take(n).flatten()
}

fn charge(s: &mut Search<'_>, stop: u64) -> Option<()> {
    if s.nodes >= stop {
        return None;
    }
    s.enter_node()
}

fn draw(s: &Search<'_>, b: &Board) -> bool {
    b.half >= 100 || s.path.contains(&b.repetition_key())
}

pub(super) fn prove(s: &mut Search<'_>, root: &Board) -> Option<[Move; 3]> {
    if !eligible(root) {
        return None;
    }
    let stop = s.nodes.saturating_add(1536);
    'first: for key in moves(root) {
        let mut a = *root;
        let _ = a.make_move(key);
        if a.checked(root.side) {
            continue;
        }
        charge(s, stop)?;
        if draw(s, &a) {
            continue;
        }
        let mut sample = None;
        for reply in moves(&a) {
            let mut b = a;
            let _ = b.make_move(reply);
            if b.checked(a.side) {
                continue;
            }
            charge(s, stop)?;
            if draw(s, &b) {
                continue 'first;
            }
            let checks = QuietChecks::new(&b);
            let mut found = false;
            for finish in moves(&b) {
                // Never filter promotions, captures or en passant by a quiet-move mask.
                if finish.promote == 0 && !checks.possible(finish) && victim(&b, finish).is_none() {
                    continue;
                }
                let mut c = b;
                let _ = c.make_move(finish);
                if c.checked(b.side) {
                    continue;
                }
                charge(s, stop)?;
                if c.in_check() && first_legal(&mut c).is_none() {
                    sample.get_or_insert([key, reply, finish]);
                    found = true;
                    break;
                }
            }
            if !found {
                continue 'first;
            }
        }
        // No legal defense means stalemate or mate in one. The ordinary
        // completed depth-one search already takes precedence for the latter.
        if sample.is_some() {
            return sample;
        }
    }
    None
}

#[cfg(test)]
mod tests {
    use super::*;
    fn state() -> Search<'static> {
        Search::new(Vec::new(), f64::INFINITY, 10_000, None, Table::new())
    }

    #[test]
    fn all_promotions_and_quiet_king_move() {
        for (fen, key) in [
            ("k7/8/K7/3P4/8/8/2pQ4/8 w - - 0 1", "d2b4"),
            ("2k5/8/K4p2/5P2/8/3Q4/8/8 w - - 0 1", "a6b6"),
            ("8/4qP2/8/8/4p3/7k/8/7K b - - 0 1", "e7g5"),
        ] {
            let mut b = Board::from_fen(fen).expect("position");
            let mut s = state();
            let line = prove(&mut s, &b).expect("proven mate");
            assert_eq!(line[0].uci(), key);
            assert!((3..=1536).contains(&s.nodes));
            for m in line {
                let _ = b.make_move(m);
            }
            assert!(b.in_check() && b.perft(1) == 0);
        }
    }

    #[test]
    fn budget_history_and_draws() {
        let mut b = Board::from_fen("k7/8/K7/3P4/8/8/2pQ4/8 w - - 0 1").expect("position");
        let mut s = state();
        s.limit = 2;
        assert!(prove(&mut s, &b).is_none());
        assert_eq!(s.nodes, 2);
        let mut s = state();
        let key = prove(&mut s, &b).expect("key")[0];
        let mut child = b;
        let _ = child.make_move(key);
        s.path.push(child.repetition_key());
        assert!(prove(&mut s, &b).is_none());
        b.half = 99;
        assert!(prove(&mut state(), &b).is_none());
        let start = Board::from_fen("rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1")
            .expect("start");
        assert!(!eligible(&start));
    }
}
