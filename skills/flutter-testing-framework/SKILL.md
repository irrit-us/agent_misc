---
name: flutter-testing-framework
description: "Enable agents to select and apply appropriate Flutter testing approaches leveraging the four-layer architecture (flutter_test + integration_test + vm_service + SemanticsTree) covering golden files, accessibility compliance (WCAG 2.2), performance tracing, and multi-device orchestration. Use when modifying Flutter test infrastructure, migrating from FlutterDriver to integration_test, integrating Flutter debug capabilities into external test harnesses, building custom test runners, setting up CI/CD test pipelines with golden file baselines, auditing accessibility with meetsGuideline checks, or bridging Flutter test output to external monitoring systems. TRIGGER on: Flutter test framework projects, vm_service protocol usage, semantics tree traversal, FlutterDriver migration, integration_test setup, golden file testing, accessibility testing, meetsGuideline, WCAG, custom Flutter debug tooling, external test harness integration, multi-device Flutter testing."
---
# Flutter Testing Framework — Four-Layer Architecture

This skill equips agents to design, modify, and integrate Flutter testing solutions using four foundational layers informed by **Flutter's own testing conventions**, the **Dart VM Service Protocol specification (v4.16)**, **WCAG 2.2 accessibility standards**, and **production patterns from large-scale Flutter apps** (Encointer, Flutter SDK itself, Zeta Design System).

## Sources of Truth

The patterns in this skill are derived from:

| Source | What It Provides |
|--------|-----------------|
| [Flutter's own testing docs](https://github.com/flutter/flutter/blob/master/docs/contributing/testing/Running-and-writing-tests.md) | Test file conventions, golden file standards, test grouping |
| [Dart VM Service Protocol spec](https://github.com/dart-lang/sdk/blob/main/runtime/vm/service/service.md) | Authoritative RPC methods, stream IDs, error codes |
| [Encointer wallet](https://github.com/encointer/encointer-wallet-flutter/issues/1946) | Production migration path, helpers, multi-device orchestration |
| [Flutter accessibility testing](https://docs.flutter.dev/ui/accessibility/accessibility-testing) | `meetsGuideline` API, WCAG 2.2 mapping |
| [Zeta Design System](https://design.zebra.com/docs/Development/Guides/writing-tests/) | Standard test group taxonomy |

## Four-Layer Architecture

```
Layer 4: Golden & Accessibility  ←  visual regression + WCAG 2.2 compliance
Layer 3: SemanticsTree           ←  accessibility-backed widget location
Layer 2: vm_service               ←  Dart VM introspection, Timeline, isolate control
Layer 1: integration_test         ←  on-device lifecycle, native gestures, channels
Layer 0: flutter_test             ←  headless widget + unit testing (foundation)
```

| Layer | Package | Key API |
|-------|---------|---------|
| **L0 — flutter_test** | `package:flutter_test` | `WidgetTester`, `Finder`, `matchesGoldenFile`, `meetsGuideline` |
| **L1 — integration_test** | `package:integration_test` | `IntegrationTestWidgetsFlutterBinding`, `traceAction`, `reportData` |
| **L2 — vm_service** | `package:vm_service` | `VmService`, `callServiceExtension`, `evaluate`, `getVMTimeline` |
| **L3 — SemanticsTree** | `package:flutter/semantics.dart` | `SemanticsNode`, `SemanticsOwner`, `tester.getSemantics()` |
| **L4 — Golden & A11y** | `matchesGoldenFile`, `meetsGuideline` | Visual baselines, contrast ratios, tap-target minimums |

## Decision Tree

When encountering a Flutter testing task, follow this tree. Read the referenced file for detailed guidance.

```
TASK: Adding or modifying Flutter tests
  → Does the test require on-device execution (gestures, platform channels)?
    YES → Read references/integration-test.md
    NO  → Read references/widget-unit-testing.md

TASK: Inspecting Flutter app internals at runtime (state, isolates, memory)
  → Read references/vm-service-protocol.md

TASK: Locating widgets without keys or semantic labels
  → Read references/semantics-tree.md

TASK: Integrating Flutter test output into an external (non-Dart) test harness
  → Read references/external-integration.md

TASK: Profiling / performance regression testing
  → Read references/vm-service-protocol.md (Timeline API + traceAction sections)

TASK: Choosing between integration_test and a custom vm_service-based approach
  → Read references/flutter-testing-architecture.md (comparison matrix)

TASK: Debugging a Flutter test that hangs or times out
  → Read references/vm-service-protocol.md (isolate debugging section)
  → Then Read references/flutter-testing-architecture.md (troubleshooting section)

TASK: Migrating from FlutterDriver to integration_test
  → Read references/flutter-driver-migration.md

TASK: Setting up golden file (visual regression) testing
  → Read references/golden-testing.md

TASK: Auditing or implementing accessibility compliance (WCAG 2.2)
  → Read references/accessibility-testing.md

TASK: Setting up multi-device or orchestrated integration tests
  → Read references/integration-test.md (multi-device patterns section)
  → Then Read references/external-integration.md (orchestration section)

TASK: Writing reusable test helpers for a Flutter project
  → Read references/test-helpers.md
```

## Quick Reference: Approach Selection

| Scenario | Recommended Approach | Key Package(s) | Ref |
|----------|---------------------|----------------|-----|
| Standard widget tests | `flutter_test` with `WidgetTester` | `package:flutter_test` | widget-unit-testing.md |
| On-device integration tests | `integration_test` with `IntegrationTestWidgetsFlutterBinding` | `package:integration_test` | integration-test.md |
| Golden file (visual regression) | `matchesGoldenFile` + `RepaintBoundary` | `package:flutter_test` | golden-testing.md |
| Accessibility audit (WCAG 2.2) | `meetsGuideline` + `tester.getSemantics` | `package:flutter_test` | accessibility-testing.md |
| Custom test runner with VM introspection | Direct `vm_service` WebSocket connection | `package:vm_service`, `dart:developer` | vm-service-protocol.md |
| Widget location without semantic labels | Semantics tree traversal + `find.byElement` | `package:flutter/semantics.dart` | semantics-tree.md |
| External (Python/JS) test harness | VM service bridge + JSON-RPC relay | `package:vm_service`, custom bridge | external-integration.md |
| CI/CD with Flutter test result aggregation | `flutter test --machine` + post-processor | `package:flutter_test` (JSON output) | external-integration.md |
| FlutterDriver → integration_test migration | `IntegrationTestWidgetsFlutterBinding` + helpers | `package:integration_test` | flutter-driver-migration.md |
| Multi-device orchestrated testing | `binding.reportData` + `--dart-define` + shell script | `package:integration_test` | integration-test.md |

## Standard Test File Organization (Flutter SDK Convention)

Split tests by concern — the Flutter repo's own standard:

```
test/
├── my_widget_test.dart              # Monolithic (legacy — avoid for new code)
│
│   # Preferred: split by concern
├── my_widget_layout_test.dart       # Size, constraints, positioning
├── my_widget_semantics_test.dart    # Accessibility labels, roles, states
├── my_widget_interaction_test.dart  # Tap, scroll, drag behavior
├── my_widget_golden_test.dart       # Visual regression baselines
├── my_widget_performance_test.dart  # Frame timing, animation smoothness
└── flutter_test_config.dart         # Global setup (fonts, comparators)
```

Within each file, use these standard group names:

```dart
group('Accessibility Tests', () { ... });
group('Content Tests', () { ... });
group('Dimensions Tests', () { ... });
group('Styling Tests', () { ... });
group('Interaction Tests', () { ... });
group('Golden Tests', () { ... });
group('Performance Tests', () { ... });
```

## Standard Project Structure

```
project/
├── test/                            # L0 — Unit + widget tests
│   ├── flutter_test_config.dart     # Global setup (fonts, comparators)
│   └── **/*_test.dart               # Split by concern (see above)
├── goldens/                         # Golden file baseline images
│   └── *.png
├── integration_test/                # L1 — On-device integration tests
│   ├── app_test.dart
│   ├── helpers/                     # Reusable helpers
│   │   ├── wait_helpers.dart
│   │   └── scroll_helpers.dart
│   └── stories/                     # User-story-based test sequences
│       └── *_test.dart
├── test_driver/                     # Integration test driver
│   └── integration_driver.dart      # 3-line entry: integrationDriver()
├── debug_bridge/                    # L2 — Custom VM service tools
│   ├── bridge.py
│   └── semantics_dump.dart
└── ci/
    ├── flutter_test_runner.sh       # CI entry point
    └── scripts/                     # Multi-device orchestrators
        └── run_multi_device_story.sh
```

## Standard Golden File Conventions

Source: [Flutter golden file wiki](https://github.com/flutter/flutter/wiki/Writing-a-golden-file-test-for-package:flutter)

- **Naming**: `testName.subtestName.variant.png`
- **Isolation**: Wrap widget in `RepaintBoundary` to control image dimensions
- **Fonts**: Load in `flutter_test_config.dart` to prevent cross-platform drift
- **Tolerance**: Use `TolerantComparator` for cross-platform rendering variance
- **CI update**: Auto-update on main with `flutter test --update-goldens` + `git-auto-commit-action`
- **Full ref**: Read `references/golden-testing.md`

## Accessibility Compliance Quick Reference

Source: [Flutter accessibility testing docs](https://docs.flutter.dev/ui/accessibility/accessibility-testing) + WCAG 2.2

| Guideline | API | WCAG Criterion |
|-----------|-----|----------------|
| Android tap target ≥48×48dp | `androidTapTargetGuideline` | 2.5.5 Target Size |
| iOS tap target ≥44×44pt | `iOSTapTargetGuideline` | 2.5.5 Target Size |
| All tappable widgets labeled | `labeledTapTargetGuideline` | 1.1.1 Non-text Content |
| Text contrast ≥4.5:1 (normal) | `textContrastGuideline` | 1.4.3 Contrast |
| Text contrast ≥3:1 (large) | `textContrastGuideline` | 1.4.3 Contrast |

```dart
final handle = tester.ensureSemantics();
await expectLater(tester, meetsGuideline(androidTapTargetGuideline));
await expectLater(tester, meetsGuideline(labeledTapTargetGuideline));
await expectLater(tester, meetsGuideline(textContrastGuideline));
handle.dispose();
```

Full ref: Read `references/accessibility-testing.md`

## VM Service Protocol — Authoritative Methods

Source: [Dart VM Service Protocol spec v4.16](https://github.com/dart-lang/sdk/blob/main/runtime/vm/service/service.md)

Key RPC methods organized by category:

| Category | Methods |
|----------|---------|
| **Execution** | `pause`, `resume`, `kill`, `pauseOnExit` |
| **Breakpoints** | `addBreakpoint`, `addBreakpointWithScriptUri`, `addBreakpointAtEntry`, `removeBreakpoint` |
| **Evaluation** | `evaluate`, `evaluateInFrame`, `invoke` |
| **Inspection** | `getVM`, `getIsolate`, `getObject`, `getStack`, `getScripts`, `getClassList` |
| **Memory** | `getMemoryUsage`, `getAllocationProfile`, `getHeapMap`, `getInstances` |
| **Timeline** | `getVMTimeline`, `setVMTimelineFlags`, `clearVMTimeline`, `getCpuSamples` |
| **Streams** | `streamListen`, `streamCancel` (stream IDs: `Isolate`, `Debug`, `GC`, `Timeline`, `Extension`, `Logging`, `Stdout`, `Stderr`, `HeapSnapshot`, `CpuSamples`) |
| **Extensions** | `callServiceExtension`, `registerService` |
| **Reload** | `reloadSources` |
| **Version** | `getVersion` |

Full ref: Read `references/vm-service-protocol.md`

## FlutterDriver → integration_test Migration

Source: [Encointer migration blueprint](https://github.com/encointer/encointer-wallet-flutter/issues/1946)

| FlutterDriver | integration_test |
|---------------|-----------------|
| `driver.tap(find.byValueKey('x'))` | `tester.tap(find.byKey(Key('x')))` + `pumpAndSettle()` |
| `driver.waitFor(find.byValueKey('x'))` | `waitForWidget(tester, find.byKey(Key('x')))` (custom helper) |
| `driver.enterText('x')` | `tester.enterText(finder, 'x')` |
| `driver.scrollUntilVisible(...)` | `scrollUntilVisible(tester, list, item, dy)` (custom helper) |
| `driver.requestData(cmd)` | Direct call on `AppSettings`/service — same isolate |
| `driver.screenshot()` | `tester.binding.takeScreenshot('name')` |

Critical helpers (include in `integration_test/helpers/`):
- `waitForWidget(tester, finder, {timeout})` — polling fallback when `pumpAndSettle` won't settle
- `scrollUntilVisible(tester, scrollable, item, {dy, timeout})` — scroll-to-find pattern

Full ref: Read `references/flutter-driver-migration.md`

## Multi-Device Orchestration Pattern

Source: [Encointer QR payment story](https://github.com/encointer/encointer-wallet-flutter/issues/1946)

```bash
# Device A runs first, exports payload
flutter drive --driver=test_driver/integration_test.dart \
  --target=integration_test/stories/alice_test.dart
# Alice's custom driver reads binding.reportData, writes to build/payload.b64

# Device B receives payload via --dart-define
QR_PAYLOAD=$(cat build/payload.b64) flutter drive \
  --driver=test_driver/integration_test.dart \
  --target=integration_test/stories/bob_test.dart \
  --dart-define=QR_PAYLOAD=$QR_PAYLOAD
```

The key API is `binding.reportData` — write data from the first test run that the second consumes.

## Scripts

- **`flutter_debug_bridge.py`** — Python VM service bridge (WebSocket JSON-RPC, semantics dump, test collection)
- **`semantics_tree_dump.dart`** — In-app Dart utility for full semantics tree JSON serialization
- **`test_runner.sh`** — Shell entry for CI/local/bridge modes
- **`convert_to_junit.py`** — Transform `flutter test --machine` JSON-Lines output to JUnit XML

## When NOT to Use This Skill

- Pure Dart/Flutter library development without testing (use standard `flutter test`)
- Non-Flutter mobile testing (use Appium, XCUITest, Espresso)
- Simple widget tests that don't require VM introspection, golden files, or accessibility auditing
- Projects that haven't adopted Flutter at all

## Red Flags

- Recommending FlutterDriver for new projects — it is **deprecated**; always use `integration_test`
- Using vm_service without proper error handling — WebSocket connections are fragile
- Traversing the entire semantics tree without filtering — O(n) on large trees
- Hardcoding VM service ports — use discovery or `--host-vmservice-port`
- Ignoring platform channel test doubles — use `TestDefaultBinaryMessengerBinding`
- Committing stale golden files — set up CI auto-update on main branch merge
- Testing accessibility without `ensureSemantics()` — semantics must be explicitly enabled
- Using monolithic test files — split by concern per Flutter SDK conventions
