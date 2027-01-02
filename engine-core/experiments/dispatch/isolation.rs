#[cfg(test)]
mod dispatch_tests {
    use super::*;
    use std::sync::atomic::AtomicBool;

    #[test]
    fn reused_storage_preserves_no_prior_search() -> Result<(), &'static str> {
        let mut game = UciSession::default();
        let stop = AtomicBool::new(false);
        let fen = "r1bq1rk1/p3bppp/4p1n1/2ppP3/2P5/4BN2/PP2BPPP/R2Q1RK1 w - - 0 14";
        let other = "r3r1k1/1b1n1pb1/p3pBpp/q2pN3/Np1P1P2/3BP3/PP2Q1PP/R4RK1 b - - 0 17";
        let first = game.search(fen, &[], 64, 30000, 12000, &stop)?;
        assert_eq!(first.nodes, 12000);
        let _ = game.search(other, &[], 64, 30000, 12000, &stop)?;
        let again = game.search(fen, &[], 64, 30000, 12000, &stop)?;
        assert_eq!(first.pv, again.pv);
        assert_eq!(first.depth, again.depth);
        assert_eq!(first.score_cp, again.score_cp);
        assert_eq!(first.nodes, again.nodes);
        let expired = game.search(other, &[], 64, 0, 12000, &stop)?;
        assert_eq!((expired.nodes, expired.depth), (0, 0));
        assert_eq!(expired.best_move.as_deref(), Some("d7f6"));
        Ok(())
    }
}
