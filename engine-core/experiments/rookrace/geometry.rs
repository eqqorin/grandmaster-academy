//! Normalize the pawn to White, advancing toward rank eight on files a-d.
//! All squares are in 0..64. Turn is 0 for the pawn side, 1 for the rook.
#[inline(always)]
fn dx(a: i16, b: i16) -> i16 {
    ((a & 7) - (b & 7)).abs()
}

#[inline(always)]
fn dy(a: i16, b: i16) -> i16 {
    ((a >> 3) - (b >> 3)).abs()
}

#[inline(always)]
pub fn distance(a: i16, b: i16) -> i16 {
    dx(a, b).max(dy(a, b))
}

#[inline(always)]
fn between(x: i16, a: i16, b: i16) -> bool {
    a.min(b) < x && x < a.max(b)
}

#[inline(always)]
pub fn line(a: i16, b: i16, x: i16, y: i16) -> bool {
    let blocks = |s| between(s, a, b) && dx(s, a) == 0;
    (dy(a, b) == 0 && !between(x, a, b) && !between(y, a, b))
        || (dx(a, b) == 0 && !blocks(x) && !blocks(y))
}

#[inline]
pub fn extract(p: i16, escort: i16, guard: i16, rook: i16, turn: i16) -> [i16; 32] {
    let next = p + 8;
    let queen = (p & 7) + 56;
    let rank = p >> 3;
    let moves = 7 - rank - i16::from(rank == 1 && next != rook && next != escort && next != guard);
    let lead = distance(guard, queen) - moves - turn;
    let escort_time = distance(escort, queen);
    let lateral = (rook >> 3) - rank;
    let pin = dx(rook, p) == 0 && dx(escort, p) == 0 && between(p, escort, rook);
    let targets_pawn = line(rook, p, escort, guard);
    let cover = distance(guard, rook) == 1;
    let take_rook = turn == 0 && ((distance(escort, rook) == 1 && !cover)
        || (rook >> 3 == rank + 1 && dx(p, rook) == 1));
    let cutoff = between(rook & 7, escort & 7, p & 7)
        || between(rook >> 3, escort >> 3, rank);
    let pickup = turn == 1 && distance(escort, p) > 1
        && (targets_pawn || distance(guard, p) == 1);
    [
        turn,
        rank,
        p & 7,
        distance(guard, p),
        distance(guard, next),
        distance(guard, queen),
        lead,
        distance(escort, p),
        distance(escort, next),
        escort_time,
        distance(guard, escort),
        distance(guard, rook),
        distance(escort, rook),
        distance(rook, p),
        dx(guard, p),
        (guard >> 3) - rank,
        dx(escort, p),
        (escort >> 3) - rank,
        dx(rook, p),
        lateral,
        i16::from(take_rook),
        i16::from(pickup),
        i16::from(pin),
        i16::from(cutoff),
        i16::from(targets_pawn),
        i16::from(rook != next && line(rook, next, escort, guard)
            && !(dx(rook, p) == 0 && between(p, rook, next))),
        i16::from(dx(rook, p) == 0 && lateral < 0),
        i16::from(rook == queen),
        lead - (escort_time - moves).max(0),
        distance(guard, next) - distance(escort, next) - turn,
        distance(guard, p) - distance(escort, p) - turn,
        dx(rook, escort) + dy(rook, escort),
    ]
}
