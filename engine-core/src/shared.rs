//! Standalone no_std WASM. Only this fixed-size table and the budget live
//! in shared memory. No shared allocator, Rust runtime, TLS or stack frames.
#![no_std]
#[path = "tt/slot.rs"]
mod slot;
use core::sync::atomic::{AtomicU32, Ordering};
use slot::{Slot, COUNT};

#[panic_handler]
fn panic(_: &core::panic::PanicInfo) -> ! {
    core::arch::wasm32::unreachable()
}
static SLOTS: [Slot; COUNT] = [const { Slot::empty() }; COUNT];
static REMAINING: AtomicU32 = AtomicU32::new(0);

#[no_mangle]
pub fn tt_read(key: u64) -> u64 {
    SLOTS[key as usize & (COUNT - 1)].probe(key)
}
#[no_mangle]
pub fn tt_write(key: u64, data: u64) {
    SLOTS[key as usize & (COUNT - 1)].store(key, data);
}

// Called by the leader only, between joined searches.
#[no_mangle]
pub fn reset(limit: u32) {
    for slot in &SLOTS {
        slot.clear();
    }
    REMAINING.store(limit, Ordering::Release);
}
#[no_mangle]
pub fn stop() {
    REMAINING.store(0, Ordering::Release);
}

// Small reservations amortize contention and bound cancellation latency.
#[no_mangle]
pub fn claim() -> u32 {
    let mut left = REMAINING.load(Ordering::Acquire);
    while left > 0 {
        let take = left.min(64);
        match REMAINING.compare_exchange_weak(
            left,
            left - take,
            Ordering::AcqRel,
            Ordering::Acquire,
        ) {
            Ok(_) => return take,
            Err(actual) => left = actual,
        }
    }
    0
}
