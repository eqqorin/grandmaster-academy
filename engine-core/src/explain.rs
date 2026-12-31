//! Fixed-horizon, mover-relative diagnostics. No book, persona or wall clock.
use crate::{board::*, eval, search, Move};
#[cfg(target_arch = "wasm32")]
use wasm_bindgen::prelude::*;

const DEPTH: u8 = 3;

fn classify(before: i32, after: i32) -> &'static str {
    match before - after {
        0 => "Best",
        _ if before >= 250 && after <= 50 => "MissedWin",
        1..=49 => "Good",
        50..=99 => "Inaccuracy",
        100..=199 => "Mistake",
        _ => "Blunder",
    }
}

fn after(mut b: Board, m: Move) -> Board {
    let _ = b.make_move(m);
    b
}

fn hanging(mut b: Board) -> Vec<String> {
    let original = b;
    let mut targets = 0u64;
    b.legal_moves(|m| {
        if let Some(captured) = search::victim(&original, m) {
            if original.exchange(m, captured) > 0 {
                let ep = m.kind == P && original.ep == Some(m.to);
                targets |= 1 << if ep { m.to ^ 8 } else { m.to };
            }
        }
    });
    // Emit each target once, in algebraic file then rank order.
    (0..64)
        .map(|i| (i % 8) * 8 + i / 8)
        .filter(|i| targets & (1u64 << i) != 0)
        .map(square)
        .collect()
}

/// Disambiguation uses legal alternatives only, so pinned pieces don't count.
fn san(mut b: Board, m: Move) -> String {
    let capture = search::victim(&b, m).is_some();
    let mut s = String::new();
    if m.kind == K && m.to.abs_diff(m.from) == 2 {
        s.push_str(if m.to > m.from { "O-O" } else { "O-O-O" });
    } else {
        let from = square(m.from);
        if m.kind != P {
            s.push(b"PNBRQK"[m.kind] as char);
            let (mut other, mut file, mut rank) = (false, false, false);
            b.legal_moves(|alt| {
                if alt.kind == m.kind && alt.to == m.to && alt.from != m.from {
                    other = true;
                    file |= alt.from % 8 == m.from % 8;
                    rank |= alt.from / 8 == m.from / 8;
                }
            });
            if other {
                s.push_str(if !file {
                    &from[..1]
                } else if !rank {
                    &from[1..]
                } else {
                    &from
                });
            }
        } else if capture {
            s.push_str(&from[..1]);
        }
        if capture {
            s.push('x');
        }
        s.push_str(&square(m.to));
        if m.promote != 0 {
            s.push('=');
            s.push(b"PNBRQK"[m.promote] as char);
        }
    }
    let mut next = after(b, m);
    if next.in_check() {
        let mut reply = false;
        next.legal_moves(|_| reply = true);
        s.push(if reply { '+' } else { '#' });
    }
    s
}

fn line(mut b: Board, moves: &[Move]) -> String {
    let mut tokens = Vec::new();
    for (i, &mv) in moves.iter().enumerate() {
        if b.side == 0 {
            tokens.push(format!("{}.", b.full));
        } else if i == 0 {
            tokens.push(format!("{}...", b.full));
        }
        tokens.push(san(b, mv));
        b = after(b, mv);
    }
    tokens.join(" ")
}

fn uci(moves: &[Move]) -> Vec<String> {
    moves.iter().map(|m| m.uci()).collect()
}

/// Empty move selects the best line for a challenge with no previous mistake.
/// Only canonical engine-generated ASCII strings reach the JSON formatter.
pub fn diagnostics_json(fen: &str, played_move: &str) -> Result<String, &'static str> {
    if fen.len() > 160 || played_move.len() > 5 {
        return Err("Position or move too long");
    }
    let b = Board::from_fen(fen)?;
    let lines = search::diagnostic_lines(&b, DEPTH)?;
    let (before, best) = &lines[0];
    let (after_cp, played) = lines
        .iter()
        .find(|(_, pv)| played_move.is_empty() || pv[0].matches_uci(played_move))
        .ok_or("Illegal played move")?;
    let (a, z) = (after(b, played[0]), after(b, best[0]));
    let actual = eval::coaching_terms(&a, b.side);
    let optimal = eval::coaching_terms(&z, b.side);
    let diff = |i: usize| actual[i] - optimal[i];
    let hanging_best = hanging(z);
    let hanging_played = hanging(a);
    let new_hanging: Vec<_> = hanging_played
        .iter()
        .filter(|s| !hanging_best.contains(s))
        .collect();
    let second = lines.get(1).map_or("null".to_owned(), |(cp, pv)| {
        format!(
            r#"{{"scoreCp":{cp},"pv":{:?},"pvSan":{:?}}}"#,
            uci(pv),
            line(b, pv)
        )
    });
    Ok(format!(
        concat!(
            r#"{{"fen":{:?},"engineId":{:?},"depth":{},"playedMove":{:?},"bestMove":{:?},"#,
            r#""playedMoveSan":{:?},"bestMoveSan":{:?},"evalBeforeCp":{},"evalAfterCp":{},"#,
            r#""evalSwingCp":{},"classification":{:?},"hangingSquares":{:?},"#,
            r#""bestHangingSquares":{:?},"newHangingSquares":{:?},"kingSafetyDeltaCp":{},"#,
            r#""pawnStructureDeltaCp":{},"mobilityDeltaCp":{},"pv":{:?},"playedPv":{:?},"#,
            r#""pvSan":{{"played":{:?},"best":{:?}}},"second":{}}}"#
        ),
        b.to_fen(),
        search::ENGINE_ID,
        DEPTH,
        played[0].uci(),
        best[0].uci(),
        san(b, played[0]),
        san(b, best[0]),
        before,
        after_cp,
        after_cp - before,
        classify(*before, *after_cp),
        hanging_played,
        hanging_best,
        new_hanging,
        diff(0),
        diff(1),
        diff(2),
        uci(best),
        uci(played),
        line(b, played),
        line(b, best),
        second
    ))
}

#[cfg(target_arch = "wasm32")]
#[wasm_bindgen]
extern "C" {
    #[wasm_bindgen(js_namespace = JSON, js_name = parse, catch)]
    fn parse_json(json: &str) -> Result<JsValue, JsValue>;
}

#[cfg(target_arch = "wasm32")]
#[wasm_bindgen]
pub fn explain_position(fen: &str, played_move: &str) -> Result<JsValue, JsValue> {
    parse_json(&diagnostics_json(fen, played_move).map_err(JsValue::from_str)?)
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn grades() {
        assert_eq!(
            [0, 1, 50, 100, 200].map(|n| classify(0, -n)),
            ["Best", "Good", "Inaccuracy", "Mistake", "Blunder"]
        );
        assert_eq!(classify(300, 0), "MissedWin");
    }
    #[test]
    fn deterministic_fork_and_illegal_move() {
        let fen = "2q3k1/8/8/3N4/8/8/6PP/6K1 w - - 0 14";
        let review = diagnostics_json(fen, "g2g3").unwrap();
        assert_eq!(review, diagnostics_json(fen, "g2g3").unwrap());
        assert!(review.contains("14. Ne7+"));
        assert!(diagnostics_json(fen, "g2g5").is_err());
    }
}
