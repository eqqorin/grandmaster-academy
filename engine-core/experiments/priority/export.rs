/// Offline parity check only. Never called by the search.
#[doc(hidden)]
pub fn export_prior(b: &mut Board) -> Vec<(usize, i32)> {
    let saved = *b;
    let coverage = escapes::Escapes::collect(&saved);
    let mut scores = Vec::new();
    b.legal_moves(|mv| {
        if mv.promote == 0 && search::victim(&saved, mv).is_none() {
            scores.push((64 * mv.from + mv.to, coverage.prior(&saved, mv)));
        }
    });
    scores.sort_unstable();
    scores
}
