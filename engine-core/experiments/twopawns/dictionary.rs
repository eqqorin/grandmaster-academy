//! Link the actual website lookup with just the fields it reads. No search.
//! This compares both orientations of all legal packed rows to the original
//! independently WDL-checked values, including the last permitted clock.
mod board {
    pub const P: usize = 0;
    pub const K: usize = 5;
}
struct Board {
    side: usize,
    half: u32,
    occ: [u64; 2],
    pieces: [[u64; 6]; 2],
}
mod kpk;
fn main() -> Result<(), Box<dyn std::error::Error>> {
    let bytes = std::fs::read(std::env::args().nth(1).ok_or("raw table missing")?)?;
    let mut expected = bytes.into_iter();
    let mut count = 0_u64;
    let mut boundaries = 0_u64;
    for q in 9_usize..56 {
        for p in 8..q {
            for side in 0..2 {
                for us in 0_usize..64 {
                    for them in 0_usize..64 {
                        let d = expected.next().ok_or("incomplete generator output")?;
                        let hits = |pawn: usize| {
                            pawn / 8 + 1 == them / 8 && (pawn % 8).abs_diff(them % 8) == 1
                        };
                        if [us, them].iter().any(|s| *s == p || *s == q)
                            || (us / 8).abs_diff(them / 8).max((us % 8).abs_diff(them % 8)) <= 1
                            || (side == 0 && (hits(p) || hits(q)))
                        {
                            continue;
                        }
                        for color in 0..2 {
                            let flip = 56 * color;
                            let mut b = Board {
                                side: side ^ color,
                                half: 0,
                                occ: [0; 2],
                                pieces: [[0; 6]; 2],
                            };
                            b.pieces[color][0] = (1 << (p ^ flip)) | (1 << (q ^ flip));
                            b.pieces[color][5] = 1 << (us ^ flip);
                            b.pieces[1 - color][5] = 1 << (them ^ flip);
                            b.occ[color] = b.pieces[color][0] | b.pieces[color][5];
                            b.occ[1 - color] = b.pieces[1 - color][5];
                            let distance = if d == 0 {
                                0
                            } else {
                                410 + 5 * (p / 8 + q / 8) as i32 - i32::from(d)
                            };
                            let goal = if side == 0 { distance } else { -distance };
                            assert_eq!(kpk::evaluate(&b), Some(goal));
                            count += 1;
                            if d > 0 {
                                b.half = 100 - u32::from(d);
                                assert_eq!(kpk::evaluate(&b), Some(goal));
                                b.half += 1;
                                assert_eq!(kpk::evaluate(&b), Some(0));
                                boundaries += 1;
                            }
                        }
                    }
                }
            }
        }
    }
    assert!(expected.next().is_none());
    assert_eq!(count, 14876172);
    println!("{{\"lookups\":{count},\"clock_pairs\":{boundaries},\"differences\":0}}");
    Ok(())
}
