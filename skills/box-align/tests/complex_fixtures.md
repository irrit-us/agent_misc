# Complex Box-Align Test Fixtures

Edge cases: arrow branching, nested boxes, hierarchical headings, corner arrows.

## Test C1: Arrow branching (split flow)

```text
     SOURCE
       │
       ▼
┌──────┴──────┐
│  Split Box  │
└──┬──────┬───┘
   │      │
   ▼      ▼
┌─────┐ ┌─────┐
│  A  │ │  B  │
└─────┘ └─────┘
```

## Test C2: Nested boxes (inner + outer)

```text
┌─────────────────────────┐
│  Outer Box              │
│                         │
│  ┌─────────────────┐    │
│  │  Inner Box      │    │
│  │  Content Here   │    │
│  └─────────────────┘    │
│                         │
└─────────────────────────┘
```

## Test C3: Hierarchical headings (3 levels)

```text
               MAIN TITLE
               ══════════

       SUB A              SUB B
       ─────              ─────

  ┌──────────┐      ┌──────────┐
  │  Alpha   │      │  Beta    │
  └──────────┘      └──────────┘
```

## Test C4: Arrow turning/corner (horizontal connector)

```text
  ┌──────────┐
  │  Source  │
  └────┬─────┘
       │
       │    ┌──────────┐
       └────│  Target  │
            └──────────┘
```

## Test C5: Multi-arrow fork (3-way split)

```text
              INPUT
                │
                ▼
       ┌────────┴────────┐
       │  Dispatcher     │
       └──┬──────┬────┬──┘
          │      │    │
          ▼      ▼    ▼
       ┌────┐ ┌────┐ ┌────┐
       │ R1 │ │ R2 │ │ R3 │
       └────┘ └────┘ └────┘
```

## Test C6: Asymmetric nested boxes (offset inner)

```text
┌──────────────────────────────┐
│  Parent Container            │
│                              │
│       ┌──────────────┐       │
│       │  Child       │       │
│       │  (offset)    │       │
│       └──────────────┘       │
│                              │
└──────────────────────────────┘
```

## Test C7: Title with subtitle (hierarchical headers with boxes)

```text
              SYSTEM OVERVIEW
              ═══════════════

    INPUT LAYER                OUTPUT LAYER
    ═══════════                ════════════

  ┌──────────────┐         ┌──────────────┐
  │   Parser     │         │  Formatter   │
  └──────────────┘         └──────────────┘
```

## Test C8: Arrow from text that splits

```text
         Data Source
              │
              ▼
    ┌─────────┴─────────┐
    │    Router         │
    └────┬──────────┬───┘
         │          │
         ▼          ▼
    ┌────────┐ ┌────────┐
    │Store A │ │Store B │
    └────────┘ └────────┘
```
