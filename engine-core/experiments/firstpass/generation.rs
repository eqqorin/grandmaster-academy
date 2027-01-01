#[cfg(all(test, not(target_arch = "wasm32"), not(feature = "uci-hints")))]
mod generation_tests {
    use super::*;

    #[test]
    fn firstpass_reset_skips_bulk_clear() {
        let mut t = Table::new();
        let entry = TTEntry {
            zobrist_key: 3, depth: 19, score: -783, halfmove: 99,
            best_move: 333, flag: Flag::Beta,
        };
        t.store(entry);
        assert!(t.probe(3).is_some());
        t.reset();
        let Table::Local(slots, ..) = &t;
        assert_ne!(slots[3].probe(3), 0, "cleared all physical slots");
        assert!(t.probe(3).is_none());
        let shallow = TTEntry { score: 424, depth: 1, ..entry };
        t.store(shallow);
        assert_eq!(t.probe(3).map(|e| e.score), Some(424));
        t.store(entry);
        t.store(shallow);
        assert_eq!(t.probe(3).map(|e| (e.score, e.halfmove)), Some((-783, 99)));
    }

    #[test]
    fn firstpass_prevents_resurrection_after_wrap() {
        let mut t = Table::new();
        let base = TTEntry { depth: 9, zobrist_key: 0, ..TTEntry::default() };
        t.store(base);
        for generation in 1..=513 {
            t.reset();
            assert!(t.probe(0).is_none());
            let entry = TTEntry { zobrist_key: 42, score: generation, ..base };
            t.store(entry);
            assert_eq!(t.probe(42).map(|v| v.score), Some(generation));
            let clash = TTEntry { zobrist_key: 42 + COUNT as u64, depth: 1, ..base };
            t.store(clash);
            assert!(t.probe(42).is_none());
            assert!(t.probe(clash.zobrist_key).is_some());
        }
    }
}
