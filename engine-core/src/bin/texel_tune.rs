//! Native batch AdaGrad. Only the final integer constants enter a WASM build.
#[cfg(not(target_arch = "wasm32"))]
mod native {
    use gma_engine::{
        eval::{coefficients, COUNT, MAX_PHASE, PARAMS},
        Board,
    };
    use std::{
        collections::HashSet,
        env,
        fs::File,
        io::{self, BufRead, BufReader, Write},
        process::{Command, Stdio},
        thread,
    };
    type Error = Box<dyn std::error::Error>;
    type Weights = [[f64; 2]; COUNT];
    const K: f64 = std::f64::consts::LN_10 / 400.0;
    const L2: f64 = 1e-7;

    struct Options {
        file: String,
        epochs: usize,
        threads: usize,
        rate: f64,
        outcome: f64,
    }
    impl Options {
        fn parse() -> Result<Self, Error> {
            let mut args = env::args().skip(1);
            let mut cfg=Self {
                file:args.next().ok_or("usage: texel_tune FILE.epd|--supabase [--epochs 40] [--threads N] [--rate 1] [--outcome 0.25]")?,
                epochs:40,threads:thread::available_parallelism().map_or(1,usize::from).min(32),
                rate:1.0,outcome:0.25,
            };
            while let Some(option) = args.next() {
                let v = args.next().ok_or("missing option value")?;
                match option.as_str() {
                    "--epochs" => cfg.epochs = v.parse()?,
                    "--threads" => cfg.threads = v.parse()?,
                    "--rate" => cfg.rate = v.parse()?,
                    "--outcome" => cfg.outcome = v.parse()?,
                    _ => return Err(format!("unknown option {option}").into()),
                }
            }
            if !(1..=256).contains(&cfg.threads)
                || !(1..=10000).contains(&cfg.epochs)
                || !(0.0..=1.0).contains(&cfg.outcome)
                || !(0.0 < cfg.rate && cfg.rate <= 10.0)
            {
                return Err("invalid threads, epochs, outcome fraction or learning rate".into());
            }
            Ok(cfg)
        }
    }

    fn sigmoid(cp: f64) -> f64 {
        1.0 / (1.0 + (-K * cp).exp())
    }

    struct Sample {
        terms: Box<[(u16, i16)]>,
        phase: i32,
        target: f64,
        key: u64,
    }

    // Exported cp and outcomes are both from White's perspective.
    fn parse(line: &str, mix: f64) -> Result<Sample, &'static str> {
        let mut columns = line.split('|').map(str::trim);
        let fen = columns.next().ok_or("missing FEN")?;
        let cp = columns
            .next()
            .ok_or("missing score")?
            .parse::<i32>()
            .map_err(|_| "invalid score")?;
        let teacher = sigmoid(cp as f64);
        let outcome = match columns.next() {
            Some("1-0" | "1" | "1.0") => 1.0,
            Some("0-1" | "0" | "0.0") => 0.0,
            Some("1/2-1/2" | "0.5") => 0.5,
            Some("*") => teacher,
            _ => return Err("invalid game result"),
        };
        if columns.next().is_some() || !(-800..=800).contains(&cp) {
            return Err("invalid training row");
        }
        let b = Board::from_fen(fen)?;
        if b.in_check() {
            return Err("position in check");
        }
        let (counts, phase) = coefficients(&b);
        let terms = counts
            .iter()
            .enumerate()
            .filter(|(_, n)| **n != 0)
            .map(|(i, &n)| (i as u16, n))
            .collect();
        Ok(Sample {
            terms,
            phase,
            target: teacher + mix * (outcome - teacher),
            key: b.zobrist_key(),
        })
    }

    fn load(cfg: &Options) -> Result<(Vec<Sample>, Vec<Sample>), Error> {
        if cfg.file != "--supabase" {
            return read_samples(BufReader::new(File::open(&cfg.file)?), cfg.outcome);
        }
        // Reuse the same read-only SQL, legality checks, POV conversion and
        // reservoirs as the file exporter. No DB credentials enter arguments.
        let script = concat!(
            env!("CARGO_MANIFEST_DIR"),
            "/../tools/export-training-data.mjs"
        );
        let mut child = Command::new("node")
            .arg(script)
            .args(["--source", "academy", "--out", "-"])
            .stdin(Stdio::null())
            .stdout(Stdio::piped())
            .spawn()?;
        let stdout = child.stdout.take().ok_or("no exporter stream")?;
        let rows = read_samples(BufReader::new(stdout), cfg.outcome);
        let status = child.wait()?;
        if !status.success() {
            return Err(
                "Supabase export failed. Check psql, permissions and sample counts.".into(),
            );
        }
        rows
    }

    fn read_samples(input: impl BufRead, mix: f64) -> Result<(Vec<Sample>, Vec<Sample>), Error> {
        let mut unique = HashSet::new();
        let mut rows = Vec::new();
        for (i, line) in input.lines().enumerate() {
            let line = line?;
            if line.trim().is_empty() {
                continue;
            }
            let sample = parse(&line, mix).map_err(|msg| format!("line {}: {msg}", i + 1))?;
            if !unique.insert(sample.key) {
                continue;
            }
            if rows.len() >= 500000 {
                return Err("maximum 500000 unique samples".into());
            }
            rows.push(sample);
        }
        if rows.len() < 6 {
            return Err("need at least six distinct positions".into());
        }
        // Zobrist keys are deterministic, independent of input order and clocks.
        rows.sort_unstable_by_key(|r| r.key);
        let holdout = rows.split_off(rows.len() - (rows.len() / 10).max(1));
        Ok((rows, holdout))
    }

    fn initial() -> Weights {
        std::array::from_fn(|i| [PARAMS.weights[i].mg as f64, PARAMS.weights[i].eg as f64])
    }

    #[derive(Clone)]
    struct Batch {
        loss: f64,
        gradient: Weights,
    }
    impl Batch {
        fn new() -> Self {
            Self {
                loss: 0.0,
                gradient: [[0.0; 2]; COUNT],
            }
        }
        fn compute(rows: &[Sample], weights: &Weights, train: bool) -> Self {
            let mut out = Self::new();
            for row in rows {
                let mut mg = 0.0;
                let mut eg = 0.0;
                for &(i, n) in &row.terms {
                    let w = weights[i as usize];
                    mg += n as f64 * w[0];
                    eg += n as f64 * w[1];
                }
                let a = f64::from(row.phase);
                let b = f64::from(MAX_PHASE - row.phase);
                let raw = (mg * a + eg * b) / f64::from(MAX_PHASE);
                // Validation uses exactly the integer interpolation shipped to search.
                let prediction = sigmoid(if train {
                    raw
                } else {
                    raw.trunc().clamp(-28000.0, 28000.0)
                });
                let error = prediction - row.target;
                out.loss += error * error;
                if train {
                    let d =
                        2.0 * error * K * prediction * (1.0 - prediction) / f64::from(MAX_PHASE);
                    for &(i, n) in &row.terms {
                        let grad = &mut out.gradient[i as usize];
                        grad[0] += d * a * n as f64;
                        grad[1] += d * b * n as f64;
                    }
                }
            }
            out
        }
    }

    // Workers read immutable sparse samples and own their gradient buffers.
    // Merge in chunk order so scheduling cannot change the result.
    fn batch(rows: &[Sample], weights: &Weights, threads: usize, train: bool) -> Batch {
        let mut result = Batch::new();
        thread::scope(|scope| {
            let workers: Vec<_> = rows
                .chunks(rows.len().div_ceil(threads))
                .map(|chunk| scope.spawn(move || Batch::compute(chunk, weights, train)))
                .collect();
            for job in workers {
                let part = job.join().expect("training worker");
                result.loss += part.loss;
                if train {
                    for (sum, g) in result.gradient.iter_mut().zip(part.gradient) {
                        sum[0] += g[0];
                        sum[1] += g[1];
                    }
                }
            }
        });
        result.loss /= rows.len() as f64;
        result
    }

    fn optimize(train: &[Sample], valid: &[Sample], cfg: &Options) -> Weights {
        let seed = initial();
        let mut weights = seed;
        let mut history = [[0.0; 2]; COUNT];
        let mut best = seed;
        let mut best_epoch = 0;
        let mut loss = batch(valid, &seed, cfg.threads, false).loss;
        eprintln!(
            "train={} holdout={} threads={} baseline_mse={loss:.9}",
            train.len(),
            valid.len(),
            cfg.threads
        );
        for epoch in 1..=cfg.epochs {
            let step = batch(train, &weights, cfg.threads, true);
            let mut rounded = weights;
            for i in 0..COUNT {
                for j in 0..2 {
                    let delta = weights[i][j] - seed[i][j];
                    let g = step.gradient[i][j] / train.len() as f64 + L2 * delta;
                    history[i][j] += g * g;
                    let adjustment = cfg.rate * g / (history[i][j].sqrt() + 1e-10);
                    weights[i][j] = seed[i][j] + (delta - adjustment).clamp(-64.0, 64.0);
                    rounded[i][j] = weights[i][j].round();
                }
            }
            let val = batch(valid, &rounded, cfg.threads, false).loss;
            if val < loss {
                best = rounded;
                best_epoch = epoch;
                loss = val;
            }
            eprintln!(
                "epoch={epoch} train_before={:.9} validation_mse={val:.9}",
                step.loss
            );
        }
        let active = history.iter().flatten().filter(|&&x| x > 0.0).count();
        eprintln!(
            "best_epoch={best_epoch} best_mse={loss:.9} active_coefficients={active}/{}",
            2 * COUNT
        );
        best
    }

    fn emit(w: &Weights, mut out: impl Write) -> io::Result<()> {
        writeln!(
            out,
            "// Generated by texel_tune. White-relative MG and EG centipawns."
        )?;
        writeln!(
            out,
            "pub const PARAMS: EvalParams = EvalParams {{\n    weights: ["
        )?;
        for (i, pair) in w.iter().enumerate() {
            writeln!(
                out,
                "        Weight::new({}, {}), // {i}",
                pair[0] as i32, pair[1] as i32
            )?;
        }
        writeln!(out, "    ],\n}};")
    }
    pub fn run() -> Result<(), Error> {
        let cfg = Options::parse()?;
        let (train, valid) = load(&cfg)?;
        let chosen = optimize(&train, &valid, &cfg);
        emit(&chosen, io::stdout().lock())?;
        Ok(())
    }

    #[cfg(test)]
    mod tests {
        use super::*;
        const ROW: &str = "4k3/8/3n4/3P4/2P5/8/5PPP/6K1 b - - 0 15 | 260 | *";
        #[test]
        fn labels_are_white_relative_and_unknown_uses_teacher() {
            let sample = parse(ROW, 1.0).unwrap();
            assert_eq!(sample.target, sigmoid(260.0));
            assert_eq!(parse(&ROW.replace('*', "0-1"), 1.0).unwrap().target, 0.0);
            assert_eq!(
                parse(&ROW.replace('*', "1/2-1/2"), 1.0).unwrap().target,
                0.5
            );
            assert!(parse(&ROW.replace("260", "801"), 0.0).is_err());
            for (token, target) in [("0", 0.0), ("0.5", 0.5), ("1", 1.0)] {
                assert_eq!(parse(&ROW.replace('*', token), 1.0).unwrap().target, target);
            }
        }
        #[test]
        fn rejects_empty_or_duplicate_only_streams() {
            assert!(read_samples(io::empty(), 0.25).is_err());
            let duplicate = format!("{ROW}\n").repeat(7);
            assert!(read_samples(duplicate.as_bytes(), 0.25).is_err());
        }
        #[test]
        fn analytic_gradients_match_central_differences() {
            let rows = [parse(ROW, 0.5).unwrap()];
            let mut weights = initial();
            let gradient = Batch::compute(&rows, &weights, true).gradient;
            for &(i, _) in &rows[0].terms {
                let i = i as usize;
                for j in 0..2 {
                    let h = 1e-3;
                    let old = weights[i][j];
                    weights[i][j] = old + h;
                    let plus = Batch::compute(&rows, &weights, true).loss;
                    weights[i][j] = old - h;
                    let minus = Batch::compute(&rows, &weights, true).loss;
                    weights[i][j] = old;
                    assert!((gradient[i][j] - (plus - minus) / (2.0 * h)).abs() < 1e-9);
                }
            }
        }
        #[test]
        fn parallel_reduction_matches_serial() {
            let rows: Vec<_> = (0..19).map(|_| parse(ROW, 0.0).unwrap()).collect();
            let a = batch(&rows, &initial(), 1, true);
            let b = batch(&rows, &initial(), 4, true);
            assert!((a.loss - b.loss).abs() < 1e-12);
            for (x, y) in a.gradient.iter().flatten().zip(b.gradient.iter().flatten()) {
                assert!((x - y).abs() < 1e-12);
            }
        }
    }
}

fn main() {
    #[cfg(not(target_arch = "wasm32"))]
    if let Err(err) = native::run() {
        eprintln!("texel_tune: {err}");
        std::process::exit(1);
    }
}
