//! Fixed-capacity scratch space. Only the initialized prefix is visible.
//! Clearing a list never copies the backing array or releases storage.
use std::ops::{Deref, DerefMut};

// The FEN parser permits up to 15 non-kings per side, including promoted
// pieces. Even on an empty board a queen reaches at most 27 squares, and
// a pawn has at most 12 promotion moves. Add 8 king moves and 2 castles.
// Bound pseudo-legal moves too, even for structurally valid artificial FENs.
pub(crate) const MAX_MOVES: usize = 15 * 27 + 8 + 2;

pub(crate) struct Buffer<T, const N: usize> {
    data: [T; N],
    len: usize,
}

impl<T: Copy, const N: usize> Buffer<T, N> {
    pub(crate) const fn new(fill: T) -> Self {
        Self {
            data: [fill; N],
            len: 0,
        }
    }

    #[inline(always)]
    pub(crate) fn push(&mut self, item: T) {
        self.data[self.len] = item;
        self.len += 1;
    }

    pub(crate) fn truncate(&mut self, n: usize) {
        self.len = self.len.min(n);
    }

    pub(crate) fn clear(&mut self) {
        self.len = 0;
    }

    pub(crate) fn extend_from_slice(&mut self, items: &[T]) {
        let end = self.len + items.len();
        self.data[self.len..end].copy_from_slice(items);
        self.len = end;
    }
}

impl<T, const N: usize> Deref for Buffer<T, N> {
    type Target = [T];
    #[inline(always)]
    fn deref(&self) -> &[T] {
        &self.data[..self.len]
    }
}

impl<T, const N: usize> DerefMut for Buffer<T, N> {
    #[inline(always)]
    fn deref_mut(&mut self) -> &mut [T] {
        &mut self.data[..self.len]
    }
}
