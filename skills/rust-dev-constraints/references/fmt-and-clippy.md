# Formatting and Linting Before Commit

Before every commit, `cargo fmt --check` and `cargo clippy` pass clean. Both are enforced in CI by [rust-lang/rust](https://github.com/rust-lang/rust) and [tokio](https://github.com/tokio-rs/tokio). Consistency eliminates style-noise in code review and catches correctness issues (unnecessary allocations, missed `?` operators, redundant clones).

## CI Configuration

```yaml
# .github/workflows/ci.yml (excerpt)
  lint:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: dtolnay/rust-toolchain@stable
        with:
          components: rustfmt, clippy
      - run: cargo fmt --all -- --check
      - run: cargo clippy --all-targets --all-features -- -D warnings
```

## Pre-Commit Hook

```bash
#!/bin/sh
# .git/hooks/pre-commit
set -e
cargo fmt --all -- --check
cargo clippy --all-targets --all-features -- -D warnings
cargo test
```

## Clippy Configuration

```toml
# Cargo.toml — enable strict lints
[lints.clippy]
pedantic = "warn"
nursery = "warn"
cargo = "warn"
```

```toml
# clippy.toml (crate root)
msrv = "1.75"
```

## Clearance Levels

| Level | Action |
|-------|--------|
| `error` (rustc) | Fix — code won't compile |
| `error` (clippy) | Fix — likely a correctness bug |
| `warning` (clippy) | Fix, or `#[allow]` with a comment explaining why |
| `warning` (rustc: `unused`, etc.) | Fix — dead code, unused imports |

Never commit with unexplained warnings. If a lint fires on intentionally-correct code, suppress it with `#[allow(clippy::lint_name)]` and a one-line comment justifying the exception.
