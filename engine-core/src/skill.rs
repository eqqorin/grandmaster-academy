//! Heuristic practice settings. Requested ratings are not measured ratings.
use crate::Move;

pub(crate) struct Line {
    pub score: i32,
    pub pv: Vec<Move>,
}

pub(crate) fn depth_cap(elo: u16) -> u8 {
    1 + ((elo - 800) / 200) as u8
}

/// Two independent uniform draws packed in one word. Reuse the same draw
/// across iterations so the number of completed depths doesn't bias selection.
pub(crate) fn choose(lines: &mut [Line], elo: u16, random: u32) -> &Line {
    lines.sort_by_key(|line| std::cmp::Reverse(line.score));
    let best = lines[0].score;
    let weakness = f64::from(2800 - elo) / 2000.;
    let u = f64::from(random & 65535) / 65536.;
    let mistake = f64::from(random >> 16) / 65536. < 0.18 * weakness.powi(2);
    let temperature = 3. + 155. * weakness.powi(2);
    // Occasionally sample a plausible error. Never deliberately choose a
    // forced loss over a non-mating alternative.
    if mistake && best.abs() < 29000 {
        let cap = (120. + weakness * 580.) as i32;
        let options: Vec<_> = lines
            .iter()
            .skip(1)
            .filter(|l| l.score > -29000 && (60..=cap).contains(&(best - l.score)))
            .take(10)
            .collect();
        if !options.is_empty() {
            return options[(u * options.len() as f64) as usize];
        }
    }
    let count = (2 + (weakness * 8.) as usize).min(lines.len());
    let weight = |l: &Line| (f64::from(l.score - best) / temperature).exp();
    let mut draw = u * lines[..count].iter().map(weight).sum::<f64>();
    for line in &lines[..count] {
        draw -= weight(line);
        if draw < 0. {
            return line;
        }
    }
    &lines[0]
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn seed_strength_and_controlled_error() {
        let mut choices = [-30000, -200, 5, 100].map(|score| Line { score, pv: vec![] });
        assert_eq!(choose(&mut choices, 800, 0).score, 5);
        assert_eq!(choose(&mut choices, 800, u32::MAX).score, -200);
        assert_eq!(choose(&mut choices, 2800, u32::MAX).score, 100);
        assert_eq!(depth_cap(800), 1);
        assert_eq!(depth_cap(2800), 11);
    }
}
