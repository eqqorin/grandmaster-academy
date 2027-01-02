"""Standalone trial. Reduce only scouts and write the reduced depth to the TT."""
import sys
from pathlib import Path

d=Path(sys.argv[1]).resolve()
assert d.is_relative_to(Path('engine-core/data').resolve())
p=d/'src/search.rs'
s=p.read_text()
assert 'fn quiet_mate_at_frontier' not in s and 'mod invasion;' not in s
old='        let estimate = selective.then(|| self.evaluate(b));'
assert s.count(old)==1
new='''        // Keep the effective depth for subsequent pruning and TT storage.
        let ordinary = selective && self.null_floor.is_none() && alpha.abs() < 2_000;
        let depth = scout_depth(b, depth, ply, hash_move == 0, ordinary);
'''
s=s.replace(old,new+old)
anchor='const NULL_REDUCTION: u8 = 3;'
assert s.count(anchor)==1
s=s.replace(anchor,'''#[inline]
fn scout_depth(b: &Board, depth: u8, ply: usize, missing: bool, ordinary: bool) -> u8 {
    if depth >= 5 && ply > 1 && missing && ordinary && (b.occ[0] | b.occ[1]).count_ones() >= 16 {
        depth - 1
    } else {
        depth
    }
}

'''+anchor)
test='''    #[test]
    fn no_hint_reduction_requires_an_ordinary_scout() -> Result<(), &'static str> {
        let b = Board::from_fen("rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1")?;
        assert_eq!(scout_depth(&b, 5, 2, true, true), 4);
        assert_eq!(scout_depth(&b, 8, 3, true, true), 7);
        assert_eq!(scout_depth(&b, 8, 0, true, true), 8);
        assert_eq!(scout_depth(&b, 8, 1, true, true), 8);
        assert_eq!(scout_depth(&b, 4, 2, true, true), 4);
        assert_eq!(scout_depth(&b, 5, 2, false, true), 5);
        assert_eq!(scout_depth(&b, 5, 2, true, false), 5);
        let s = Board::from_fen("6k1/5ppp/8/8/8/8/2P2PPP/R1qB2K1 w - - 1 60")?;
        assert_eq!(scout_depth(&s, 7, 2, true, true), 7);
        Ok(())
    }

'''
a='    #[test]\n    fn emergency_mate_respects_limits_and_repetition()'
assert s.count(a)==1
p.write_text(s.replace(a,test+a))
