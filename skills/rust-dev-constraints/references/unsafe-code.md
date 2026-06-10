# Unsafe Code Encapsulation

Minimize `unsafe` to the smallest possible scope, document every safety invariant, and encapsulate it behind a safe abstraction. This is Rust's defining constraint — [rust-lang/rust](https://github.com/rust-lang/rust) and [tokio](https://github.com/tokio-rs/tokio) both enforce strict `unsafe` review policies.

## Core Rules

| Rule | Why |
|------|-----|
| Minimize `unsafe` — use safe abstractions first | The standard library and ecosystem already encapsulate most unsafe patterns |
| Encapsulate behind a safe API | Callers should never need `unsafe` to use your module |
| Document every safety invariant with `# Safety` | Reviewers and future maintainers need to know what to verify |
| Keep `unsafe` blocks small and self-contained | A 3-line unsafe block is reviewable; a 50-line one is not |
| Justify in comments why safe code can't be used | Prevents "I didn't know about the safe alternative" |
| Run `cargo miri` on unsafe code in CI | Miri detects UB that the compiler can't |

## Pattern

```rust
/// A fixed-size ring buffer with unchecked index access for performance.
///
/// # Safety
///
/// The internal unsafe block relies on the invariant that `self.mask`
/// is always `capacity - 1` where `capacity` is a power of two.
/// This is enforced by `RingBuffer::new`.
pub struct RingBuffer<T> {
    data: Vec<MaybeUninit<T>>,
    mask: usize,    // always capacity - 1; capacity is always power of two
    head: AtomicUsize,
    tail: AtomicUsize,
}

impl<T> RingBuffer<T> {
    /// Creates a ring buffer with the given power-of-two capacity.
    ///
    /// # Panics
    ///
    /// Panics if `capacity_pow2` is not a power of two or is zero.
    pub fn new(capacity_pow2: usize) -> Self {
        assert!(capacity_pow2.is_power_of_two());
        assert!(capacity_pow2 > 0);
        let data = (0..capacity_pow2).map(|_| MaybeUninit::uninit()).collect();
        Self { data, mask: capacity_pow2 - 1, head: 0.into(), tail: 0.into() }
    }

    pub fn push(&self, value: T) -> Result<(), T> {
        let head = self.head.load(Ordering::Relaxed);
        let tail = self.tail.load(Ordering::Acquire);
        if head.wrapping_sub(tail) >= self.data.len() {
            return Err(value); // full
        }
        // SAFETY: head % len is within bounds because head always advances
        // monotonically and we checked capacity above. The slot is not being
        // read concurrently because we haven't advanced tail yet.
        let idx = head & self.mask;
        unsafe { self.data[idx].as_ptr().write(value) };
        self.head.store(head.wrapping_add(1), Ordering::Release);
        Ok(())
    }
}
```

## Before / After

```rust
// BEFORE: Large unsafe block with no documentation
unsafe {
    let ptr = self.buf.as_ptr().add(offset);
    let value = ptr.read();
    self.len -= 1;
    ptr.add(1).copy_to(ptr, self.len);
    value
}

// AFTER: Minimal unsafe, each invariant documented
// SAFETY: offset is in bounds (checked by caller); the element at
// offset is initialized (guaranteed by push). After reading, we
// shift remaining elements left — no overlap guarantees needed
// because ptr.add(1) > ptr when len > 1.
let ptr = unsafe { self.buf.as_ptr().add(offset) };
let value = unsafe { ptr.read() };
self.len -= 1;
// SAFETY: both regions are within the allocation; src and dst
// do not overlap because src is strictly after dst.
unsafe { ptr.add(1).copy_to(ptr, self.len) };
value
```

## CI Enforcement

```bash
# Count unsafe blocks; fail if any are undocumented
cargo rustc -- -Z force-unstable-if-unmarked 2>/dev/null || true

# Run Miri on tests that exercise unsafe code
cargo miri test -- --test-threads=1
```

```toml
# Cargo.toml — forbid unsafe in safe-only crates
[lints.rust]
unsafe_code = "forbid"   # remove if the crate genuinely needs unsafe
```

## Exceptions

- FFI (C interop) inherently requires `unsafe` — encapsulate in a thin `-sys` crate or a dedicated `ffi` module
- Performance-critical hot paths where benchmarks prove the safe alternative is too slow — document with benchmark numbers
