# Error Handling Discipline

Return `Result` from fallible functions; never use `.unwrap()` in production code. Use `thiserror` for library error types, `anyhow` for application code, and the `?` operator for clean propagation. This is the single most important constraint after fmt/clippy — [leonardomso/rust-skills](https://github.com/leonardomso/rust-skills) ranks it CRITICAL (priority 2 of 14).

## Core Rules

| Rule | Why |
|------|-----|
| Return `Result`, never `panic!` on expected errors | Panics crash the process; `Result` lets callers decide |
| No `.unwrap()` in production code | Every unwrap is a potential crash in the field |
| `.expect()` only for programming errors (invariants) | Expect means "this should be impossible if the code is correct" |
| `?` operator for propagation | Cleaner than explicit `match`; chains naturally |
| Add context with `.context()` / `.with_context()` | Transforms opaque errors into actionable messages |
| `thiserror` for libraries, `anyhow` for applications | Minimizes dependencies; matches use case |

## Error Type Definitions

```rust
// Libraries: use thiserror — zero-cost, derives Display + Error + From
#[derive(Debug, thiserror::Error)]
pub enum MyLibError {
    #[error("IO error: {0}")]
    Io(#[from] std::io::Error),
    #[error("invalid config: {detail}")]
    Config { detail: String },
    #[error("timeout after {0:?}")]
    Timeout(Duration),
}

// Applications: use anyhow — ergonomic, flexible
use anyhow::{Context, Result, bail, ensure};

fn load_config(path: &str) -> Result<Config> {
    let content = std::fs::read_to_string(path)
        .with_context(|| format!("failed to read config from {path}"))?;
    let config: Config = toml::from_str(&content)
        .context("invalid TOML in config file")?;
    ensure!(!config.endpoints.is_empty(), "no endpoints configured");
    Ok(config)
}
```

## Before / After

```rust
// BEFORE: panics on any failure, no context
fn process(path: &str) -> Output {
    let data = std::fs::read_to_string(path).unwrap();
    let config: Config = serde_json::from_str(&data).unwrap();
    config.process().unwrap()
}

// AFTER: propagates errors with context, caller decides
fn process(path: &str) -> anyhow::Result<Output> {
    let data = std::fs::read_to_string(path)
        .context("failed to read input file")?;
    let config: Config = serde_json::from_str(&data)
        .context("invalid JSON in input file")?;
    config.process().context("processing failed")
}
```

## When `panic!` / `expect` IS appropriate

- Internal invariants that indicate a bug if violated: `"interval must be positive"`
- Configuration errors at startup (fail-fast): `expect("PORT must be set")`
- Tests — `.unwrap()` is fine in `#[test]` functions
- Example code in doc comments

## Enforcement

```bash
# Fail CI on .unwrap() in src/ (allow in tests)
! grep -rn '\.unwrap()' src/ --include='*.rs' | grep -v '#\[cfg(test)\]'
```
