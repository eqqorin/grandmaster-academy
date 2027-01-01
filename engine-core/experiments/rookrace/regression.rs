    #[test]
    fn discount_a_drawn_rook_conversion() -> Result<(), &'static str> {
        // End of the parent's 120k PV after Ra8+ in the previous study, index 1362.
        let b = Board::from_fen("8/8/KP6/8/8/8/4r1k1/8 b - - 2 5")?;
        let mut state = fresh();
        state.init_evaluation(&b);
        assert_eq!(state.evaluator.search_score(&b), 382);
        let cp = state.evaluate(&b);
        assert!(cp.abs() < 200, "rook side estimate {cp}");
        Ok(())
    }
