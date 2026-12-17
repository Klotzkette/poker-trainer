/* Checks of the music writer (no sound needed): every piece is well-formed, stays in tune with its chords, and no two are alike. */
const { MUSIC } = require('../src/music.js');
const assert = require('assert');
const t0 = Date.now();
const names = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B'];
// every rhythm cell has the length of its bar
for (const [k, S] of Object.entries(MUSIC.STYLES)) {
  for (const c of S.cells.concat(S.cad)) assert.strictEqual(c.length, S.bpb * 2, `${k}: cell ${c}`);
  for (const p of S.leads.concat(S.comps, S.basses)) assert(MUSIC.PATCH[p], `${k}: instrument ${p}`);
}
const stats = {};
let pieces = 0, notes = 0;
const tunesSeen = new Set();
for (const style of MUSIC.STYLE_KEYS) {
  const st = stats[style] = { dur: [], bpm: new Set(), keys: new Set(), forms: new Set(), leads: new Set(), strongOk: 0, strongAll: 0, inScale: 0, leadAll: 0, density: [] };
  for (let seed = 1; seed <= 300; seed++) {
    const sg = MUSIC.compose(seed * 7919 + style.length, style); pieces++;
    assert.strictEqual(sg.name, style);
    assert(sg.dur >= 48 && sg.dur <= 112, `${style} ${seed}: ${sg.dur.toFixed(1)} s`);
    st.dur.push(sg.dur); st.bpm.add(sg.bpm); st.keys.add(sg.key); st.forms.add(sg.form); st.leads.add(sg.patches.lead);
    let prevT = -1; const S = MUSIC.STYLES[style], [lo, hi] = S.range;
    const leadLine = [];
    for (const e of sg.ev) {
      assert(e.t >= prevT, 'events in order'); prevT = e.t;
      assert(e.t >= 0 && e.t < sg.steps && e.v > 0 && e.v <= 1, `${style} ${seed}: event ${JSON.stringify(e)}`);
      if (e.g === 'dr') { assert(typeof e.n === 'string'); continue; }
      assert(e.d > 0 && e.t + e.d <= sg.steps + 0.01, 'note length');
      assert(MUSIC.PATCH[e.p], 'instrument ' + e.p);
      const list = typeof e.n === 'number' ? [e.n] : e.n;
      for (const n of list) {
        assert(Number.isInteger(n), 'whole pitch');
        if (e.g === 'bs') assert(n >= 31 && n <= 62, `${style} ${seed}: bass ${n}`);
        else if (e.g === 'cp') assert(n >= 52 && n <= 73, `${style} ${seed}: chord note ${n}`);
        else assert(n >= lo - 17 && n <= hi + 17, `${style} ${seed}: lead ${n}`);
      }
      notes++;
      // harmony: where does the note stand against the chord of its bar?
      const bar = Math.floor(e.t / sg.SB), stp = e.t - bar * sg.SB, chs = sg.grid[bar];
      let ch = chs.length === 1 ? chs[0] : sg.SB === 6 ? chs[stp < 4 ? 0 : 1] : chs[Math.min(chs.length - 1, Math.floor(stp * chs.length / sg.SB))];
      if (S.antic && Math.floor(stp) === sg.SB - 1 && sg.grid[bar + 1] && e.g !== 'bs') ch = sg.grid[bar + 1][0];
      if (e.g === 'cp' && bar < sg.grid.length - 1 && !(S.antic && Math.floor(stp) === sg.SB - 1)) {
        for (const n of list) { const rel = ((n - ch.pc) % 12 + 12) % 12; assert(ch.t.includes(rel) || rel === 2 || rel === 1, `${style} ${seed}: chord note ${n} against ${names[ch.pc]}${ch.q} in bar ${bar}`); }
      }
      if (e.g === 'ld' && typeof e.n === 'number' && bar < sg.grid.length - 1) {
        const rel = ((e.n - ch.pc) % 12 + 12) % 12, tone = ch.t.includes(rel), blues = S.blues && [0, 3, 5, 6, 7, 10].includes(((e.n - sg.key) % 12 + 12) % 12);
        st.leadAll++; if (tone || ch.w.includes(rel) || blues) st.inScale++;
        if (e.d >= 1.8 || stp % 4 === 0) { st.strongAll++; if (tone) st.strongOk++; }
        if (bar >= sg.intro) leadLine.push(e.n);
      }
    }
    const lead = sg.ev.filter(e => e.g === 'ld').length, bs = sg.ev.filter(e => e.g === 'bs').length;
    assert(lead > sg.bars * 1.2 && bs >= sg.bars, `${style} ${seed}: thin (${lead} lead notes, ${bs} bass notes in ${sg.bars} bars)`);
    st.density.push(lead / sg.dur);
    tunesSeen.add(style + ':' + leadLine.slice(0, 24).join(','));
    // the same seed writes the same piece again
    if (seed === 1) assert.deepStrictEqual(MUSIC.compose(seed * 7919 + style.length, style).ev, sg.ev);
    // swing: off-beats come late, and never after the next beat
    for (let s = 0; s < 16; s++) assert(MUSIC.toSec(sg, s + 1) > MUSIC.toSec(sg, s));
  }
  const avg = a => a.reduce((x, y) => x + y, 0) / a.length;
  assert(st.inScale / st.leadAll > 0.995, `${style}: lead notes outside chord and passing notes: ${(100 - st.inScale / st.leadAll * 100).toFixed(2)} %`);
  assert(st.strongOk / st.strongAll > 0.9, `${style}: long and accented notes on chord notes only ${(st.strongOk / st.strongAll * 100).toFixed(1)} %`);
  assert(st.keys.size === 12 && st.bpm.size >= 12, `${style}: variety of keys ${st.keys.size} and tempi ${st.bpm.size}`);
  console.log(style.padEnd(7) + ` ${Math.min(...st.dur).toFixed(0)}-${Math.max(...st.dur).toFixed(0)} s (avg ${avg(st.dur).toFixed(0)}), ${st.bpm.size} tempi, forms ${[...st.forms].join('/')}, leads ${[...st.leads].join('/')}, ` +
    `long notes on chord notes ${(st.strongOk / st.strongAll * 100).toFixed(1)} %, in scale ${(st.inScale / st.leadAll * 100).toFixed(2)} %, ${avg(st.density).toFixed(1)} lead notes a second`);
}
assert(tunesSeen.size > pieces * 0.995, `tunes repeat: ${tunesSeen.size} different openings in ${pieces} pieces`);
// without a style, all seven come up
const drawn = new Set(); for (let s = 0; s < 200; s++) drawn.add(MUSIC.compose(s * 31 + 5).name); assert.strictEqual(drawn.size, 7);
console.log(`${pieces} pieces, ${notes} notes, ${tunesSeen.size} different tunes. ALL OK in ${((Date.now() - t0) / 1000).toFixed(1)} s`);
