// The unmodified list remains available until a second candidate is needed.
fn deferred(moves: &[Candidate]) -> Option<Candidate> {
    if moves.len() < 12 {
        return None;
    }
    let mut best = moves[0];
    let mut unique = true;
    for &item in &moves[1..] {
        if item.priority > best.priority {
            best = item;
            unique = true;
        } else if item.priority == best.priority {
            unique = false;
        }
    }
    unique.then_some(best)
}
