# box-align

Detect and fix box-drawing alignment issues in markdown ASCII-art diagrams.

## What it checks

1. **Corner-to-wall**: Box corners (┌┐└┘) must align with vertical walls (│) on adjacent lines
2. **T-junction**: Tees (┬┴) must have │ or ▼ on the adjacent line at the same column
3. **Arrow centering**: ▼ should point near the center of the box below (within 5 cols)
4. **Connector consistency**: Vertical │ ▼ chains should be at consistent columns
5. **Width consistency**: Stacked boxes sharing a left edge and connector flow should have matching widths

## Usage

```bash
# Check for issues (exit code 1 if found)
python3 box_align.py file.md

# Check multiple files
python3 box_align.py *.md

# Auto-fix issues in-place
python3 box_align.py --fix file.md

# CI mode: quiet output, exit code only
python3 box_align.py --check --quiet file.md
```

## How it works

The tool finds fenced code blocks containing box-drawing characters (┌┐└┘│─┬┴▼), detects enclosed boxes by matching ┌...┐ tops with └...┘ bottoms, then runs five alignment checks. The `--fix` mode applies corrections iteratively (up to 5 passes) since fixes can cascade.

## Limitations

- Only checks fenced code blocks (``` ```)
- Arrow-centering fixes skip arrows that are part of a connector chain (│ above)
- Width auto-fix extends narrower boxes to match the widest in the group
- Does not handle box-drawing in non-fenced content
- Tree-structure characters (├ ┤ └ in directory trees) are correctly ignored
