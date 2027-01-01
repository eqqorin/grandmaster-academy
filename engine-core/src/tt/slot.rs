//! Same two-word slot in private Rust tables and the shared WASM module.
use core::sync::atomic::{AtomicU64, Ordering};

pub const COUNT: usize = 1 << 17;
pub struct Slot {
    signature: AtomicU64,
    data: AtomicU64,
}

impl Slot {
    pub const fn empty() -> Self {
        Self {
            signature: AtomicU64::new(0),
            data: AtomicU64::new(0),
        }
    }

    #[inline]
    pub fn probe(&self, key: u64) -> u64 {
        let signature = self.signature.load(Ordering::Acquire);
        let data = self.data.load(Ordering::Acquire);
        // A racing replacement normally becomes a miss. As with all XOR
        // tables, the key check is probabilistic, not a 128-bit transaction.
        if signature ^ data == key && self.signature.load(Ordering::Acquire) == signature {
            data
        } else {
            0
        }
    }

    #[inline]
    pub fn store(&self, key: u64, data: u64) {
        let old = self.probe(key);
        // A previous search must never shield a deeper, stale entry.
        // The shared sidecar is explicitly reset between worker groups.
        if (cfg!(gma_sidecar) || (old >> 56) == (data >> 56))
            && (old >> 32) as u8 > (data >> 32) as u8
        {
            return;
        }
        self.data.store(data, Ordering::Release);
        self.signature.store(key ^ data, Ordering::Release);
    }

    #[cfg(gma_sidecar)]
    pub fn clear(&self) {
        self.data.store(0, Ordering::Relaxed);
        self.signature.store(0, Ordering::Relaxed);
    }
}
