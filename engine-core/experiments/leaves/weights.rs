// Only active in the isolated search experiment.
pub const PAIR_PARAMS: EvalParams = {
    let mut copy = seed();
    copy.weights[PASSED] = Weight::new(9, 11);
    copy.weights[PASSED + 1] = Weight::new(3, 9);
    copy.weights[PASSED + 2] = Weight::new(11, 19);
    copy.weights[PASSED + 3] = Weight::new(21, 31);
    copy.weights[PASSED + 4] = Weight::new(31, 47);
    copy.weights[PASSED + 5] = Weight::new(42, 64);
    copy.weights[PASSED + 6] = Weight::new(16, 20);
    copy.weights[PASSED + 7] = Weight::new(14, 19);
    copy.weights[PASSED + 8] = Weight::new(-11, -16);
    copy.weights[PASSED + 9] = Weight::new(-14, -15);
    copy.weights[PASSED + 10] = Weight::new(-5, -11);
    copy.weights[PASSED + 11] = Weight::new(-10, -11);
    copy.weights[PASSED + 12] = Weight::new(-13, 0);
    copy.weights[PASSED + 13] = Weight::new(-6, 0);
    copy.weights[PASSED + 14] = Weight::new(6, 6);
    copy.weights[PASSED + 15] = Weight::new(6, 6);
    copy.weights[PASSED + 16] = Weight::new(3, 5);
    copy.weights[PASSED + 17] = Weight::new(0, 4);
    copy.weights[PASSED + 18] = Weight::new(36, 52);
    copy.weights[PASSED + 19] = Weight::new(29, 19);
    copy.weights[PASSED + 20] = Weight::new(27, 11);
    copy.weights[PASSED + 21] = Weight::new(17, 8);
    copy.weights[PASSED + 22] = Weight::new(7, 26);
    copy.weights[PASSED + 23] = Weight::new(4, 0);
    copy.weights[PASSED + 24] = Weight::new(5, 0);
    copy.weights[PASSED + 25] = Weight::new(2, 0);
    copy.weights[PASSED + 26] = Weight::new(4, 1);
    copy.weights[PASSED + 27] = Weight::new(5, 0);
    copy
};
