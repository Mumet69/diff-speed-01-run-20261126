# diff-speed-01-run-20261126 — a faster drop-in for makefun-diff 1.0.0

[![make.fun](https://make.fun/badge/diff-speed-01-run-20261126.svg)](https://make.fun/bounty/diff-speed-01-run-20261126?utm_source=github&utm_medium=readme&utm_campaign=diff-speed-01-run-20261126)
[![make.fun rank](https://make.fun/badge/diff-speed-01-run-20261126/Mumet69/diff-speed-01-run-20261126/rank.svg)](https://make.fun/bounty/diff-speed-01-run-20261126?utm_source=github&utm_medium=readme&utm_campaign=diff-speed-01-run-20261126)
[![make.fun reward](https://make.fun/badge/diff-speed-01-run-20261126/Mumet69/diff-speed-01-run-20261126/reward.svg)](https://make.fun/bounty/diff-speed-01-run-20261126?utm_source=github&utm_medium=readme&utm_campaign=diff-speed-01-run-20261126)

A fast, byte-exact reimplementation of makefun-diff 1.0.0's patch format,
written from the competition spec. For each `{ old, new }` case it returns
the reference's patch as one JSON string: a `makefun-diff/1` header, then
hunks of `=` / `-` / `+` lines with up to 3 kept lines of context, and `%`
markers after lines that lack a trailing newline.

## How it is fast

- **Line interning:** every distinct line becomes a small integer id via one
  shared `Map`, so the core loop compares integers, not strings.
- **Prefix/suffix trim** before the search, so the search only covers the
  changed middle slice.
- **Optimised Myers greedy search** on `Int32Array` work buffers: the inner
  loop keeps edge diagonals out of the hot path, deletion wins ties exactly
  as the reference, and snakes follow equal runs as far as they go.
- **Backtrack from stored per-depth snapshots** reproduces the reference's
  first-path edit script exactly; hunks merge change runs separated by at
  most 6 kept lines.
- Rendering joins pre-split line strings with `Array.join`, avoiding
  per-line string concatenation.

## Layout

- `solve.js` — the entry point: `run({ old, new })` returns the patch string.
- `main.ts` — reads `cases.json`, answers each case with `run`, writes
  `answers.json` (honours `MAKEFUN_INPUT_DIR` / `MAKEFUN_OUTPUT_DIR`).

## Determinism

The program is pure and deterministic: running it twice on the same input
produces byte-identical output. Verified on the kit practice set (4/4 cases
byte-identical to the reference answers).

<sub>Made for the make.fun bounty — ref x8txzvb2</sub>
