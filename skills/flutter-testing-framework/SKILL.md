---
name: flutter-testing-framework
description: "Enable agents to select and apply appropriate Flutter testing approaches leveraging the three-pillar architecture (integration_test + vm_service + SemanticsTree) for widget, integration, and end-to-end testing. Use when modifying Flutter test infrastructure, integrating Flutter debug capabilities into external test harnesses, building custom test runners that need VM service introspection or semantics tree interrogation, or bridging Flutter test output to CI/CD pipelines. TRIGGER on: Flutter test framework projects, vm_service protocol usage, semantics tree traversal, FlutterDriver migration to integration_test, custom Flutter debug tooling, external test harness integration with Flutter apps."
---
# Flutter Testing Framework — Three-Pillar Architecture

This skill equips agents to design, modify, and integrate Flutter testing solutions using the three foundational pillars: **integration_test**, **vm_service**, and **SemanticsTree**. It provides decision trees, reference architectures, and executable scripts for bridging Flutter debug capabilities into external testing environments.

## Pillars

| Pillar | Role | Protocol/Interface |
|--------|------|--------------------|
| **integration_test** | In-app test runner, widget binding, native gesture support | `package:integration_test` / `package:flutter_test` |
| **vm_service** | Dart VM introspection, isolate control, debugger protocol, timeline events | WebSocket JSON-RPC, `package:vm_service` |
| **SemanticsTree** | Accessibility-backed widget tree introspection, finder backend, node traversal | `package:flutter/semantics.dart`, `SemanticsController` |

These three pillars are NOT independent — they form a layered stack:
```
SemanticsTree  ←  widget location & interaction (highest abstraction)
     ↑
vm_service    ←  isolate inspection, debug protocol, performance tracing
     ↑
integration_test  ←  test lifecycle, device binding, native channel bridge
```

## Decision Tree

When encountering a Flutter testing task, follow this decision tree. Read the referenced file for detailed guidance.

```
TASK: Adding or modifying Flutter tests
  → Does the test require on-device execution (gestures, platform channels)?
    YES → Read references/integration-test.md
    NO  → Read references/widget-unit-testing.md

TASK: Inspecting Flutter app internals at runtime (state, isolates, memory)
  → Read references/vm-service-protocol.md

TASK: Locating widgets without keys or semantic labels (blind probing)
  → Read references/semantics-tree.md

TASK: Integrating Flutter test output into an external (non-Dart) test harness
  → Read references/external-integration.md

TASK: Profiling / performance regression testing
  → Read references/vm-service-protocol.md (Timeline API section)

TASK: Choosing between integration_test and a custom vm_service-based approach
  → Read references/flutter-testing-architecture.md (comparison matrix)

TASK: Debugging a Flutter test that hangs or times out
  → Read references/vm-service-protocol.md (isolate debugging section)
  → Then Read references/flutter-testing-architecture.md (troubleshooting section)
```

## Quick Reference: Approach Selection

| Scenario | Recommended Approach | Key Package(s) |
|----------|---------------------|----------------|
| Standard widget tests | `flutter_test` with `WidgetTester` | `package:flutter_test` |
| On-device integration tests | `integration_test` with `IntegrationTestWidgetsFlutterBinding` | `package:integration_test` |
| Custom test runner with VM introspection | Direct `vm_service` WebSocket connection | `package:vm_service`, `dart:developer` |
| Widget location without semantic labels | Semantics tree traversal + `find.byElement` | `package:flutter/semantics.dart` |
| External (Python/JS) test harness driving Flutter | VM service bridge + JSON-RPC relay | `package:vm_service`, custom bridge |
| CI/CD with Flutter test result aggregation | `flutter test --machine` + post-processor | `package:flutter_test` (JSON output) |

## Architecture Patterns

### Pattern A: Standard integration_test Flow

```
[Test Script] → [integration_test driver] → [Flutter App on Device]
     ↑                                              |
     └──────── JSON-RPC (ext.flutter.driver) ←──────┘
```

Use when: on-device testing is required, platform channels work, app is self-contained.

### Pattern B: vm_service Direct Connection

```
[External Harness] → [WebSocket] → [Dart VM Service] → [Target Isolate]
```

Use when: you need isolate introspection, memory profiling, timeline events, or to drive the app without modifying it.

### Pattern C: Semantics Tree Bridge

```
[Custom Finder] → [SemanticsController] → [SemanticsNode tree] → [RenderObject]
```

Use when: widgets lack keys/semantic labels, and you need to locate elements by structural properties (depth, type, parent-child relationships).

### Pattern D: Hybrid External Integration

```
[External Test Harness (Python)] → [Bridge Script] → [vm_service WebSocket]
                                → [Bridge Script] → [integration_test results (JSON)]
                                → [Bridge Script] → [semantics tree dump]
```

Use when: external CI/CD pipeline needs to drive Flutter tests and collect structured results. See `scripts/flutter_debug_bridge.py`.

## Scripts

All scripts are in `scripts/`. Read their source for detailed options.

- **`flutter_debug_bridge.py`** — Python bridge that connects to a running Flutter app's VM service, collects test results, dumps semantics trees, and exposes a CLI for external test harnesses.
- **`semantics_tree_dump.dart`** — Dart utility that runs inside the Flutter app to traverse and serialize the full semantics tree as JSON.
- **`test_runner.sh`** — Shell script wrapping `flutter test`, `flutter drive`, and the bridge script for CI/headless environments.

## Integration Patterns for External Test Harnesses

When bridging Flutter tests into a non-Dart CI/CD pipeline:

1. **Launch the Flutter app with VM service enabled:**
   ```bash
   flutter run --debug --host-vmservice-port=8181
   ```

2. **Connect the bridge script:**
   ```bash
   python scripts/flutter_debug_bridge.py --port 8181 --dump-semantics --run-integration-tests
   ```

3. **Consume structured output:**
   The bridge outputs JSON-Lines (one JSON object per line) for stream processing by external tools.

4. **For CI integration:**
   ```bash
   bash scripts/test_runner.sh --mode ci --output-dir results/
   ```

## When NOT to Use This Skill

- Pure Dart/Flutter library development without testing (use standard `flutter test`)
- Non-Flutter mobile testing (use Appium, XCUITest, Espresso)
- Simple widget tests that don't require VM introspection or semantics tree access
- Projects that haven't adopted Flutter at all

## Red Flags

- Recommending FlutterDriver for new projects (it is deprecated; always prefer `integration_test`)
- Using vm_service without proper error handling (WebSocket connections are fragile)
- Traversing the entire semantics tree without filtering (large trees cause O(n) slowdown)
- Hardcoding VM service ports without discovery (use `--host-vmservice-port` or read from device logs)
- Ignoring platform channel test doubles (use `TestDefaultBinaryMessengerBinding`)

## Project Structure for Flutter Test Modifications

When modifying a Flutter project's test infrastructure, preserve this layout:

```
project/
├── test/                        # Unit + widget tests (flutter_test)
│   └── *_test.dart
├── integration_test/            # On-device integration tests
│   └── *_test.dart
├── test_driver/                 # Integration test driver scripts
│   └── integration_driver.dart
├── debug_bridge/                # Custom VM service / semantics tools
│   ├── bridge.py
│   └── semantics_dump.dart
└── ci/
    └── flutter_test_runner.sh   # CI entry point
```
