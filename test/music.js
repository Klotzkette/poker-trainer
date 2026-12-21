/* Checks of the music writer (no sound needed): every piece is well-formed, stays in tune with its chords, and no two are alike.
   The saloon and Western pieces are checked for what makes them what they are: the stride of the left hand, crushed notes and
   tremolos, the riding figure with its hooves, the cowboy waltz in three. */
const { MUSIC } = require('../src/music.js');
const assert = require('assert');
const t0 = Date.now();
const names = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B'];
const STYLES10 = ['rag', 'saloon', 'gallop', 'prairie', 'swing', 'lounge', 'bossa', 'tango', 'boogie', 'waltz'];
assert.deepStrictEqual(MUSIC.STYLE_KEYS, STYLES10, 'the ten styles');
assert.deepStrictEqual(MUSIC.GROUPS.west, ['saloon', 'rag', 'gallop', 'prairie'], 'the Western group');
assert.deepStrictEqual(MUSIC.GROUP_KEYS, ['west']);
assert.deepStrictEqual(MUSIC.HOUSE, ['saloon', 'rag', 'boogie', 'prairie'], 'the house programme: four styles, each for the saloon piano alone');
// a name that is no style is not taken for one, also not a name that every object knows
for (const odd of ['constructor', 'toString', '__proto__', 'hasOwnProperty', 'west', '', undefined]) assert(STYLES10.includes(MUSIC.compose(5, odd).name), `compose with the style ${odd}`);
// every rhythm cell has the length of its bar, every instrument exists
for (const [k, S] of Object.entries(MUSIC.STYLES)) {
  for (const c of S.cells.concat(S.cad)) assert.strictEqual(c.length, S.bpb * 2, `${k}: cell ${c}`);
  for (const p of S.leads.concat(S.leads2 || [], S.comps, S.basses, S.soloBass ? [S.soloBass] : [])) assert(MUSIC.PATCH[p], `${k}: instrument ${p}`);
}
const PIANO = new Set(MUSIC.PIANOS.concat('epiano'));
const stats = {};
let pieces = 0, notes = 0, pianoLead = 0, pianoComp = 0;
const tunesSeen = new Set();
/* every style as it is written for a band (or, in the saloon, for the piano), and the four of the house programme once more for the saloon piano alone */
for (const [tag, style, opt] of MUSIC.STYLE_KEYS.map(k => ['', k, undefined]).concat(MUSIC.HOUSE.map(k => ['alone:', k, { piano: true }]))) {
  const st = stats[tag + style] = { rolls: 0, octs: 0, fills: 0, high: 0, dur: [], bpm: new Set(), keys: new Set(), forms: new Set(), leads: {}, strongOk: 0, strongAll: 0, inScale: 0, leadAll: 0, density: [], solo: 0, crush: 0, trem: 0, crushes: 0, leapN: 0, leapAll: 0, arp: 0, vels: new Set(), minor: 0 };
  for (let seed = 1; seed <= 300; seed++) {
    const sg = MUSIC.compose(seed * 7919 + style.length, style, opt); if (!tag) pieces++;
    if (tag) assert(sg.alone && sg.solo && sg.room === 'saloon' && Object.values(sg.patches).every(x => x === 'honky'), `${tag}${style} ${seed}: not the saloon piano alone: ${JSON.stringify(sg.patches)}`);
    else assert(!sg.alone && (sg.room === 'saloon') === (sg.solo && MUSIC.PIANOS.includes(sg.patches.lead)));
    assert.strictEqual(sg.name, style);
    assert(sg.dur >= 48 && sg.dur <= 112, `${style} ${seed}: ${sg.dur.toFixed(1)} s`);
    st.dur.push(sg.dur); st.bpm.add(sg.bpm); st.keys.add(sg.key); st.forms.add(sg.form); st.leads[sg.patches.lead] = (st.leads[sg.patches.lead] || 0) + 1;
    if (sg.solo) st.solo++; if (sg.minor) st.minor++;
    if (!tag) { if (PIANO.has(sg.patches.lead)) pianoLead++; if (PIANO.has(sg.patches.comp)) pianoComp++; }
    let prevT = -1; const S = MUSIC.STYLES[style], [lo, hi] = S.range;
    const leadLine = [], tune = [], perBar = Array.from({ length: sg.bars }, () => ({ bs: [], cp: [], dr: [] }));
    let crushHere = 0, tremHere = 0;
    sg.ev.forEach((e, idx) => {
      assert(e.t >= prevT, 'events in order'); prevT = e.t;
      assert(e.t >= 0 && e.t < sg.steps && e.v > 0 && e.v <= 1, `${style} ${seed}: event ${JSON.stringify(e)}`);
      const bar = Math.floor(e.t / sg.SB), stp = e.t - bar * sg.SB;
      if (e.g === 'dr') { assert(typeof e.n === 'string'); perBar[bar].dr.push(e.n + '@' + stp); return; }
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
      if (e.g === 'bs') perBar[bar].bs.push(stp); else if (e.g === 'cp') perBar[bar].cp.push(stp);
      if (e.o === 2) {      // a rolled chord: notes of the chord below a note of the tune, a quarter of a step apart, running up into it
        assert(e.g === 'ld' && typeof e.n === 'number' && e.p === 'honky' && Math.abs(e.d - .25) < 1e-9 && sg.solo, `${style} ${seed}: rolled note ${JSON.stringify(e)}`);
        const goal = sg.ev.find(x => x.g === 'ld' && !x.o && x.t > e.t && x.t - e.t <= .75 + 1e-9 && Math.abs((x.t * 4) % 2) < 1e-9 && x.n > e.n && x.n - e.n <= 12);
        assert(goal, `${style} ${seed}: a rolled chord that leads nowhere ${JSON.stringify(e)}`);
        const gb = Math.floor(goal.t / sg.SB), gs = goal.t - gb * sg.SB, gch = sg.grid[gb].length === 1 ? sg.grid[gb][0] : sg.SB === 6 ? sg.grid[gb][gs < 4 ? 0 : 1] : sg.grid[gb][Math.min(sg.grid[gb].length - 1, Math.floor(gs * sg.grid[gb].length / sg.SB))];
        assert(gch.t.includes(((e.n - gch.pc) % 12 + 12) % 12), `${style} ${seed}: a rolled note that is no note of the chord ${JSON.stringify(e)}`);
        st.rolls++; return;
      }
      if (e.o) {      // a crushed note: the key a semitone below a note of the tune, struck a quarter of a step before it, by the same piano
        assert(e.o === 1 && e.g === 'ld' && typeof e.n === 'number' && MUSIC.PIANOS.includes(e.p) && Math.abs(e.d - .25) < 1e-9, `${style} ${seed}: ornament ${JSON.stringify(e)}`);
        assert(sg.ev.some(x => x.g === 'ld' && !x.o && x.p === e.p && x.n === e.n + 1 && Math.abs(x.t - e.t - .25) < 1e-9), `${style} ${seed}: a crushed note without its note ${JSON.stringify(e)}`);
        crushHere++; st.crushes++; return;
      }
      // harmony: where does the note stand against the chord of its bar?
      const chs = sg.grid[bar];
      let ch = chs.length === 1 ? chs[0] : sg.SB === 6 ? chs[stp < 4 ? 0 : 1] : chs[Math.min(chs.length - 1, Math.floor(stp * chs.length / sg.SB))];
      if (S.antic && Math.floor(stp) === sg.SB - 1 && sg.grid[bar + 1] && e.g !== 'bs') ch = sg.grid[bar + 1][0];
      if (e.g === 'cp' && bar < sg.grid.length - 1 && !(S.antic && Math.floor(stp) === sg.SB - 1)) {
        for (const n of list) { const rel = ((n - ch.pc) % 12 + 12) % 12; assert(ch.t.includes(rel) || rel === 2 || rel === 1, `${style} ${seed}: chord note ${n} against ${names[ch.pc]}${ch.q} in bar ${bar}`); }
      }
      if (e.g === 'ld' && typeof e.n === 'number') st.vels.add(Math.round(e.v * 1000));
      if (e.g === 'ld' && typeof e.n === 'number' && bar < sg.grid.length - 1) {
        const rel = ((e.n - ch.pc) % 12 + 12) % 12, tone = ch.t.includes(rel), blues = S.blues && [0, 3, 5, 6, 7, 10].includes(((e.n - sg.key) % 12 + 12) % 12);
        st.leadAll++; if (tone || ch.w.includes(rel) || blues) st.inScale++;
        if (e.d >= 1.8 || stp % 4 === 0) { st.strongAll++; if (tone) st.strongOk++; }
        if (bar >= sg.intro) { leadLine.push(e.n); if (e.v >= .6) tune.push(e); }
        if (e.n >= 84) st.high++;
        // a tremolo: the same note and its octave (the lower one, or for the piano alone the upper one) in turn, in sixteenths
        const a = sg.ev[idx + 1], b2 = sg.ev[idx + 2];
        if (e.d === .5 && a && b2 && a.g === 'ld' && b2.g === 'ld' && (a.n === e.n - 12 || a.n === e.n + 12) && b2.n === e.n && Math.abs(a.t - e.t - .5) < 1e-9 && Math.abs(b2.t - e.t - 1) < 1e-9) tremHere++;
      }
    });
    if (crushHere) st.crush++; if (tremHere) st.trem++;
    for (let i = 1; i < tune.length; i++) if (tune[i].t > tune[i - 1].t && tune[i].p === tune[i - 1].p) { st.leapAll++; if (Math.abs(tune[i].n - tune[i - 1].n) >= 5 && Math.abs(tune[i].n - tune[i - 1].n) < 12) st.leapN++; }
    const lead = sg.ev.filter(e => e.g === 'ld').length, bs = sg.ev.filter(e => e.g === 'bs').length;
    assert(lead > sg.bars * 1.2 && bs >= sg.bars, `${style} ${seed}: thin (${lead} lead notes, ${bs} bass notes in ${sg.bars} bars)`);
    st.density.push(lead / sg.dur);
    if (!tag) tunesSeen.add(style + ':' + leadLine.slice(0, 24).join(','));
    { const at = new Map(); for (const e of sg.ev) if (e.g === 'ld' && !e.o && typeof e.n === 'number') { const k = e.t.toFixed(3); if (!at.has(k)) at.set(k, new Set()); at.get(k).add(e.n); } for (const set of at.values()) for (const n of set) if (set.has(n + 12)) st.octs++; }      // the tune in octaves
    const body = perBar.slice(0, sg.bars - 1);      // every bar but the last one, which is the ending
    // for the piano alone: no drums, and every note is the saloon piano's
    if (sg.solo) assert(!sg.ev.some(e => e.g === 'dr') && sg.patches.bass === 'honky' && sg.patches.comp === 'honky', `${style} ${seed}: a piece for the piano alone with ${JSON.stringify(sg.patches)}`);
    if (style === 'saloon' || style === 'rag') {      // the stride of the left hand: bass on one and three, the chord on two and four
      for (const [i, B] of body.entries()) assert(B.bs.includes(0) && B.bs.includes(4) && B.cp.includes(2) && B.cp.includes(6), `${style} ${seed}: no stride in bar ${i}: bass ${B.bs}, chords ${B.cp}`);
    }
    if (style === 'saloon') assert(sg.patches.lead === 'honky' && sg.patches.comp === 'honky', `saloon ${seed}: not the saloon piano`);
    if (style === 'gallop') {      // the riding figure: a step of the bass on every beat, and the hooves: a block on the beat, two lighter ones before the next
      for (const [i, B] of body.entries()) {
        assert([0, 2, 4, 6].every(x => B.bs.includes(x)), `gallop ${seed}: bass in bar ${i}: ${B.bs}`);
        assert([0, 2, 4, 6].every(x => B.dr.includes('block@' + x) && B.dr.includes('blockLo@' + (x + 1)) && B.dr.includes('blockLo@' + (x + 1.5))), `gallop ${seed}: hooves in bar ${i}: ${B.dr}`);
        assert([1, 1.5, 3, 3.5, 5, 5.5, 7, 7.5].every(x => B.cp.includes(x)), `gallop ${seed}: banjo or guitar in bar ${i}: ${B.cp}`);
      }
    }
    if (style === 'prairie') {
      assert(sg.SB === 6 && sg.bpm >= 102 && sg.bpm <= 128, `prairie ${seed}: ${sg.SB} steps, tempo ${sg.bpm}`);
      for (const [i, B] of body.entries()) assert(B.bs.includes(0) && B.cp.length >= 2, `prairie ${seed}: bar ${i}: bass ${B.bs}, chords ${B.cp}`);
    }
    // whistling sounds an octave above the written tune and stays where people whistle: about 500 to 1800 Hz
    { const w = sg.ev.filter(e => e.g === 'ld' && e.p === 'whistle').map(e => e.n); if (w.length) assert(Math.min(...w) >= 70 && Math.max(...w) <= 93, `${style} ${seed}: whistling from ${Math.min(...w)} to ${Math.max(...w)}`); }
    if (style === 'lounge' && body.slice(sg.intro).filter(B => B.cp.length >= 8).length > body.length * .6) st.arp++;
    // the same seed writes the same piece again
    if (seed === 1) assert.deepStrictEqual(MUSIC.compose(seed * 7919 + style.length, style, opt).ev, sg.ev);
    // swing: off-beats come late, and never after the next beat; half steps lie in between
    for (let s = 0; s < 16; s++) { assert(MUSIC.toSec(sg, s + 1) > MUSIC.toSec(sg, s)); assert(MUSIC.toSec(sg, s + .5) > MUSIC.toSec(sg, s) && MUSIC.toSec(sg, s + .5) < MUSIC.toSec(sg, s + 1)); }
  }
  const avg = a => a.reduce((x, y) => x + y, 0) / a.length;
  assert(st.inScale / st.leadAll > 0.995, `${tag}${style}: lead notes outside chord and passing notes: ${(100 - st.inScale / st.leadAll * 100).toFixed(2)} %`);
  assert(st.strongOk / st.strongAll > 0.9, `${style}: long and accented notes on chord notes only ${(st.strongOk / st.strongAll * 100).toFixed(1)} %`);
  assert(st.keys.size === 12 && st.bpm.size >= 12, `${style}: variety of keys ${st.keys.size} and tempi ${st.bpm.size}`);
  assert(st.vels.size <= (tag || style === 'saloon' || style === 'rag' || style === 'boogie' ? 70 : 24), `${tag}${style}: ${st.vels.size} different loudnesses of the lead (a sequencer has a few fixed ones; the pianist alone has more shades, but also a fixed set)`);
  console.log((tag + style).padEnd(tag ? 14 : 7) + ` ${Math.min(...st.dur).toFixed(0)}-${Math.max(...st.dur).toFixed(0)} s (avg ${avg(st.dur).toFixed(0)}), ${st.bpm.size} tempi, forms ${[...st.forms].join('/')}, leads ${Object.entries(st.leads).sort((a, b) => b[1] - a[1]).map(([k, v]) => k + ' ' + Math.round(v / 3) + '%').join(', ')}, ` +
    `long notes on chord notes ${(st.strongOk / st.strongAll * 100).toFixed(1)} %, in scale ${(st.inScale / st.leadAll * 100).toFixed(2)} %, ${avg(st.density).toFixed(1)} lead notes a second, leaps ${(st.leapN / st.leapAll * 100).toFixed(0)} %` +
    (st.solo ? `, piano alone ${Math.round(st.solo / 3)} %` : '') + (st.crush ? `, crushed notes in ${Math.round(st.crush / 3)} %, tremolo in ${Math.round(st.trem / 3)} %` : '') + (st.arp ? `, arpeggio in ${Math.round(st.arp / 3)} %` : '') + (st.minor ? `, minor ${Math.round(st.minor / 3)} %` : '')
    + (st.rolls ? `, a piece has ${Math.round(st.rolls / 300)} rolled notes, ${Math.round(st.octs / 300)} octaves, ${Math.round(st.high / 300)} notes from the C three octaves above middle C up` : ''));
}
const S = stats, pct = (a, b) => a / b * 100;
// the saloon: always the saloon piano alone, with crushed notes and tremolos; the rag has them more sparingly and is for a band half the time
assert(S.saloon.leads.honky === 300 && S.saloon.solo === 300 && S.saloon.crush >= 285 && S.saloon.trem >= 240, `saloon: ${JSON.stringify([S.saloon.leads, S.saloon.solo, S.saloon.crush, S.saloon.trem])}`);
assert(S.rag.leads.honky >= 170 && S.rag.solo >= 120 && S.rag.solo <= 180 && S.rag.crush >= 150, `rag: ${JSON.stringify([S.rag.leads, S.rag.solo, S.rag.crush])}`);
for (const k of ['gallop', 'prairie', 'swing', 'lounge', 'bossa', 'tango', 'waltz']) assert(S[k].crushes === 0 && S[k].solo === 0, `${k}: ornaments of the saloon piano where they do not belong`);
// the house programme: every piece for the saloon piano alone, and the right hand has much more to do than with a band: the tune in octaves, rolled chords,
// crushed notes, tremolos and runs high on the keyboard
for (const k of MUSIC.HOUSE) {
  const A = S['alone:' + k], band = S[k], dens = a => a.reduce((x, y) => x + y, 0) / a.length;
  // (the riffs of a boogie have no long notes to hold, so it has no tremolo; and half of the rags are for the piano alone anyway)
  assert(A.solo === 300 && A.leads.honky === 300, `alone, ${k}: ${JSON.stringify([A.solo, A.leads])}`);
  assert(A.crush >= 270 && (k === 'boogie' || A.trem >= 200) && A.rolls / 300 >= 12 && A.octs / 300 >= 90 && A.high / 300 >= 60, `alone, ${k}: crushed notes in ${A.crush}, tremolo in ${A.trem} of 300 pieces; a piece has ${(A.rolls / 300).toFixed(0)} rolled notes, ${(A.octs / 300).toFixed(0)} octaves, ${(A.high / 300).toFixed(0)} high notes`);
  if (k !== 'saloon') assert(dens(A.density) > dens(band.density) * (k === 'rag' ? 1.1 : 1.5), `alone, ${k}: ${dens(A.density).toFixed(1)} lead notes a second against ${dens(band.density).toFixed(1)} with a band`);
}
// gallop and cowboy waltz: tunes with wider steps than the musette waltz; the gallop is sometimes in minor, harmonica and whistling lead
assert(pct(S.gallop.leapN, S.gallop.leapAll) > pct(S.waltz.leapN, S.waltz.leapAll) * 1.25 && pct(S.prairie.leapN, S.prairie.leapAll) > pct(S.waltz.leapN, S.waltz.leapAll) * 1.25, 'wider steps in the Western tunes');
assert(S.gallop.minor >= 60 && S.gallop.minor <= 140 && S.gallop.leads.harmonica >= 45 && S.gallop.leads.whistle >= 45 && S.gallop.leads.brass >= 45, `gallop: ${JSON.stringify([S.gallop.minor, S.gallop.leads])}`);
assert(S.prairie.leads.harmonica >= 120 && S.prairie.leads.harmonica <= 190, `prairie: harmonica leads ${S.prairie.leads.harmonica} of 300`);
// lounge: the chords are sometimes played note by note, as a sequencer did it
assert(S.lounge.arp >= 60 && S.lounge.arp <= 140, `lounge: arpeggio in ${S.lounge.arp} of 300`);
// more piano than before 4.2 (then a piano of some kind led a quarter of the pieces)
assert(pianoLead / pieces >= .45 && pianoComp / pieces >= .5, `piano: leads ${pct(pianoLead, pieces).toFixed(0)} %, accompanies ${pct(pianoComp, pieces).toFixed(0)} %`);
assert(tunesSeen.size > pieces * 0.995, `tunes repeat: ${tunesSeen.size} different openings in ${pieces} pieces`);
// without a style, all ten come up, the four Western ones about four times in ten
const drawn = {}; for (let s = 0; s < 2000; s++) { const n = MUSIC.compose(s * 31 + 5).name; drawn[n] = (drawn[n] || 0) + 1; }
assert.strictEqual(Object.keys(drawn).length, 10);
const west = MUSIC.GROUPS.west.reduce((x, k) => x + drawn[k], 0) / 2000; assert(west > .34 && west < .46, `Western share ${west}`);
// the programme: every style of the choice comes once before one comes again, and never the same style twice in a row, also not where one round ends and the next begins
assert.strictEqual(MUSIC.pref, 'mix', 'the standard programme, before anything is chosen: everything mixed, with the band (4.7)');
for (const [choice, pool] of [['west', MUSIC.GROUPS.west], ['auto', MUSIC.HOUSE], ['mix', MUSIC.STYLE_KEYS], ['nonsense', MUSIC.STYLE_KEYS]]) {
  MUSIC.setStyle(choice); assert.strictEqual(MUSIC.pref, choice === 'nonsense' ? 'mix' : choice); const seq = []; for (let i = 0; i < pool.length * 300; i++) seq.push(MUSIC._draw());
  for (let i = 0; i < seq.length; i += pool.length) assert.strictEqual(new Set(seq.slice(i, i + pool.length)).size, pool.length, `${choice}: a round with a style twice: ${seq.slice(i, i + pool.length)}`);
  assert(seq.every(x => pool.includes(x)) && seq.every((x, i) => i === 0 || x !== seq[i - 1]), `${choice}: the same style twice in a row`);
}
MUSIC.setStyle('tango'); assert.deepStrictEqual([MUSIC._draw(), MUSIC._draw(), MUSIC._draw()], ['tango', 'tango', 'tango']); MUSIC.setStyle('mix');
// switching on (4.6): a programme that has a boogie-woogie opens with it, every time, whatever was played before; the round then brings every other
// style once before a boogie comes again, in an order that is not always the same, and after it the programme goes on as ever
assert.strictEqual(MUSIC.OPENER, 'boogie');
for (const [choice, pool] of [['auto', MUSIC.HOUSE], ['mix', MUSIC.STYLE_KEYS], ['nonsense', MUSIC.STYLE_KEYS]]) {
  const second = {}; MUSIC.setStyle(choice);
  for (let n = 0; n < 600; n++) {
    if (n % 2) MUSIC.setStyle(choice);                            // the page sets the style before it starts the music; switching on must not depend on that
    for (let i = 0; i < n % 7; i++) MUSIC._draw();                // whatever was played before: nothing, some pieces, a boogie last
    const seq = [MUSIC._open()]; for (let i = 1; i < pool.length * 3; i++) seq.push(MUSIC._draw());
    assert.strictEqual(seq[0], 'boogie', `${choice}: switched on, the first piece is a ${seq[0]}`);
    for (let i = 0; i < seq.length; i += pool.length) assert.strictEqual(new Set(seq.slice(i, i + pool.length)).size, pool.length, `${choice} after switching on: a round with a style twice: ${seq.slice(i, i + pool.length)}`);
    assert(seq.every(x => pool.includes(x)) && seq.every((x, i) => i === 0 || x !== seq[i - 1]), `${choice} after switching on: the same style twice in a row: ${seq}`);
    second[seq[1]] = (second[seq[1]] || 0) + 1;
  }
  const others = pool.filter(x => x !== 'boogie');
  assert(others.every(x => second[x] >= 600 / others.length * .6) && !second.boogie, `${choice}: what follows the opening boogie is drawn evenly from the other styles: ${JSON.stringify(second)}`);
}
// a choice without a boogie-woogie, and a single style, open with their own
{ MUSIC.setStyle('west'); const first = {}; for (let n = 0; n < 400; n++) { const seq = [MUSIC._open()]; for (let i = 1; i < 8; i++) seq.push(MUSIC._draw()); first[seq[0]] = (first[seq[0]] || 0) + 1; assert(seq.every(x => MUSIC.GROUPS.west.includes(x)) && seq.every((x, i) => i === 0 || x !== seq[i - 1]), `Western only after switching on: ${seq}`); }
  assert(Object.keys(first).length === 4 && Object.values(first).every(v => v >= 55), `Western only opens with any of its four: ${JSON.stringify(first)}`); }
for (const one of STYLES10) { MUSIC.setStyle(one); assert.deepStrictEqual([MUSIC._open(), MUSIC._draw(), MUSIC._open()], [one, one, one], `a single style opens with itself: ${one}`); }
MUSIC.setStyle('mix');
console.log(`a piano leads in ${pct(pianoLead, pieces).toFixed(0)} % of the pieces and accompanies in ${pct(pianoComp, pieces).toFixed(0)} %; saloon and Western pieces are ${(west * 100).toFixed(0)} % of a mixed programme`);
console.log(`${pieces} pieces, ${notes} notes, ${tunesSeen.size} different tunes. ALL OK in ${((Date.now() - t0) / 1000).toFixed(1)} s`);
