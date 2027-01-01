// Included inside the native UCI driver of a scratch copy.
use std::sync::mpsc::{sync_channel, Receiver, SyncSender};

struct Request {
    pos: Position,
    bounds: Limits,
    game: UciSession,
    start: Instant,
    stop: Arc<AtomicBool>,
}

struct Worker {
    submit: SyncSender<Request>,
    complete: Receiver<UciSession>,
    handle: JoinHandle<()>,
}

struct Job {
    cancel: Arc<AtomicBool>,
    infinite: bool,
}

impl Worker {
    fn new() -> io::Result<Self> {
        let (submit, requests) = sync_channel::<Request>(1);
        let (done, complete) = sync_channel(1);
        let handle = thread::Builder::new()
            .name("crownforge-search".into())
            .spawn(move || {
                while let Ok(request) = requests.recv() {
                    let game = perform(request);
                    if done.send(game).is_err() {
                        break;
                    }
                }
            })?;
        Ok(Self { submit, complete, handle })
    }

    fn start(&self, pos: Position, bounds: Limits, game: UciSession) -> io::Result<Job> {
        let cancel = Arc::new(AtomicBool::new(false));
        let stop = Arc::clone(&cancel);
        let infinite = bounds.infinite;
        let start = Instant::now();
        self.submit
            .send(Request { pos, bounds, game, start, stop })
            .map_err(|_| io::Error::other("search worker unavailable"))?;
        Ok(Job { cancel, infinite })
    }

    fn finish(&self, job: Job, interrupt: bool) -> io::Result<UciSession> {
        if interrupt || job.infinite {
            job.cancel.store(true, Ordering::Release);
            self.handle.thread().unpark();
        }
        self.complete.recv().map_err(|_| io::Error::other("search worker ended"))
    }

    fn shutdown(self) -> io::Result<()> {
        drop(self.submit);
        self.handle.join().map_err(|_| io::Error::other("worker join failed"))
    }
}
