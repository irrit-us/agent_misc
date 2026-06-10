# File Length Limit (500 Lines)

Each `.rs` file stays under 500 lines. Files exceeding this signal that a single module handles too many responsibilities. [rust-lang/rust](https://github.com/rust-lang/rust) splits concerns aggressively — `rustc_typeck` alone spans dozens of files. [bevy](https://github.com/bevyengine/bevy) organizes its ECS across hundreds of focused files.

A 500-line ceiling makes code review tractable, prevents merge conflicts, enforces single-responsibility discipline, and improves incremental compilation.

## CI Enforcement

```bash
# Fail on files over 500 lines
find src -name '*.rs' -exec sh -c '
  lines=$(wc -l < "$1")
  if [ "$lines" -gt 500 ]; then
    echo "ERROR: $1 is $lines lines (limit: 500)"
    exit 1
  fi
' _ {} \;
```

## Splitting Strategy

When a file approaches the limit, split by responsibility:

```
Before (monolithic):                    After (split by concern):
src/                                    src/
├── handler.rs  (680 lines)             ├── handler/
                                        │   ├── mod.rs          (120 lines)
                                        │   ├── parse.rs        (210 lines)
                                        │   ├── validate.rs     (180 lines)
                                        │   └── execute.rs      (170 lines)
```

Principles when splitting:
- Group by responsibility (parsing, validation, execution, formatting)
- Extract private helper modules behind a public facade — `mod.rs` re-exports the public API
- Use `pub(crate)` visibility for cross-module access within the crate
- Each extracted module has a single, clear purpose

## Exceptions

- **Generated code** (protobuf, flatbuffers) — exempt if the generator can't be configured
- **Large match/table-driven code** with a single clear purpose — document the exception in a module-level comment
- **Test files** (`*_test.rs`, `tests/`) — aim for 500 but prioritize readability; integration tests may legitimately exceed
