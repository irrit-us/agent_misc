# Modular, Structure-Oriented Design

Compose small, focused `struct` + `impl` blocks rather than large monolithic modules or free functions operating on naked data. Rust's trait system, ownership model, and module system reward this approach.

Major projects follow this pattern: [tokio](https://github.com/tokio-rs/tokio) composes protocols through traits like `AsyncRead`/`AsyncWrite`, [bevy](https://github.com/bevyengine/bevy) builds its ECS from small composable structs, and [serde](https://github.com/serde-rs/serde) defines `Serializer`/`Deserializer` as trait interfaces with encapsulated struct implementations.

## Compose Structs Over Monolithic Functions

Instead of a 200-line function with blurred responsibilities, compose focused structs:

```rust
pub struct OrderProcessor {
    validator: OrderValidator,
    pricer: Pricer,
    inventory: InventoryChecker,
    repo: OrderRepository,
    notifier: Notifier,
}

impl OrderProcessor {
    pub async fn process(&self, order: DraftOrder) -> Result<Order, Error> {
        let validated = self.validator.validate(order)?;
        let priced = self.pricer.calculate(validated)?;
        self.inventory.reserve(&priced.items).await?;
        let saved = self.repo.save(priced).await?;
        self.notifier.confirm(&saved).await?;
        Ok(saved)
    }
}
```

## Use Traits for Interfaces

Abstract over backends so tests can swap implementations:

```rust
#[async_trait]
pub trait OrderRepository: Send + Sync {
    async fn save(&self, order: PricedOrder) -> Result<Order, Error>;
    async fn find(&self, id: OrderId) -> Result<Option<Order>, Error>;
}

pub struct PgOrderRepository { pool: PgPool }       // production
pub struct InMemoryOrderRepository { ... }            // tests
```

## Module Organization

Organize by domain concept, not technical layer:

```
src/
├── lib.rs              # public API re-exports
├── order/
│   ├── mod.rs           # pub use self::{processor::OrderProcessor, ...}
│   ├── processor.rs     # OrderProcessor struct + impl
│   ├── validator.rs     # OrderValidator
│   ├── pricer.rs        # Pricer
│   ├── inventory.rs     # InventoryChecker trait + impls
│   ├── repository.rs    # OrderRepository trait + impls
│   └── notifier.rs      # Notifier
```

## Size Guardrails

- If an `impl` block exceeds ~50 methods, split the struct or extract a sub-component
- If a module's public API exceeds ~10 items, consider whether it has multiple responsibilities
