#[cfg(test)]
#[test]
fn compare_mailbox_and_bitboards() {
    let mut evaluator = Evaluator::default();
    let mut count = 0;
    for row in include_str!("mailbox.txt").lines() {
        let (fen, expected) = row.split_once('|').expect("test data");
        let b = Board::from_fen(fen).expect("legal position");
        let delta = evaluator.search_score(&b) - evaluator.evaluate(&b);
        assert_eq!(sign(b.side) * delta, expected.parse::<i32>().expect("score"), "{fen}");
        count += 1;
    }
    assert_eq!(count, 133);
}
