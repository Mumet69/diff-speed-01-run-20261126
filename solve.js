// solve.js — fast drop-in for makefun-diff 1.0.0, written from the spec in
// competition.yaml / RULES.txt (never from the reference source).
//
// run(input) returns makefun-diff's patch of { old, new } as one JSON string.
// Lines: cut after every \n (\r is part of the line); a last line with no \n
// is a line too; lines are equal only when the same code units.
// Edit script: common prefix kept, then common suffix of what is left; between
// them Myers's greedy search from the first lines, furthest-reaching x on each
// diagonal, deletion winning a tie (jsdiff takes the insertion's), never past
// either text's end, no edge-diagonal pruning, every run of equal lines
// followed as far as it goes; first path to reach both ends is the script.
// Patch: header line, then hunks with up to 3 kept lines of context around
// each run of changes; runs at most 6 kept lines apart share a hunk; within a
// run deletions come before insertions; a line with no trailing newline is
// written with one and followed by a % line; identical texts are the header
// alone.
//
// Speed: lines are interned to integers once (Map), Myers runs on Int32Array
// with V snapshots per depth for the backtrack, patch is rendered via join.

export function run(input) {
  const oldText = input.old;
  const newText = input.new;

  // ---- split both texts into lines and intern them to integer ids ----
  const ids = new Map();
  let nextId = 1;
  const oldLines = [];
  const oldIds = [];
  let start = 0;
  const oLen = oldText.length;
  for (;;) {
    const nl = oldText.indexOf('\n', start);
    if (nl === -1) break;
    const line = oldText.slice(start, nl + 1);
    oldLines.push(line);
    let id = ids.get(line);
    if (id === undefined) { id = nextId++; ids.set(line, id); }
    oldIds.push(id);
    start = nl + 1;
  }
  if (start < oLen) {
    const line = oldText.slice(start);
    oldLines.push(line);
    let id = ids.get(line);
    if (id === undefined) { id = nextId++; ids.set(line, id); }
    oldIds.push(id);
  }
  const newLines = [];
  const newIds = [];
  start = 0;
  const nLen = newText.length;
  for (;;) {
    const nl = newText.indexOf('\n', start);
    if (nl === -1) break;
    const line = newText.slice(start, nl + 1);
    newLines.push(line);
    let id = ids.get(line);
    if (id === undefined) { id = nextId++; ids.set(line, id); }
    newIds.push(id);
    start = nl + 1;
  }
  if (start < nLen) {
    const line = newText.slice(start);
    newLines.push(line);
    let id = ids.get(line);
    if (id === undefined) { id = nextId++; ids.set(line, id); }
    newIds.push(id);
  }

  const n0 = oldIds.length;
  const m0 = newIds.length;

  // ---- common prefix, then common suffix of what is left ----
  const minLen = n0 < m0 ? n0 : m0;
  let pre = 0;
  while (pre < minLen && oldIds[pre] === newIds[pre]) pre++;
  let suf = 0;
  while (suf < minLen - pre && oldIds[n0 - 1 - suf] === newIds[m0 - 1 - suf]) suf++;
  const N = n0 - pre - suf;
  const M = m0 - pre - suf;

  // ---- Myers greedy search on the middle (interned ids as Int32Array) ----
  const a = Int32Array.from(oldIds.slice(pre, n0 - suf));
  const b = Int32Array.from(newIds.slice(pre, m0 - suf));
  // Myers forward pass (greedy, furthest x per diagonal).
  // V is indexed by k + off; snaps[d] holds the V row after depth d.
  // Slots with parity d-1 are untouched at depth d, so the in-place reads
  // below always see depth d-1 values. Edge diagonals are handled outside
  // the hot inner loop. Only k = N-M can reach both ends (x and y are
  // capped at N and M), so the finish test checks that diagonal only.
  const max = N + M;
  const off = max;
  const V = new Int32Array(2 * max + 1);
  const snaps = [];
  const targetK = N - M;
  let D = 0;
  outer: for (let d = 0; d <= max; d++) {
    { // k = -d: insertion only (d = 0: x = 0)
      const k = -d;
      let x = d === 0 ? 0 : V[off + k + 1];
      let y = x - k;
      while (x < N && y < M && a[x] === b[y]) { x++; y++; }
      V[off + k] = x;
      if (k === targetK && x >= N) { D = d; break outer; }
    }
    for (let k = -d + 2; k < d; k += 2) {
      const ins = V[off + k + 1];
      const del = V[off + k - 1] + 1;
      let x = del >= ins ? del : ins; // deletion wins ties
      let y = x - k;
      while (x < N && y < M && a[x] === b[y]) { x++; y++; }
      V[off + k] = x;
      if (k === targetK && x >= N) { D = d; break outer; }
    }
    if (d > 0) { // k = d: deletion only
      const k = d;
      let x = V[off + k - 1] + 1;
      let y = x - k;
      while (x < N && y < M && a[x] === b[y]) { x++; y++; }
      V[off + k] = x;
      if (k === targetK && x >= N) { D = d; break outer; }
    }
    snaps.push(V.slice(off - d, off + d + 1));
  }

  // ---- backtrack to the op list for the middle (0 keep, 1 delete, 2 insert) ----
  const ops = [];
  let x = N;
  let y = M;
  for (let d = D; d >= 1; d--) {
    const k = x - y;
    const snap = snaps[d - 1];
    const base = d - 1; // snap index of diagonal kk is kk + base
    let isDel;
    if (k === -d) isDel = false;
    else if (k === d) isDel = true;
    else isDel = snap[k - 1 + base] + 1 >= snap[k + 1 + base];
    let px;
    let py;
    if (isDel) {
      px = snap[k - 1 + base];
      py = px - (k - 1);
    } else {
      px = snap[k + 1 + base];
      py = px - (k + 1);
    }
    const sx = isDel ? px + 1 : px;
    for (let i = x - 1; i >= sx; i--) ops.push(0);
    ops.push(isDel ? 1 : 2);
    x = px;
    y = py;
  }
  for (let i = x - 1; i >= 0; i--) ops.push(0);
  ops.reverse();

  // ---- full op list: prefix keeps + middle ops + suffix keeps ----
  const full = new Array(pre + ops.length + suf);
  let fi = 0;
  for (let i = 0; i < pre; i++) full[fi++] = 0;
  for (let i = 0; i < ops.length; i++) full[fi++] = ops[i];
  for (let i = 0; i < suf; i++) full[fi++] = 0;
  const L = full.length;

  // ---- cumulative old/new line counts before each op position ----
  const oldCount = new Int32Array(L + 1);
  const newCount = new Int32Array(L + 1);
  for (let i = 0; i < L; i++) {
    const op = full[i];
    oldCount[i + 1] = oldCount[i] + (op !== 2 ? 1 : 0);
    newCount[i + 1] = newCount[i] + (op !== 1 ? 1 : 0);
  }

  // ---- change runs, merged into hunks (gap <= 6 kept lines shares a hunk) ----
  const hunks = [];
  let i = 0;
  let totalDel = 0;
  let totalIns = 0;
  while (i < L) {
    if (full[i] === 0) { i++; continue; }
    const rs = i;
    let del = 0;
    let ins = 0;
    while (i < L && full[i] !== 0) {
      if (full[i] === 1) del++;
      else ins++;
      i++;
    }
    totalDel += del;
    totalIns += ins;
    const run = { start: rs, end: i, del, ins };
    if (hunks.length > 0 && rs - hunks[hunks.length - 1].end <= 6) {
      const h = hunks[hunks.length - 1];
      h.runs.push(run);
      h.end = i;
    } else {
      hunks.push({ runs: [run], start: rs, end: i });
    }
  }

  // ---- render ----
  const out = [];
  out.push(`makefun-diff/1 old=${n0} new=${m0} hunks=${hunks.length} deleted=${totalDel} inserted=${totalIns}\n`);
  for (const h of hunks) {
    const hs = h.start - 3 > 0 ? h.start - 3 : 0;
    const he = h.end + 3 < L ? h.end + 3 : L;
    const os = oldCount[hs] + 1;
    const ol = oldCount[he] - oldCount[hs];
    const ns = newCount[hs] + 1;
    const nl = newCount[he] - newCount[hs];
    out.push(`@ ${os} ${ol} ${ns} ${nl}\n`);
    let oi = oldCount[hs];
    let ni = newCount[hs];
    let p = hs;
    while (p < he) {
      const op = full[p];
      if (op === 0) {
        const line = oldLines[oi++];
        ni++;
        if (line.charCodeAt(line.length - 1) !== 10) out.push('=', line, '\n%\n');
        else out.push('=', line);
        p++;
      } else {
        // a change run: deletions first, then insertions
        const dels = [];
        const inss = [];
        while (p < he && full[p] !== 0) {
          if (full[p] === 1) dels.push(oldLines[oi++]);
          else inss.push(newLines[ni++]);
          p++;
        }
        for (let j = 0; j < dels.length; j++) {
          const line = dels[j];
          if (line.charCodeAt(line.length - 1) !== 10) out.push('-', line, '\n%\n');
          else out.push('-', line);
        }
        for (let j = 0; j < inss.length; j++) {
          const line = inss[j];
          if (line.charCodeAt(line.length - 1) !== 10) out.push('+', line, '\n%\n');
          else out.push('+', line);
        }
      }
    }
  }
  return out.join('');
}
