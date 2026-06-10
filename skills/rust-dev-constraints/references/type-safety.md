# Type Safety

Use the type system to make invalid states unrepresentable. Prefer newtypes over raw primitives, parse at the boundary, and use enums instead of booleans for modes. These patterns are ranked HIGH in [rust-expert-best-practices-code-review](https://agentskills.so/skills/wispbit-ai-skills-rust-expert-best-practices-code-review) and medium-high in [rust-skills](https://github.com/leonardomso/rust-skills).

## Core Rules

| Rule | Why |
|------|-----|
| Newtypes for domain types (`UserId(u64)`, not `u64`) | Prevents accidental misuse — you can't pass a `UserId` to a function expecting `OrderId` |
| "Parse, don't validate" — parse into a stronger type | Parsing returns a type that carries its invariants; validation requires re-checking every use |
| Enums for modes, not booleans | `SortDirection::Ascending` is self-documenting; `bool` requires the reader to remember argument order |
| Avoid `Option<bool>` | Each boolean layer doubles the cognitive load |
| Make illegal states unrepresentable | If a combination can't happen, design the types so it can't compile |
| `#[non_exhaustive]` on public enums | Adding variants is non-breaking only when exhaustive matching is forbidden |

## Newtypes

```rust
// BEFORE: Raw primitives — easy to confuse
fn create_order(user_id: u64, product_id: u64, quantity: u32) -> Order { /* ... */ }
// Accidentally swapped: create_order(product_id, user_id, quantity) — compiles fine!

// AFTER: Newtypes — the compiler catches swaps
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash)]
pub struct UserId(u64);

#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash)]
pub struct ProductId(u64);

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct Quantity(u32);

impl Quantity {
    pub fn new(n: u32) -> Option<Self> {
        if n == 0 { return None; }
        Some(Self(n))
    }
    pub fn get(&self) -> u32 { self.0 }
}

fn create_order(user: UserId, product: ProductId, qty: Quantity) -> Order { /* ... */ }
```

## Parse, Don't Validate

```rust
// BEFORE: Validate at every use site — fragile
fn process_email(raw: &str) -> Result<()> {
    if !raw.contains('@') { return Err(anyhow!("invalid email")); }
    send_email(raw)?;  // still just a String — re-validation needed everywhere
    Ok(())
}

// AFTER: Parse once into a type that carries the invariant
#[derive(Debug, Clone)]
pub struct Email(String);

impl Email {
    pub fn parse(raw: impl Into<String>) -> Result<Self> {
        let s = raw.into();
        if !s.contains('@') {
            return Err(anyhow!("invalid email: missing '@'"));
        }
        Ok(Self(s))
    }
    pub fn as_str(&self) -> &str { &self.0 }
}

fn process_email(email: &Email) -> Result<()> {
    send_email(email.as_str())?;  // Email's constructor already validated
    Ok(())
}
```

## Enums Over Booleans

```rust
// BEFORE: Boolean flags — caller must remember argument order
fn sort_items(items: &mut [Item], ascending: bool, case_sensitive: bool) { /* ... */ }
sort_items(&mut items, true, false);  // what does true/false mean?

// AFTER: Enums — self-documenting at call site
pub enum Direction { Ascending, Descending }
pub enum CaseSensitivity { Sensitive, Insensitive }

fn sort_items(items: &mut [Item], direction: Direction, case: CaseSensitivity) { /* ... */ }
sort_items(&mut items, Direction::Ascending, CaseSensitivity::Insensitive);
```

## Make Illegal States Unrepresentable

```rust
// BEFORE: Two Option fields — four states, two invalid
struct Connection {
    tcp_stream: Option<TcpStream>,  // Some only when connected
    tls_session: Option<TlsSession>, // Some only when tcp_stream is Some
}

// AFTER: Enum — only valid states exist
enum Connection {
    Disconnected,
    TcpOnly(TcpStream),
    Tls(TcpStream, TlsSession),
}
```

## Public Enum Stability

```rust
// Mark public enums #[non_exhaustive] to allow future variants
#[non_exhaustive]
pub enum AuthMethod {
    Password(String),
    Token(String),
    // Future: OAuth { provider: String, code: String }
}
```
