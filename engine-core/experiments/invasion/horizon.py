"""Standalone experiment on the integrated control, independent of the match trial."""
from pathlib import Path
import sys

p=Path(sys.argv[1]).resolve()
assert p.is_relative_to(Path('engine-core/data').resolve())
s=p/'src/search.rs'
em=p/'src/search/emergency.rs'
old='fn mate_in_one(b: &Board) -> Option<Move> {'
assert em.read_text().count(old)==1
em.write_text(em.read_text().replace(old,'pub(super) '+old))
text=s.read_text()
assert 'mod invasion;' not in text
anchor='''        let mut best = -INF;
        if !check {
            // A stalemate'''
assert text.count(anchor)==1
code='''        // Only the first two plies of a short search. Test legal mates
        // before accepting a static score in a sparse major-piece attack.
        // No stand-pat or guessed threat score can replace the actual mate.
        if ply <= 2
            && !check
            && self.null_floor.is_none()
            && (b.occ[0] | b.occ[1]).count_ones() <= 12
            && (b.pieces[b.side][Q] | b.pieces[b.side][R]) != 0
            && b.pieces[1 - b.side][K] & 0xff81_8181_8181_81ff != 0
        {
            if let Some(mv) = emergency::mate_in_one(b) {
                // Enter the terminal child so stop, node accounting and
                // draw-clock precedence stay with the normal search.
                let undo = self.nnue.make_move(b, mv);
                let result = self.negamax(b, 0, ply + 1, -INF, INF);
                self.nnue.unmake_move(b, undo);
                let score = -result?;
                self.set_pv(ply, mv);
                return Some(score);
            }
        }
'''
text=text.replace(anchor,code+anchor)
test='''    #[test]
    fn quiet_mate_at_frontier_obeys_limits() -> Result<(), &'static str> {
        let mut b = Board::from_fen("6k1/5ppp/8/8/8/8/2P2PPP/R1qB2K1 w - - 99 60")?;
        let original = b;
        let mut state = fresh();
        state.limit = 1;
        assert_eq!(state.negamax(&mut b, 0, 2, -INF, INF), None);
        assert_eq!(state.nodes, 1);
        assert_eq!(b, original);
        assert!(state.frames[2].pv.is_empty());
        let mut state = fresh();
        assert_eq!(state.negamax(&mut b, 0, 2, -INF, INF), Some(MATE_SCORE - 3));
        assert_eq!(state.nodes, 2);
        assert_eq!(state.frames[2].pv.len(), 1);
        assert_eq!(state.frames[2].pv[0].uci(), "a1a8");
        assert_eq!(b, original);
        let mut late = Board::from_fen("6k1/5ppp/8/8/8/8/2P2PPP/R1qB2K1 w - - 100 60")?;
        assert_eq!(fresh().negamax(&mut late, 0, 2, -INF, INF), Some(0));
        Ok(())
    }

'''
a='    #[test]\n    fn emergency_mate_respects_limits_and_repetition()'
assert text.count(a)==1
s.write_text(text.replace(a,test+a))
