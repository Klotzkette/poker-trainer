/* How fair is the deal? Plays the dealing part of a great many hands with the real game code (a new game without a seed,
   so the deck is shuffled from the browser's or Node's secure random numbers) and compares what comes out with a fair deck.
   Usage: node tools/shufflecheck.js [hands]   (default 2,000,000) */
const E = require('../src/engine.js');
const N = +process.argv[2] || 2000000, n = 6;
const g = E.createGame({ variant: 'holdem', n, sb: 10, bb: 20, buyin: 2000, heroName: 'T' });
let pairs = 0, aces = 0, suited = 0, conn = 0, flopPair = 0, flushDraw = 0;
const card = new Array(52).fill(0), hand = new Map(), seatHigh = new Array(n).fill(0), boardCard = new Array(52).fill(0);
let same = 0, prev = '';
for (let i = 0; i < N; i++) {
  E.startHand(g);
  const h = g.players[0].cards, a = h[0], b = h[1];
  if ((a >> 2) === (b >> 2)) { pairs++; if ((a >> 2) === 12) aces++; } else { if ((a & 3) === (b & 3)) suited++; if (Math.abs((a >> 2) - (b >> 2)) === 1) conn++; }
  card[a]++; card[b]++;
  const key = Math.max(a, b) * 52 + Math.min(a, b); hand.set(key, (hand.get(key) || 0) + 1);
  // who holds the highest card of the deal (ties: nobody)
  let best = -1, who = -1, tie = false;
  g.players.forEach((p, k) => { const m = Math.max(p.cards[0] >> 2, p.cards[1] >> 2); if (m > best) { best = m; who = k; tie = false; } else if (m === best) tie = true; });
  if (!tie) seatHigh[who]++;
  // the flop as it would come: the next three cards from the top of the deck
  const f = g.deck.slice(-3); for (const c of f) boardCard[c]++;
  if ((a >> 2) !== (b >> 2) && f.some(c => (c >> 2) === (a >> 2) || (c >> 2) === (b >> 2))) flopPair++;
  if ((a & 3) === (b & 3) && f.filter(c => (c & 3) === (a & 3)).length === 2) flushDraw++;
  const sig = g.deck.join(','); if (sig === prev) same++; prev = sig;
  for (const p of g.players) p.stack = 2000;
}
const z = (k, p, m) => ((k / m - p) / Math.sqrt(p * (1 - p) / m)).toFixed(2);
const pct = x => (x * 100).toFixed(3) + ' %';
const line = (what, k, p, m) => console.log(what.padEnd(46) + pct(k / m).padStart(10) + '   fair ' + pct(p).padStart(9) + '   z ' + z(k, p, m).padStart(6));
console.log(`${N.toLocaleString('en')} hands, ${n} players, Texas Hold'em. z is the distance from a fair deck in standard deviations; between -3 and 3 is ordinary.`);
line('pair in hand', pairs, 3 / 51, N);
line('two aces in hand (once in 221 hands)', aces, 6 / 1326, N);
line('two cards of one suit (no pair)', suited, 12 / 51, N);
line('neighbouring ranks (no pair)', conn, 2 * 12 * 16 / 2652 * 1, N);
const unp = N - pairs;
line('unpaired hand pairs up on the flop', flopPair, 1 - (44 * 43 * 42) / (50 * 49 * 48), unp);
const sn = [...hand.entries()].filter(([k]) => ((k / 52 | 0) & 3) === ((k % 52) & 3) && ((k / 52 | 0) >> 2) !== ((k % 52) >> 2)).reduce((s, [, v]) => s + v, 0);
line('suited hand flops a flush draw', flushDraw, (11 * 10 / 2) * 39 / (50 * 49 * 48 / 6), sn);
const chi = (arr, exp) => arr.reduce((s, c) => s + (c - exp) ** 2 / exp, 0);
let chiHands = 0; const expH = N / 1326; for (let x = 0; x < 52; x++) for (let y = 0; y < x; y++) chiHands += ((hand.get(x * 52 + y) || 0) - expH) ** 2 / expH;
console.log('each of the 52 cards in your hand: chi-square'.padEnd(52) + chi(card, N / 26).toFixed(1).padStart(8) + '   fair about 51 (ordinary: 25 to 85)');
console.log('each of the 1326 two-card hands: chi-square'.padEnd(52) + chiHands.toFixed(0).padStart(8) + '   fair about 1325 (ordinary: 1170 to 1490)');
console.log('each of the 52 cards on the flop: chi-square'.padEnd(52) + chi(boardCard, N * 3 / 52).toFixed(1).padStart(8) + '   fair about 51');
const sh = seatHigh.reduce((a, b) => a + b, 0);
console.log('highest card of the deal, by seat: ' + seatHigh.map(x => (x / sh * 100).toFixed(2) + ' %').join('  ') + '   fair ' + (100 / n).toFixed(2) + ' % each');
console.log('the same deck twice in a row: ' + same);
