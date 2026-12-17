/* The shuffle alone, many times: the top two cards of the deck as a two-card hand. Usage: node tools/shuffleraw.js [shuffles] */
const E = require('../src/engine.js');
const N = +process.argv[2] || 10000000;
let pairs = 0, aces = 0, suited = 0; const d0 = E.freshDeck(52), d = new Array(52);
for (let i = 0; i < N; i++) {
  for (let k = 0; k < 52; k++) d[k] = d0[k];
  E.fairShuffle(d);
  const a = d[51], b = d[50];
  if ((a >> 2) === (b >> 2)) { pairs++; if ((a >> 2) === 12) aces++; } else if ((a & 3) === (b & 3)) suited++;
}
const z = (k, p) => ((k / N - p) / Math.sqrt(p * (1 - p) / N)).toFixed(2), pct = x => (x * 100).toFixed(4) + ' %';
console.log(`${N.toLocaleString('en')} shuffles: pair ${pct(pairs / N)} (fair ${pct(3 / 51)}, z ${z(pairs, 3 / 51)}) · two aces ${pct(aces / N)} (fair ${pct(6 / 1326)}, z ${z(aces, 6 / 1326)}) · suited ${pct(suited / N)} (fair ${pct(12 / 51)}, z ${z(suited, 12 / 51)})`);
