//! Native UCI driver. Keep stdin responsive while the search thread runs.
#[cfg(not(target_arch = "wasm32"))]
mod native {
    use gma_engine::{
        search::{UciSession, ENGINE_ID},
        Board,
    };
    use std::{
        io::{self, BufRead, Write},
        sync::{
            atomic::{AtomicBool, Ordering},
            Arc,
        },
        thread::{self, JoinHandle},
        time::Instant,
    };

    const START: &str = "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1";

    #[derive(Clone)]
    struct Position {
        fen: String,
        history: Vec<String>,
    }

    fn position(args: &[&str]) -> Result<Position, &'static str> {
        let split = args
            .iter()
            .position(|&s| s == "moves")
            .unwrap_or(args.len());
        let fen = match &args[..split] {
            ["startpos"] => START.to_owned(),
            ["fen", fields @ ..] if matches!(fields.len(), 4 | 6) => fields.join(" "),
            _ => return Err("expected startpos or fen"),
        };
        let mut board = Board::from_fen(&fen)?;
        let mut history = Vec::new();
        for &token in args.get(split + 1..).unwrap_or_default() {
            let mut found = None;
            board.legal_moves(|m| {
                if m.uci() == token {
                    found = Some(m);
                }
            });
            let mv = found.ok_or("illegal move in position")?;
            history.push(board.to_fen());
            let _ = board.make_move(mv);
        }
        // Positions before the last 100 reversible plies cannot be needed.
        let fen = board.to_fen();
        let half = fen
            .split_whitespace()
            .nth(4)
            .unwrap()
            .parse::<usize>()
            .unwrap_or(100);
        history.drain(..history.len().saturating_sub(half.min(100)));
        Ok(Position { fen, history })
    }

    struct Limits {
        depth: u8,
        milliseconds: u32,
        nodes: u64,
        infinite: bool,
    }

    fn limits(args: &[&str], white: bool) -> Limits {
        let number = |key: &str| {
            args.windows(2)
                .find(|w| w[0] == key)
                .and_then(|w| w[1].parse::<u64>().ok())
        };
        let depth = number("depth").unwrap_or(64).clamp(1, 64) as u8;
        let nodes = number("nodes").unwrap_or(u64::MAX).max(1);
        let infinite = args.contains(&"infinite");
        let ms = if infinite {
            u64::MAX
        } else if let Some(ms) = number("movetime") {
            ms
        } else if let Some(left) = number(if white { "wtime" } else { "btime" }) {
            let increment = number(if white { "winc" } else { "binc" }).unwrap_or(0);
            let moves = number("movestogo").unwrap_or(30).max(1);
            let available = left.saturating_sub(20.min(left / 5));
            (available / moves)
                .saturating_add(increment / 2)
                .min(available / 2)
        } else if number("depth").is_some() || number("nodes").is_some() {
            u64::MAX
        } else {
            1000
        };
        Limits {
            depth,
            nodes,
            milliseconds: ms.clamp(1, u32::MAX as u64) as u32,
            infinite,
        }
    }

    struct Job {
        cancel: Arc<AtomicBool>,
        worker: JoinHandle<UciSession>,
        infinite: bool,
    }

    impl Job {
        fn start(pos: Position, bounds: Limits, mut game: UciSession) -> Self {
            let cancel = Arc::new(AtomicBool::new(false));
            let stop = Arc::clone(&cancel);
            let infinite = bounds.infinite;
            let start = Instant::now();
            let worker = thread::spawn(move || {
                let history: Vec<_> = pos.history.iter().map(String::as_str).collect();
                let ms = bounds
                    .milliseconds
                    .saturating_sub(start.elapsed().as_millis() as u32);
                let result = game.search(&pos.fen, &history, bounds.depth, ms, bounds.nodes, &stop);
                let elapsed = start.elapsed().as_millis();
                // An infinite search must wait for stop even after a forced mate.
                while infinite && !stop.load(Ordering::Acquire) {
                    thread::park();
                }
                match result {
                    Ok(r) => {
                        let score = match r.mate_in {
                            Some(m) => format!("mate {m}"),
                            None => format!("cp {}", r.score_cp.unwrap_or_default()),
                        };
                        let line = if r.pv.is_empty() {
                            String::new()
                        } else {
                            format!(" pv {}", r.pv.join(" "))
                        };
                        println!(
                            "info depth {} score {} nodes {} nps {} time {}{}",
                            r.depth, score, r.nodes, r.nps, elapsed, line
                        );
                        println!("bestmove {}", r.best_move.as_deref().unwrap_or("0000"));
                    }
                    Err(err) => println!("info string {err}\nbestmove 0000"),
                }
                let _ = io::stdout().flush();
                game
            });
            Self {
                cancel,
                worker,
                infinite,
            }
        }

        fn finish(self, interrupt: bool) -> UciSession {
            if interrupt || self.infinite {
                self.cancel.store(true, Ordering::Release);
                self.worker.thread().unpark();
            }
            self.worker.join().unwrap_or_default()
        }
    }

    pub fn run() -> io::Result<()> {
        let mut current = position(&["startpos"]).unwrap();
        let mut job: Option<Job> = None;
        let mut game = UciSession::default();
        for line in io::stdin().lock().lines() {
            let line = line?;
            let words: Vec<_> = line.split_ascii_whitespace().collect();
            let Some((&command, args)) = words.split_first() else {
                continue;
            };
            if matches!(command, "ucinewgame" | "go" | "stop" | "quit" | "position") {
                if let Some(active) = job.take() {
                    game = active.finish(true);
                }
            }
            match command {
                "uci" => println!("id name {ENGINE_ID}\nid author GM Academy\nuciok"),
                "isready" => println!("readyok"),
                "ucinewgame" => {
                    current = position(&["startpos"]).unwrap();
                    game = UciSession::default();
                }
                "position" => match position(args) {
                    Ok(new) => current = new,
                    Err(msg) => println!("info string {msg}"),
                },
                "go" => {
                    let white = current.fen.split_ascii_whitespace().nth(1) == Some("w");
                    job = Some(Job::start(
                        current.clone(),
                        limits(args, white),
                        std::mem::take(&mut game),
                    ));
                }
                "quit" => return Ok(()),
                _ => {}
            }
            io::stdout().flush()?;
        }
        // A finite search also works with piped input ending at 'go'.
        if let Some(active) = job {
            active.finish(false);
        }
        Ok(())
    }

    #[cfg(test)]
    mod tests {
        use super::*;
        #[test]
        fn time_controls() {
            let args = [
                "wtime", "3020", "btime", "1520", "winc", "100", "binc", "50",
            ];
            assert_eq!(limits(&args, true).milliseconds, 150);
            assert_eq!(limits(&args, false).milliseconds, 75);
            assert_eq!(limits(&["movetime", "650"], false).milliseconds, 650);
            assert_eq!(limits(&["wtime", "5", "winc", "999"], true).milliseconds, 2);
        }
        #[test]
        fn position_and_history() {
            let pos = position(&["startpos", "moves", "e2e4", "e7e5", "g1f3", "b8c6"]).unwrap();
            assert_eq!(pos.history.len(), 2);
            assert!(pos.fen.ends_with(" w KQkq - 2 3"));
            assert!(position(&["startpos", "moves", "e2e5"]).is_err());
            let fen = "fen 4k3/P7/8/8/8/8/8/4K3 w - - 0 1 moves a7a8n";
            assert!(position(&fen.split_whitespace().collect::<Vec<_>>())
                .unwrap()
                .fen
                .starts_with("N3k3/"));
        }
    }
}

fn main() {
    #[cfg(not(target_arch = "wasm32"))]
    if std::env::args().nth(1).as_deref() == Some("--verify-net") {
        let path = std::env::args_os().nth(2).expect("expected network path");
        let bytes = std::fs::read(path).expect("cannot read network");
        if !gma_engine::nnue::verifies_weights(&bytes) {
            eprintln!("UCI did not load the requested network");
            std::process::exit(1);
        }
        println!(
            "{}: verified {} embedded bytes",
            gma_engine::search::ENGINE_ID,
            bytes.len()
        );
        return;
    }
    #[cfg(not(target_arch = "wasm32"))]
    if let Err(err) = native::run() {
        eprintln!("{err}");
    }
}
