# Normalize and Merge Duplicate Code

Identify identical or substantially similar code, normalize it into a single canonical form, and merge it into a shared location. Duplicate code causes divergent bugfixes — one copy gets patched, the other doesn't.

[rust-lang/rust](https://github.com/rust-lang/rust) deduplicates through shared utility crates (`rustc_data_structures`, `rustc_errors`). [swc](https://github.com/swc-project/swc) uses macros and shared visitors to eliminate repetitive AST traversal.

## Detection

Before every PR, scan for duplication:

```bash
grep -rn "fn " src/ | sort | uniq -c | sort -rn | head -20
```

## Merge Decision Table

| Situation | Action |
|-----------|--------|
| Logic is identical, only types differ | Use generics: `fn process<T: AsRef<[u8]>>(data: T)` |
| Logic differs only in a constant/default | Use a parameter or config struct |
| Two similar functions, one has an extra step | Extract the common core, compose the variant on top |
| Functions look similar but serve different domains | Keep separate — merging would couple unrelated concerns |
| Identical code in test and production | Extract into a shared helper; test the helper, use in both places |

## Patterns

**Generics eliminate type-level duplication:**

```rust
// BEFORE: Duplicate logic for different types
fn serialize_users(users: &[User], w: &mut impl Write) -> Result<()> { /* ... */ }
fn serialize_products(products: &[Product], w: &mut impl Write) -> Result<()> { /* ... */ }

// AFTER: Generic over the data type
fn serialize_items<T: Serialize>(items: &[T], writer: &mut impl Write) -> Result<()> {
    for item in items {
        serde_json::to_writer(&mut *writer, item)?;
    }
    Ok(())
}
```

**Extract shared helpers for cross-cutting concerns:**

```rust
pub async fn with_retry<T, F, Fut>(max_attempts: u32, operation: F) -> Result<T>
where
    F: Fn() -> Fut,
    Fut: Future<Output = Result<T>>,
{
    let mut attempts = 0;
    loop {
        match operation().await {
            Ok(v) => return Ok(v),
            Err(e) if attempts < max_attempts => {
                attempts += 1;
                tokio::time::sleep(Duration::from_millis(100 * 2u64.pow(attempts))).await;
            }
            Err(e) => return Err(e),
        }
    }
}
```

**Declarative macros for boilerplate that generics can't reach:**

```rust
macro_rules! impl_validate {
    ($ty:ty, $($field:ident),+) => {
        impl Validate for $ty {
            fn validate(&self) -> Result<(), ValidationError> {
                $(self.$field.validate()?;)+
                Ok(())
            }
        }
    };
}
impl_validate!(User, name, email);
impl_validate!(Order, id, items);
```

Prefer derive macros when the pattern is truly uniform across types; use declarative macros for more control.
