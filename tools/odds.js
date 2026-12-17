// Exact numbers for the hands-and-odds catalogue and the ranking charts. node tools/odds.js > tools/odds.json
const E = require('../src/engine.js');
const out = {}, t0 = Date.now(), note = m => process.stderr.write(m + ' (' + ((Date.now() - t0) / 1000).toFixed(1) + ' s)\n');

// ---- A. how often each kind of hand is the best one with 5, 6 and 7 cards of 52 (royal flush counted apart at index 9)
function countCats(n, lo, short) {
  const cnt = new Array(10).fill(0), h = new Array(n), key = short ? 'short' : 'holdem';
  const rec = (start, depth) => {
    if (depth === n) { const s = E.evalCards(h, short), c = E.catId(key, s); cnt[c === 8 && ((s >> 16) & 15) === 12 ? 9 : c]++; return; }
    for (let c = start; c <= 52 - (n - depth); c++) { h[depth] = c; rec(c + 1, depth + 1); }
  };
  rec(lo, 0); return cnt;
}
out.n5 = countCats(5, 0, false); note('5 cards');
out.n6 = countCats(6, 0, false); note('6 cards');
out.short7 = countCats(7, 16, true); note('7 of 36 cards');
out.short5 = countCats(5, 16, true);

// ---- C. Hold'em with your two cards apart from the board: 169 kinds of starting hand, every board
const classes = [];
for (let a = 12; a >= 0; a--) for (let b = a; b >= 0; b--) {
  if (a === b) classes.push({ h: [a * 4, a * 4 + 1], w: 6 });
  else { classes.push({ h: [a * 4, b * 4], w: 4 }); classes.push({ h: [a * 4, b * 4 + 1], w: 12 }); }
}
const sh = m => { for (let hi = 12; hi >= 4; hi--) if (((m >> (hi - 4)) & 31) === 31) return hi; return (m & 0x100F) === 0x100F ? 3 : -1; };
const drawRanks = m => { let d = 0; for (let r = 0; r < 13; r++) if (!(m & (1 << r)) && sh(m | (1 << r)) >= 0) d |= 1 << r; return d; };
const bits = x => { let n = 0; while (x) { x &= x - 1; n++; } return n; };
const run4 = m => { for (let r = 0; r <= 8; r++) if (((m >> r) & 15) === 15) return true; return false; };
const KEYS = ['overpair', 'toppair', 'set', 'trips', 'flushdraw', 'backdoor', 'oesd', 'dgut', 'gutshot', 'overcards', 'combo', 'anydraw8', 'pairHole'];
function stage(nb, madeOnly) {
  const tot = {}; for (const k of KEYS) tot[k] = 0; let N = 0;
  const all = new Array(2 + nb);
  for (const cl of classes) {
    const h0 = cl.h[0], h1 = cl.h[1], r0 = h0 >> 2, r1 = h1 >> 2, pocket = r0 === r1, rest = [];
    for (let c = 0; c < 52; c++) if (c !== h0 && c !== h1) rest.push(c);
    all[0] = h0; all[1] = h1;
    const loc = {}; for (const k of KEYS) loc[k] = 0; let n = 0;
    const visit = () => {
      n++;
      const s = E.evalCards(all), cat = s >> 20, top = (s >> 16) & 15;
      let maxB = 0, mB = 0, m = (1 << r0) | (1 << r1); const sc = [0, 0, 0, 0];
      for (let i = 2; i < all.length; i++) { const c = all[i], r = c >> 2; if (r > maxB) maxB = r; mB |= 1 << r; m |= 1 << r; sc[c & 3]++; }
      if (cat === 1) { if (pocket && r0 > maxB) loc.overpair++; else if (!pocket && top === maxB && (r0 === maxB || r1 === maxB)) loc.toppair++; }
      if (cat === 3) { if (pocket && top === r0) loc.set++; else if (!pocket && (r0 === top || r1 === top)) loc.trips++; }
      if (!pocket && (mB & ((1 << r0) | (1 << r1)))) loc.pairHole++;
      if (madeOnly) return;
      sc[h0 & 3]++; sc[h1 & 3]++;
      const mx = Math.max(sc[0], sc[1], sc[2], sc[3]);
      let fd = false;
      if (mx === 4) { const s4 = sc.indexOf(4); if ((h0 & 3) === s4 || (h1 & 3) === s4) { fd = true; loc.flushdraw++; } }
      else if (mx === 3 && nb === 3) { let ok = false; for (let q = 0; q < 4; q++) if (sc[q] === 3 && ((h0 & 3) === q || (h1 & 3) === q)) ok = true; if (ok) loc.backdoor++; }
      let nd = 0;
      if (sh(m) < 0) { const d = drawRanks(m), dB = nb >= 4 ? drawRanks(mB) : 0; if (d & ~dB) { nd = bits(d); if (nd >= 2) { if (run4(m)) loc.oesd++; else loc.dgut++; loc.anydraw8++; } else loc.gutshot++; } }
      if (cat === 0 && Math.min(r0, r1) > maxB) loc.overcards++;
      if (fd && nd >= 2) loc.combo++;
    };
    const rec = (start, depth) => { if (depth === nb) { visit(); return; } for (let i = start; i <= rest.length - (nb - depth); i++) { all[2 + depth] = rest[i]; rec(i + 1, depth + 1); } };
    rec(0, 0);
    for (const k of KEYS) tot[k] += loc[k] * cl.w; N += n * cl.w;
  }
  const res = { N }; for (const k of KEYS) res[k] = tot[k] / N; return res;
}
out.flop = stage(3, false); note('flop');
out.turn = stage(4, false); note('turn');
out.river = stage(5, true); note('river');
// what a kind of starting hand turns into on the flop
out.start = { pocketpair: 78 / 1326, suited: 312 / 1326, connectors: 208 / 1326, suitedconn: 52 / 1326, broadway: 190 / 1326, premium: 34 / 1326, weakace: 128 / 1326, anyace: 198 / 1326 };
const C = (n, k) => { let r = 1; for (let i = 0; i < k; i++) r = r * (n - i) / (i + 1); return r; };
out.cond = { setOnFlop: 1 - C(48, 3) / C(50, 3), flushDrawOnFlopSuited: C(11, 2) * 39 / C(50, 3), flushOnFlopSuited: C(11, 3) / C(50, 3), pairOnFlopUnpaired: 1 - C(44, 3) / C(50, 3), backdoorFlush: 10 / 47 * 9 / 46, setToBoat: 1 - 40 / 47 * 36 / 46 };
process.stdout.write(JSON.stringify(out, null, 1));
note('done');
