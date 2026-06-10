# Ownership & Borrowing Hygiene

Prefer borrowing over cloning, and use precise reference types in function signatures. This category is ranked CRITICAL (priority 1 of 14) in [leonardomso/rust-skills](https://github.com/leonardomso/rust-skills) — it touches every function signature and directly affects performance and correctness.

## Core Rules

| Rule | Why |
|------|-----|
| Accept `&[T]`, not `&Vec<T>` | Slices accept `Vec`, arrays, and sub-slices — strictly more general |
| Accept `&str`, not `&String` | Same principle: `&str` accepts `String`, `&str`, and string literals |
| Borrow (`&T`) over clone (`.clone()`) | Cloning allocates; borrowing is zero-cost |
| Derive `Copy` for small, trivial types | `Copy` types can be passed by value without ownership transfer |
| Move large data instead of cloning | Moves are `memcpy`; clones may allocate |
| Use `Cow<'_, T>` for conditional ownership | Avoids allocation when the borrowed variant suffices |
| Rely on lifetime elision when possible | Explicit lifetimes add noise; the compiler infers them correctly in most cases |

## Before / After

```rust
// BEFORE: Overly restrictive signatures
fn count_words(text: &String) -> usize { /* ... */ }
fn sort_items(items: &Vec<i32>) -> Vec<i32> { /* ... */ }
fn find_user(data: &HashMap<String, User>, name: String) -> Option<User> {
    data.get(&name).cloned()  // unnecessary clone
}

// AFTER: General, zero-cost signatures
fn count_words(text: &str) -> usize { /* ... */ }
fn sort_items(items: &[i32]) -> Vec<i32> { /* ... */ }
fn find_user(data: &HashMap<String, User>, name: &str) -> Option<&User> {
    data.get(name)  // returns a reference, no allocation
}
```

## Conditional Ownership with `Cow`

```rust
use std::borrow::Cow;

// No allocation when the input is already valid
fn normalize(input: &str) -> Cow<'_, str> {
    if input.contains("  ") {
        Cow::Owned(input.split_whitespace().collect::<Vec<_>>().join(" "))
    } else {
        Cow::Borrowed(input)
    }
}
```

## Thread-Safe Sharing

| Scenario | Use |
|----------|-----|
| Single-threaded shared ownership | `Rc<T>` |
| Multi-threaded shared ownership | `Arc<T>` |
| Single-threaded interior mutability | `RefCell<T>` |
| Multi-threaded interior mutability | `Mutex<T>` |
| Read-heavy multi-threaded | `RwLock<T>` |

## Lifetime Elision

The compiler infers lifetimes in these cases — don't annotate unless needed:

```rust
// Compiler infers these — no annotation needed
fn first_word(s: &str) -> &str { /* ... */ }
fn get_user(db: &Database, id: UserId) -> Option<&User> { /* ... */ }

// Annotation required only when compiler can't disambiguate
fn pick<'a>(first: &'a str, second: &str) -> &'a str { first }
```
