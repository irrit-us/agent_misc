# Regression Tests After Bugfixes

After fixing a bug, add a test that specifically prevents it from recurring. The test fails before the fix and passes after. This is standard practice in [rust-lang/rust](https://github.com/rust-lang/rust) (nearly every issue fix lands with a corresponding test) and [ripgrep](https://github.com/BurntSushi/ripgrep) (extensive regression suite from user-reported issues).

A bugfix without a regression test is temporary — the same bug recurs when code is refactored, a dependency changes, or an adjacent feature is modified.

## Workflow

1. Identify the minimal reproduction case from the bug report
2. Write a test that encodes that reproduction case exactly
3. Verify the test fails on the current code (before the fix)
4. Apply the fix
5. Verify the test passes
6. Add a doc comment referencing the issue/PR number
7. Consider: does this bug class have siblings? Write tests for similar inputs

## Pattern

```rust
/// Regression test for https://github.com/org/repo/issues/42
/// Fix commit: abc123 — empty input with trailing whitespace panicked
#[test]
fn regression_empty_input_with_trailing_whitespace() {
    let input = "   \t\n  ";
    let result = parse_input(input);
    assert!(result.is_ok(), "empty input with whitespace should parse as Ok");
    assert_eq!(result.unwrap(), Parsed::Empty);
}

/// Regression test for https://github.com/org/repo/issues/43
/// Fix commit: def456 — unterminated string literal overflowed stack
#[test]
fn regression_unterminated_string_does_not_panic() {
    let input = "\"no closing quote...\n";
    let result = parse_input(input);
    assert!(result.is_err());
    assert!(matches!(result.unwrap_err(), ParseError::UnterminatedString { .. }));
}
```

## Structure

Dedicated regression test module per component:

```
src/
├── parser.rs
└── parser/
    └── regression_tests.rs
```

```rust
// In parser.rs
#[cfg(test)]
mod regression_tests;
```

For integration-level regressions, use `tests/regression/`:

```
tests/
└── regression/
    ├── issue_42_empty_input.rs
    └── issue_43_unterminated_string.rs
```
