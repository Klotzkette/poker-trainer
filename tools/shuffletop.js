/* The first two cards off a freshly shuffled deck, very many times: only the two random draws that decide them. */
const E = require('../src/engine.js');
const N = +process.argv[2] || 300000000;
let pairs = 0, aces = 0, suited = 0; const c52 = new Float64Array(52), c51 = new Float64Array(51);
for (let i = 0; i < N; i++) {
  const j1 = E.randBelow(52), j2 = E.randBelow(51);
  c52[j1]++; c51[j2]++;
  // Fisher-Yates on [0..51]: position 51 takes card j1 (card 51 moves to position j1); position 50 then takes what lies at j2
  const a = j1, b = j2 === j1 ? 51 : (j2 === 50 && j1 !== 50 ? 50 : j2);
  if ((a >> 2) === (b >> 2)) { pairs++; if ((a >> 2) === 12) aces++; } else if ((a & 3) === (b & 3)) suited++;
}
const z = (k, p) => ((k / N - p) / Math.sqrt(p * (1 - p) / N)).toFixed(2), pct = x => (x * 100).toFixed(5) + ' %';
const chi = (arr) => { const e = N / arr.length; let s = 0; for (const c of arr) s += (c - e) ** 2 / e; return s.toFixed(1); };
console.log(`${N.toLocaleString('en')} deals: pair ${pct(pairs / N)} (fair ${pct(3 / 51)}, z ${z(pairs, 3 / 51)}) · two aces ${pct(aces / N)} (fair ${pct(6 / 1326)}, z ${z(aces, 6 / 1326)}) · suited ${pct(suited / N)} (fair ${pct(12 / 51)}, z ${z(suited, 12 / 51)})`);
console.log(`randBelow(52) chi-square ${chi(c52)} (fair about 51) · randBelow(51) chi-square ${chi(c51)} (fair about 50)`);
