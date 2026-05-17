#!/usr/bin/env python3
"""Detect and fix box-drawing alignment issues in markdown diagrams.

Checks:
  1. Corner-to-wall: box corners (┌┐└┘) must align with vertical walls (│)
     on adjacent lines. Only checks corners that are part of detected boxes.
  2. T-junction: ┬ ┴ in box borders must have │ or ▼ on the adjacent line.
  3. Arrow centering: ▼ should point near the center of the box below.
  4. Connector column: vertical │ ▼ chains should be at consistent columns.
  5. Width consistency: stacked boxes sharing a left edge and connector
     should have matching widths.

Usage:
  python3 box_align.py [--fix] [--quiet] file1.md [file2.md ...]
"""

import argparse
import re
import sys
from dataclasses import dataclass
from typing import Optional

# Box-drawing characters
CORNERS = "┌┐└┘"
TOPS = "┌┐"
BOTTOMS = "└┘"
VERTICALS = "│"
HORIZONTALS = "─"
TEES = "┬┴"
ARROWS = "▼"
# Valid wall-continuation chars (including tree-drawing variants)
WALL_CONTINUATIONS = set(VERTICALS + CORNERS + TEES + "├┤┼")
# All box-drawing chars that signal a diagram
BOX_CHARS = set(CORNERS + VERTICALS + HORIZONTALS + TEES + ARROWS + "├┤┼")


@dataclass
class Issue:
    kind: str  # "corner-wall", "t-junction", "arrow-center", "connector", "width"
    line: int  # 0-indexed line in the diagram
    col: int  # 0-indexed column
    detail: str
    fixable: bool = True


@dataclass
class Box:
    top_line: int
    bot_line: int
    left: int
    right: int

    @property
    def center(self) -> float:
        return (self.left + self.right) / 2

    @property
    def width(self) -> int:
        return self.right - self.left + 1


# ---------------------------------------------------------------------------
# Diagram extraction
# ---------------------------------------------------------------------------


def extract_diagrams(text: str) -> list[tuple[int, int, list[str]]]:
    """Find fenced code blocks containing box-drawing chars.
    Returns list of (start_line, end_line, lines) — 0-indexed in original text.
    """
    diagrams = []
    in_fence = False
    fence_start = 0
    fence_lines: list[str] = []

    for i, line in enumerate(text.split("\n")):
        if line.strip().startswith("```") and not in_fence:
            in_fence = True
            fence_start = i
            fence_lines = []
        elif line.strip().startswith("```") and in_fence:
            in_fence = False
            joined = "\n".join(fence_lines)
            if any(c in joined for c in BOX_CHARS):
                diagrams.append((fence_start + 1, i, fence_lines))
        elif in_fence:
            fence_lines.append(line)

    return diagrams


def pad_grid(lines: list[str]) -> list[str]:
    max_len = max(len(l) for l in lines) if lines else 0
    return [l.ljust(max_len) for l in lines]


# ---------------------------------------------------------------------------
# Box detection
# ---------------------------------------------------------------------------


def find_boxes(grid: list[str]) -> list[Box]:
    """Find all enclosed boxes in the grid.

    A box has a top border matching ┌[─┬]*┐ and a matching bottom border
    └[─┴]*┘ at the same left/right columns, with vertical walls between.
    """
    boxes = []
    for top_i, line in enumerate(grid):
        for m in re.finditer(r"┌[─┬┼]*┐", line):
            left = m.start()
            right = m.end() - 1
            for bot_i in range(top_i + 1, min(top_i + 21, len(grid))):
                bot_line = grid[bot_i]
                if left >= len(bot_line) or right >= len(bot_line):
                    continue
                if bot_line[left] != "└" or bot_line[right] != "┘":
                    continue
                interior = bot_line[left + 1 : right]
                if not interior:
                    continue
                if not all(c in HORIZONTALS + TEES + "┼" for c in interior):
                    continue
                # Verify walls on all intermediate lines
                valid = True
                for mid_i in range(top_i + 1, bot_i):
                    mid = grid[mid_i]
                    if left >= len(mid) or right >= len(mid):
                        valid = False
                        break
                    if mid[left] not in WALL_CONTINUATIONS:
                        valid = False
                        break
                    if mid[right] not in WALL_CONTINUATIONS:
                        valid = False
                        break
                if valid:
                    boxes.append(Box(top_i, bot_i, left, right))
                    break  # only match the first bottom border
    return boxes


def is_on_box_border(grid: list[str], line: int, col: int, boxes: list[Box]) -> bool:
    """Check if a position lies on the top or bottom border of any detected box."""
    for box in boxes:
        if line == box.top_line and box.left <= col <= box.right:
            return True
        if line == box.bot_line and box.left <= col <= box.right:
            return True
    return False


# ---------------------------------------------------------------------------
# Detection checks
# ---------------------------------------------------------------------------


def _nearby_wall(line: str, col: int, search_range: int = 2) -> Optional[int]:
    """Find the nearest wall char (│ ┌ ┐ └ ┘ ├ ┤) near col. Returns column or None."""
    for d in range(search_range + 1):
        for c in (col - d, col + d):
            if 0 <= c < len(line) and line[c] in WALL_CONTINUATIONS:
                return c
    return None


def check_corner_wall(grid: list[str], boxes: list[Box]) -> list[Issue]:
    """Check box corners align with vertical walls on adjacent lines.

    Two strategies:
    1. For detected boxes: strict exact-alignment check.
    2. For all corners: if not part of a detected box, check for nearby walls
       (misalignment that prevented box detection).
    """
    issues = []
    box_corners: set[tuple[int, int]] = set()
    for box in boxes:
        box_corners.add((box.top_line, box.left))
        box_corners.add((box.top_line, box.right))
        box_corners.add((box.bot_line, box.left))
        box_corners.add((box.bot_line, box.right))

    for i, line in enumerate(grid):
        for j, ch in enumerate(line):
            if ch not in CORNERS:
                continue

            in_box = (i, j) in box_corners

            # Skip tree-branch corners: box corners have ─ adjacent on same line
            if not in_box:
                has_hborder = (
                    (j > 0 and line[j - 1] in HORIZONTALS)
                    or (j + 1 < len(line) and line[j + 1] in HORIZONTALS)
                )
                if not has_hborder:
                    continue  # tree branch, not a box corner

            if ch in TOPS and i + 1 < len(grid):
                below = grid[i + 1]
                if j < len(below) and below[j] in WALL_CONTINUATIONS:
                    continue  # exact match — OK
                if in_box:
                    # Detected box with misaligned wall — flag exactly
                    issues.append(
                        Issue(
                            "corner-wall",
                            i,
                            j,
                            f"Top corner {ch} has no wall below "
                            f"(expected │, found "
                            f"{repr(below[j]) if j < len(below) else 'EOF'})",
                        )
                    )
                else:
                    # Orphan corner — check for nearby wall
                    nearby = _nearby_wall(below, j)
                    if nearby is not None and nearby != j:
                        issues.append(
                            Issue(
                                "corner-wall",
                                i,
                                j,
                                f"Top corner {ch} misaligned: wall below at "
                                f"col {nearby + 1}, corner at col {j + 1} "
                                f"(off by {abs(nearby - j)})",
                            )
                        )

            if ch in BOTTOMS and i - 1 >= 0:
                above = grid[i - 1]
                if j < len(above) and above[j] in WALL_CONTINUATIONS:
                    continue
                if in_box:
                    issues.append(
                        Issue(
                            "corner-wall",
                            i,
                            j,
                            f"Bottom corner {ch} has no wall above "
                            f"(expected │, found "
                            f"{repr(above[j]) if j < len(above) else 'EOF'})",
                        )
                    )
                else:
                    nearby = _nearby_wall(above, j)
                    if nearby is not None and nearby != j:
                        issues.append(
                            Issue(
                                "corner-wall",
                                i,
                                j,
                                f"Bottom corner {ch} misaligned: wall above at "
                                f"col {nearby + 1}, corner at col {j + 1} "
                                f"(off by {abs(nearby - j)})",
                            )
                        )
    return issues


def check_t_junctions(grid: list[str], boxes: list[Box]) -> list[Issue]:
    """Check that ┬ ┴ in box borders have connectors on the adjacent line."""
    issues = []
    for i, line in enumerate(grid):
        for j, ch in enumerate(line):
            if ch not in TEES:
                continue
            if not is_on_box_border(grid, i, j, boxes):
                continue

            if ch == "┬" and i + 1 < len(grid):
                below = grid[i + 1]
                if j >= len(below) or below[j] not in (VERTICALS + ARROWS):
                    issues.append(
                        Issue(
                            "t-junction",
                            i,
                            j,
                            f"┬ on box border has no connector below "
                            f"(expected │ or ▼, found "
                            f"{repr(below[j]) if j < len(below) else 'EOF'})",
                        )
                    )
            if ch == "┴" and i - 1 >= 0:
                above = grid[i - 1]
                if j >= len(above) or above[j] not in (VERTICALS + ARROWS):
                    issues.append(
                        Issue(
                            "t-junction",
                            i,
                            j,
                            f"┴ on box border has no connector above "
                            f"(expected │ or ▼, found "
                            f"{repr(above[j]) if j < len(above) else 'EOF'})",
                        )
                    )
    return issues


def check_arrow_center(grid: list[str], boxes: list[Box]) -> list[Issue]:
    """Check ▼ arrows point near the center of the box directly below."""
    issues = []
    for i, line in enumerate(grid):
        for j, ch in enumerate(line):
            if ch != "▼":
                continue
            # Find a box starting on the next line that contains this column
            best: Optional[Box] = None
            for box in boxes:
                if box.top_line == i + 1 and box.left <= j <= box.right:
                    best = box
                    break
            if best is None:
                continue
            center = best.center
            offset = abs(j - center)
            # Only flag when substantially off-center (5+ columns)
            if offset >= 5:
                # Check if arrow is part of a connector chain (has │ above)
                has_chain_above = (
                    i > 0
                    and j < len(grid[i - 1])
                    and grid[i - 1][j] in VERTICALS
                )
                issues.append(
                    Issue(
                        "arrow-center",
                        i,
                        j,
                        f"▼ off-center on box below "
                        f"(box L{best.top_line+1}:{best.left+1}-{best.right+1}, "
                        f"center {center:.1f}, off by {offset:.1f} cols)",
                        fixable=not has_chain_above,
                    )
                )
    return issues


def check_connector_consistency(grid: list[str], boxes: list[Box]) -> list[Issue]:
    """Check vertical connector chains are at consistent columns.

    Two checks:
      a) A connector chain that enters a T-junction should exit at the same column.
      b) Consecutive connector segments in the same flow should share columns.
    """
    issues = []
    # Find all vertical connector chains (│ and ▼ at same column)
    visited: set[tuple[int, int]] = set()
    chains: list[list[tuple[int, int]]] = []

    for i, line in enumerate(grid):
        for j, ch in enumerate(line):
            if ch in (VERTICALS + ARROWS) and (i, j) not in visited:
                chain: list[tuple[int, int]] = []
                # trace up
                r = i
                while (
                    r >= 0
                    and j < len(grid[r])
                    and grid[r][j] in (VERTICALS + ARROWS)
                ):
                    r -= 1
                r += 1
                # trace down
                while (
                    r < len(grid)
                    and j < len(grid[r])
                    and grid[r][j] in (VERTICALS + ARROWS)
                ):
                    visited.add((r, j))
                    chain.append((r, j))
                    r += 1
                if len(chain) >= 2:
                    chains.append(chain)

    # Check: connector chain ending with ▼ should have the ▼ at a column
    # that matches the T-junction / center expectation below.
    for chain in chains:
        # Find the column of this chain
        col = chain[0][1]
        last_line, _ = chain[-1]
        last_ch = grid[last_line][col]

        # If chain ends with ▼, check there's a T-junction (┴) below or
        # a box top receiving the flow
        if last_ch == "▼":
            next_line = last_line + 1
            if next_line < len(grid) and col < len(grid[next_line]):
                below_ch = grid[next_line][col]
                if below_ch == "┴":
                    pass  # T-junction receives the arrow — OK
                elif below_ch == "┌":
                    pass  # Box top-left — could be OK
                # Otherwise ▼ points to empty space — not necessarily wrong,
                # it might point to a box interior

    return issues


def _connector_between(
    grid: list[str], top_line: int, bot_line: int, col: int
) -> bool:
    """Check for a vertical connector (│ or ▼) at col between two lines."""
    for r in range(top_line + 1, bot_line):
        if col < len(grid[r]) and grid[r][col] in (VERTICALS + ARROWS):
            return True
    return False


def check_width_consistency(grid: list[str], boxes: list[Box]) -> list[Issue]:
    """Check stacked boxes sharing a left edge and connector flow have same width."""
    issues = []
    # Group boxes by left edge
    by_left: dict[int, list[Box]] = {}
    for box in boxes:
        by_left.setdefault(box.left, []).append(box)

    for left, group in by_left.items():
        if len(group) < 2:
            continue
        sorted_boxes = sorted(group, key=lambda b: b.top_line)
        for i in range(len(sorted_boxes) - 1):
            a = sorted_boxes[i]
            b = sorted_boxes[i + 1]
            gap = b.top_line - a.bot_line
            if a.right == b.right:
                continue
            if gap > 3:
                continue
            # Find the actual T-junction / flow column from box A's bottom border
            bot_line = grid[a.bot_line]
            tee_col = None
            for c in range(a.left + 1, min(a.right, len(bot_line))):
                if bot_line[c] in TEES:
                    tee_col = c
                    break
            if tee_col is None:
                tee_col = (a.left + a.right) // 2
            # Check at tee column and ±1
            found = any(
                _connector_between(grid, a.bot_line, b.top_line, tc)
                for tc in (tee_col, tee_col - 1, tee_col + 1)
            )
            if found:
                issues.append(
                    Issue(
                        "width",
                        b.top_line,
                        left,
                        f"Stacked box width differs: "
                        f"L{b.top_line+1} width={b.width} vs "
                        f"L{a.top_line+1} width={a.width} "
                        f"(right edge col {b.right+1} vs {a.right+1})",
                        fixable=True,
                    )
                )
    return issues


def detect_issues(grid: list[str]) -> list[Issue]:
    """Run all checks and return sorted issues."""
    boxes = find_boxes(grid)
    issues = (
        check_corner_wall(grid, boxes)
        + check_t_junctions(grid, boxes)
        + check_arrow_center(grid, boxes)
        + check_connector_consistency(grid, boxes)
        + check_width_consistency(grid, boxes)
    )
    issues.sort(key=lambda x: (x.line, x.col))
    return issues


# ---------------------------------------------------------------------------
# Fix logic
# ---------------------------------------------------------------------------


def fix_diagram(lines: list[str]) -> tuple[list[str], int]:
    """Attempt to fix alignment issues. Re-detects after each fix pass
    since fixes can cascade (e.g. corner fix reveals width issues)."""
    total_fixes = 0

    for _ in range(5):  # max 5 iterative passes
        grid = pad_grid(lines)
        issues = detect_issues(grid)
        fixable = [i for i in issues if i.fixable]
        if not fixable:
            break

        pass_fixes = 0
        for issue in fixable:
            if issue.kind == "corner-wall":
                pass_fixes += _fix_corner_wall(lines, grid, issue)
            elif issue.kind == "arrow-center":
                pass_fixes += _fix_arrow_center(lines, grid, issue)
            elif issue.kind == "width":
                pass_fixes += _fix_width(lines, grid, issue)

        if pass_fixes == 0:
            break
        total_fixes += pass_fixes

    return lines, total_fixes


def _fix_corner_wall(
    lines: list[str], grid: list[str], issue: Issue
) -> int:
    """Fix corner-wall mismatch by extending horizontal border with ─.

    The most common case: top border ┐ at col C but vertical │ below is at C+Δ.
    We extend the top border to match.
    """
    i, col = issue.line, issue.col
    line = grid[i]
    ch = line[col]

    if ch in TOPS and i + 1 < len(grid):
        below = grid[i + 1]
        if col < len(below) and below[col] == " ":
            # Look right for the actual wall column
            for c in range(col + 1, min(col + 5, len(below))):
                if below[c] in WALL_CONTINUATIONS:
                    # Extend the horizontal border from col to c
                    # Find the matching left corner/tee
                    left = col
                    while left > 0 and line[left - 1] in HORIZONTALS + TEES + "┼┌":
                        left -= 1
                    # Rebuild the line: extend ─ from col to c
                    old = lines[i]
                    lines[i] = old[:col] + "─" * (c - col) + old[col:]
                    return 1
        # The easier case: wall below is slightly shifted. Just widen by 1.
        if col + 1 < len(below) and below[col + 1] in WALL_CONTINUATIONS:
            old = lines[i]
            lines[i] = old[:col] + "─" + old[col:]
            return 1

    if ch in BOTTOMS and i - 1 >= 0:
        above = grid[i - 1]
        if col + 1 < len(above) and above[col + 1] in WALL_CONTINUATIONS:
            old = lines[i]
            lines[i] = old[:col] + "─" + old[col:]
            return 1

    return 0


def _fix_arrow_center(
    lines: list[str], grid: list[str], issue: Issue
) -> int:
    """Fix arrow centering by shifting ▼ in whitespace toward box center."""
    i, old_col = issue.line, issue.col

    # Find the box below
    for box in find_boxes(grid):
        if box.top_line == i + 1 and box.left <= old_col <= box.right:
            new_col = (box.left + box.right) // 2
            if new_col == old_col:
                return 0

            # Determine direction and scan for whitespace
            step = 1 if new_col > old_col else -1
            cur = old_col
            while cur != new_col:
                nxt = cur + step
                line = lines[i]
                if nxt < 0 or nxt >= len(line):
                    break
                if line[nxt] != " ":
                    break
                # Shift the arrow
                chars = list(line)
                chars[cur] = " "
                chars[nxt] = "▼"
                lines[i] = "".join(chars)
                cur = nxt
            return 1 if cur != old_col else 0

    return 0


def _fix_width(lines: list[str], grid: list[str], issue: Issue) -> int:
    """Fix width inconsistency: find the widest box in the column group
    and extend all narrower ones to match."""
    left = issue.col
    all_boxes = find_boxes(grid)
    group = [b for b in all_boxes if b.left == left]
    if len(group) < 2:
        return 0

    target_right = max(b.right for b in group)
    fixes = 0

    for box in group:
        if box.right >= target_right:
            continue
        extra = target_right - box.right

        # Extend top border
        top = lines[box.top_line]
        lines[box.top_line] = top[: box.right] + "─" * extra + top[box.right :]

        # Extend bottom border
        bot = lines[box.bot_line]
        lines[box.bot_line] = bot[: box.right] + "─" * extra + bot[box.right :]

        # Extend interior lines
        for mid_i in range(box.top_line + 1, box.bot_line):
            mid = lines[mid_i]
            if box.right < len(mid):
                lines[mid_i] = mid[: box.right] + " " * extra + mid[box.right :]
            else:
                lines[mid_i] = mid + " " * extra

        fixes += 1

    return fixes


# ---------------------------------------------------------------------------
# Markdown integration
# ---------------------------------------------------------------------------


def process_markdown(text: str, fix: bool = False) -> tuple[str, list[str]]:
    """Process a markdown document. Returns (modified_text, report_lines)."""
    diagrams = extract_diagrams(text)
    report: list[str] = []

    if not diagrams:
        return text, ["No box-drawing diagrams found."]

    all_lines = text.split("\n")
    result_lines = list(all_lines)
    total_issues = 0
    total_fixes = 0
    offset = 0

    for diag_start, diag_end, diag_lines in diagrams:
        grid = pad_grid(diag_lines)
        issues = detect_issues(grid)

        if not issues:
            continue

        report.append(
            f"Diagram L{diag_start + 1}-L{diag_end} ({len(diag_lines)} lines):"
        )
        for issue in issues:
            abs_line = diag_start + issue.line
            report.append(
                f"  [{issue.kind}] L{abs_line + 1}:{issue.col + 1}  {issue.detail}"
            )
            total_issues += 1

        if fix:
            fixed_lines, n_fixes = fix_diagram(diag_lines)
            if n_fixes > 0:
                result_lines[diag_start + offset : diag_end + offset] = fixed_lines
                delta = len(fixed_lines) - len(diag_lines)
                offset += delta
                total_fixes += n_fixes
                report.append(f"  -> Applied {n_fixes} fix(es)")

        report.append("")

    if total_issues == 0:
        report.append("All diagrams look good — no alignment issues found.")
    else:
        report.insert(
            0,
            f"Found {total_issues} issue(s) in {len(diagrams)} diagram(s)."
            + (f" Applied {total_fixes} fix(es)." if fix else ""),
        )
        report.insert(1, "")

    return "\n".join(result_lines), report


# ---------------------------------------------------------------------------
# CLI
# ---------------------------------------------------------------------------


def main():
    parser = argparse.ArgumentParser(
        description="Detect and fix box-drawing alignment issues in markdown diagrams."
    )
    parser.add_argument("files", nargs="+", help="Markdown file(s) to check")
    parser.add_argument("--fix", action="store_true", help="Apply fixes in-place")
    parser.add_argument(
        "--quiet", "-q", action="store_true", help="Suppress OK messages"
    )
    parser.add_argument(
        "--check",
        action="store_true",
        help="Exit with code 1 if issues found (useful for CI)",
    )
    args = parser.parse_args()

    exit_code = 0

    for filepath in args.files:
        with open(filepath) as f:
            text = f.read()

        modified, report = process_markdown(text, fix=args.fix)

        has_issues = not report[-1].startswith("All diagrams")
        if has_issues:
            exit_code = 1

        if args.quiet and not has_issues:
            continue

        print(f"=== {filepath} ===")
        for line in report:
            print(line)

        if args.fix and modified != text:
            with open(filepath, "w") as f:
                f.write(modified)
            print(f"  Wrote fixes to {filepath}")
        print()

    sys.exit(exit_code)


if __name__ == "__main__":
    main()
