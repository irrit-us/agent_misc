---
name: rust-dev-constraints
description: >
  Enforce Rust development constraints. Use when writing, reviewing, or
  refactoring Rust code — especially multi-crate projects. Triggers on:
  Rust code review, Rust PR, Rust quality, Rust best practices, Rust
  refactoring, cargo fmt, cargo clippy, tracing, Rust file length,
  Rust regression test, Rust modular design, Rust duplicate code,
  Rust project setup, Rust CI config, Rust error handling, Rust
  ownership borrowing, Rust unsafe, Rust type safety, Rust newtype,
  Result unwrap, thiserror anyhow, Rust no panic, parse don't validate,
  Rust traits, unsafe encapsulation, miri, cargo deny.
---

# Rust Development Constraints

Ten hard constraints for production Rust, drawn from patterns in
[rust-lang/rust](https://github.com/rust-lang/rust),
[tokio-rs/tokio](https://github.com/tokio-rs/tokio),
[bevyengine/bevy](https://github.com/bevyengine/bevy),
[BurntSushi/ripgrep](https://github.com/BurntSushi/ripgrep),
[swc-project/swc](https://github.com/swc-project/swc),
[serde-rs/serde](https://github.com/serde-rs/serde), and the
[rust-skills](https://github.com/leonardomso/rust-skills) rule set
(179 rules, 14 categories).

Before applying any constraint, use the decision tree below to identify which
constraint file(s) apply. Then **read the referenced file(s) in `references/`**
before implementing. Each file contains the rule, rationale, code examples,
and enforcement scripts.

## Constraint Map

| Priority | Constraint | When It Applies | File |
|----------|-----------|----------------|------|
| **CRITICAL** | Error handling — `Result`, no `.unwrap()`, `thiserror`/`anyhow` | All projects | `references/error-handling.md` |
| **CRITICAL** | Ownership & borrowing — `&[T]` over `&Vec<T>`, borrow over clone | All projects | `references/ownership-borrowing.md` |
| **CRITICAL** | Unsafe code encapsulation — minimize, document invariants, safe API | All projects | `references/unsafe-code.md` |
| HIGH | `fmt` + `clippy` clean before commit | All projects | `references/fmt-and-clippy.md` |
| HIGH | `tracing` over `print!`/`eprint!` | Multi-crate or library projects | `references/tracing-over-print.md` |
| HIGH | Files under 500 lines | All projects | `references/file-length-limit.md` |
| HIGH | Regression test after every bugfix | All projects | `references/regression-tests.md` |
| HIGH | Modular, struct-oriented design | Multi-file crates | `references/modular-design.md` |
| HIGH | Type safety — newtypes, parse-don't-validate, enums over bools | All projects | `references/type-safety.md` |
| MEDIUM | Normalize duplicate code | All projects | `references/deduplicate-code.md` |

Priority levels mapped from [rust-skills](https://github.com/leonardomso/rust-skills)
(14-category ranking) and [rust-expert-best-practices-code-review](https://agentskills.so/skills/wispbit-ai-skills-rust-expert-best-practices-code-review).

## Decision Tree

```
What are you doing?
│
├─ Creating a new Rust project?
│   → Always: references/error-handling.md + references/ownership-borrowing.md
│              + references/unsafe-code.md + references/fmt-and-clippy.md
│              + references/file-length-limit.md
│   → For multi-crate or library: also references/tracing-over-print.md
│   → For multi-file: also references/modular-design.md
│
├─ Reviewing a PR?
│   → Every PR baseline: references/error-handling.md
│     (.unwrap() additions? missing .context()? panic! on recoverable errors?)
│   → Every PR baseline: references/ownership-borrowing.md
│     (&Vec<T> instead of &[T]? unnecessary .clone()?)
│   → Every PR baseline: references/unsafe-code.md
│     (new unsafe blocks? are invariants documented? is scope minimal?)
│   → Type-related changes: references/type-safety.md
│     (raw primitives where newtypes belong? booleans where enums fit?)
│   → New println!/eprintln! in library code? → references/tracing-over-print.md
│   → CI red on fmt/clippy? → references/fmt-and-clippy.md
│   → Diff adds to a file already over 500 lines? → references/file-length-limit.md
│   → Bugfix without a test? → references/regression-tests.md
│   → Free functions where struct+impl fits better? → references/modular-design.md
│   → Copy-pasted code? → references/deduplicate-code.md
│
├─ Fixing a bug?
│   → references/regression-tests.md — write the test FIRST, verify it fails, then fix.
│
├─ Refactoring existing Rust code?
│   → references/deduplicate-code.md → references/modular-design.md
│     → references/file-length-limit.md → references/type-safety.md
│
└─ Setting up CI for a Rust project?
    → references/fmt-and-clippy.md + references/file-length-limit.md
      + references/error-handling.md (grep for .unwrap())
```

## Bootstrap Order

When hardening an existing codebase, prioritize in this order:

1. **fmt + clippy** — lowest effort, highest immediate signal ← `references/fmt-and-clippy.md`
2. **Error handling** — eliminate `.unwrap()` panics; add `.context()` ← `references/error-handling.md`
3. **Ownership & borrowing** — `&[T]` over `&Vec<T>`, borrow over clone; mostly mechanical ← `references/ownership-borrowing.md`
4. **Regression tests** — safety net before deeper structural changes ← `references/regression-tests.md`
5. **Unsafe audit** — review existing unsafe; document or shrink ← `references/unsafe-code.md`
6. **Type safety** — newtypes where raw IDs are passed; enums over bools ← `references/type-safety.md`
7. **File length + dedup** — structural cleanup ← `references/file-length-limit.md` + `references/deduplicate-code.md`
8. **Tracing** — if multi-crate ← `references/tracing-over-print.md`
9. **Modular design** — ongoing principle, not a one-shot ← `references/modular-design.md`

## Exceptions

- **Single-file scripts or throwaway prototypes** — `tracing` and file-length limit add overhead without benefit
- **`no_std` without `alloc`** — use `defmt` or `log` instead of `tracing`
- **Generated code** — exempt from file-length limit if the generator can't be configured
- **Existing project with established conventions** — don't override without discussion
- **Tests** — `.unwrap()` is acceptable in `#[test]` functions
- **FFI modules** — inherently require `unsafe`; encapsulate in a dedicated `ffi` module
