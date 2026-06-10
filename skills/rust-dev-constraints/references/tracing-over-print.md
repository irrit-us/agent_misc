# Structured Logging with `tracing`

For multi-crate or library projects, use `tracing` for all output. `println!` and `eprintln!` write directly to stdout/stderr with no context, no filtering, and no async integration — as projects grow this becomes unmaintainable.

`tracing` gives you spans for structured context (request IDs, task names), levels (`ERROR`/`WARN`/`INFO`/`DEBUG`/`TRACE`) with runtime filtering via `RUST_LOG`, pluggable subscribers (JSON, OTLP), and async-aware span propagation.

This is the universal pattern across [tokio](https://github.com/tokio-rs/tokio), [bevy](https://github.com/bevyengine/bevy), and [swc](https://github.com/swc-project/swc).

## Setup

```toml
# Cargo.toml
[dependencies]
tracing = "0.1"
tracing-subscriber = { version = "0.3", features = ["env-filter", "json"] }
```

```rust
// In main.rs or lib.rs — one-time initialization
use tracing_subscriber::{fmt, EnvFilter, prelude::*};

fn init_tracing() {
    tracing_subscriber::registry()
        .with(EnvFilter::try_from_default_env()
            .unwrap_or_else(|_| "info".into()))
        .with(fmt::layer()
            .json()
            .with_target(true))
        .init();
}
```

## Usage

Use level macros instead of `println!`/`eprintln!`:

| Instead of | Use |
|-----------|-----|
| `println!("Server started on {}", port)` | `info!(%port, "Server started")` |
| `eprintln!("Error: {}", e)` | `error!(%e, "Fatal error")` |
| `println!("Processing item {}", i)` | `debug!(item = i, "Processing")` |
| `println!("{:?}", state)` | `trace!(?state, "Internal state")` |

Group related events with spans:

```rust
use tracing::{info, warn, error, span, Instrument};

let span = span!(tracing::Level::INFO, "process_order", order_id = %id);
async move {
    info!("Validating order");
    // all events inside this span carry order_id context
}
.instrument(span)
.await;
```

Annotate functions with `#[tracing::instrument]` to auto-create spans:

```rust
#[tracing::instrument(skip(data))]
fn process(data: &[u8]) {
    tracing::info!(len = data.len(), "Processing");
    if data.is_empty() {
        tracing::warn!("Empty data received");
    }
}
```

## Enforcement

```bash
# Fail CI if println!/eprintln! found in library code
! grep -rnE '\b(println|eprintln)!' src/ --include='*.rs' \
  | grep -v 'main\.rs'  # allow in binary entry point only
```

## Exceptions

- `main.rs` in binary crates may use `println!` for one-shot CLI output
- `no_std` targets without `alloc` — use `defmt` or `log` instead
