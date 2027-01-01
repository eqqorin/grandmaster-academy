// Rotate and reflect the board so the lone king is in a ten-square triangle.
// Within each triangle square keep both turns and all 64 x 64 placements.
pub const SIZE: usize = 10 * 2 * 64 * 64;

#[inline]
pub fn index(defender: usize, king: usize, piece: usize, defending: bool) -> usize {
    let flip = if defender & 4 != 0 { 7 } else { 0 } ^ if defender & 32 != 0 { 56 } else { 0 };
    let d = defender ^ flip;
    let transpose = d / 8 > d % 8;
    let orient = |sq: usize| {
        let x = sq ^ flip;
        if transpose {
            (x % 8) * 8 + x / 8
        } else {
            x
        }
    };
    let d = orient(defender);
    let x = d % 8;
    let row = x * (x + 1) / 2 + d / 8;
    ((row * 2 + usize::from(defending)) * 64 + orient(king)) * 64 + orient(piece)
}
