/* Sound checks in a real browser: every style is played into memory and measured (loudness, clipping, silence),
   each group of instruments on its own, also the programme for the saloon piano alone; the pitch of single
   notes is compared with the pitch that was written; and what makes an instrument what it is, is measured on single notes.
   Usage: node test/sound.js [seconds]  */
const { chromium } = require('playwright');
const path = require('path');
const SECS = +process.argv[2] || 22;
(async () => {
  const browser = await chromium.launch({ executablePath: require('../tools/chrome.js'), args: ['--no-sandbox'] });
  const page = await browser.newPage();
  const errors = []; page.on('pageerror', e => errors.push(e.message)); page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  await page.goto('about:blank');
  await page.addScriptTag({ path: path.join(__dirname, '..', 'src', 'music.js') });
  const db = x => (20 * Math.log10(Math.max(1e-9, x))).toFixed(1);
  const [MUSIC_STYLES, HOUSE] = await page.evaluate(() => [MUSIC.STYLE_KEYS, MUSIC.HOUSE]);
  const fails = [], loud = { band: [], alone: [] };
  console.log(`style           seed  events   peak    rms dB   lead   chords  bass   drums  quiet seconds`);
  // every style as the page plays it when it is chosen, then the programme "Saloon-Klavier allein": the same four styles written for the saloon piano alone
  for (const [style, alone] of MUSIC_STYLES.map(k => [k, false]).concat(HOUSE.map(k => [k, true]))) for (const seed of [11, 222, 3333]) {
    const r = await page.evaluate(async ([seed, style, secs, alone]) => {
      const opt = alone ? { piano: true } : undefined, sg = MUSIC.compose(seed, style, opt);
      const all = await MUSIC.offline(seed, style, secs, undefined, opt), out = { name: all.name, events: all.events, peak: all.peak, rms: all.rms, bad: all.bad, quiet: all.quiet, n: all.wins.length, solo: sg.solo, room: sg.room, patches: Object.values(sg.patches).join('/') };
      for (const g of ['ld', 'cp', 'bs', 'dr']) out[g] = (await MUSIC.offline(seed, style, secs, g, opt)).rms;
      return out;
    }, [seed, style, SECS, alone]);
    const who = style + (alone ? ' alone' : '');
    console.log(`${who.padEnd(15)} ${String(seed).padStart(4)}  ${String(r.events).padStart(5)}   ${r.peak.toFixed(3)}   ${db(r.rms).padStart(6)}   ${db(r.ld).padStart(5)}  ${db(r.cp).padStart(5)}  ${db(r.bs).padStart(5)}  ${db(r.dr).padStart(5)}   ${r.quiet}/${r.n}`);
    if (r.bad) fails.push(`${who} ${seed}: ${r.bad} samples are not numbers`);
    if (r.peak >= 0.99) fails.push(`${who} ${seed}: clipping, peak ${r.peak.toFixed(3)}`);
    if (r.rms < 0.03 || r.rms > 0.3) fails.push(`${who} ${seed}: loudness ${db(r.rms)} dB`);
    if (r.quiet > 1) fails.push(`${who} ${seed}: ${r.quiet} silent seconds`);
    if (alone && !(r.solo && r.room === 'saloon' && r.patches === 'honky/honky/honky/honky' && r.dr === 0 && r.ld > 0.01 && r.cp > 0.003 && r.bs > 0.01)) fails.push(`${who} ${seed}: should be the saloon piano alone, both hands, no drums (${r.patches}, lead ${db(r.ld)}, chords ${db(r.cp)}, bass ${db(r.bs)}, drums ${db(r.dr)} dB)`);
    (alone ? loud.alone : loud.band).push(20 * Math.log10(r.rms));
  }
  // the piano alone must be about as loud as the pieces with a band: the programme "everything, mixed" plays both
  const mean = a => a.reduce((x, y) => x + y, 0) / a.length, gap = mean(loud.alone) - mean(loud.band);
  console.log(`loudness on average: pieces with a band ${mean(loud.band).toFixed(1)} dB, the piano alone ${mean(loud.alone).toFixed(1)} dB`);
  if (Math.abs(gap) > 2.5) fails.push(`the piano alone is ${gap.toFixed(1)} dB ${gap > 0 ? 'louder' : 'quieter'} than the pieces with a band`);
  // pitch: single notes of every instrument, measured by autocorrelation
  const pitch = await page.evaluate(async () => {
    const out = [];
    for (const [p, P] of Object.entries(MUSIC.PATCH)) for (const midi of (p === 'bass' || p === 'tuba' || p === 'cbass' ? [40, 48] : [62, 74])) {
      const sr = 44100, ctx = new OfflineAudioContext(1, sr * 1, sr), g = ctx.createGain(); g.connect(ctx.destination);
      const N = 24, re = new Float32Array(N + 1), im = new Float32Array(N + 1); for (let n = 1; n <= N; n++) { re[n] = 2 * Math.sin(Math.PI * n / 2) / (Math.PI * n); im[n] = 2 * (1 - Math.cos(Math.PI * n / 2)) / (Math.PI * n); }
      MUSIC._tone({ ctx, pulse: ctx.createPeriodicWave(re, im) }, P, midi, 0.05, 0.7, 0.8, g);
      const x = (await ctx.startRendering()).getChannelData(0), a = Math.floor(sr * 0.12), W = 4096;   // early: before vibrato sets in
      const want = 440 * Math.pow(2, (midi - 69) / 12); let best = 0, bl = 0;
      for (let lag = Math.floor(sr / (want * 1.6)); lag <= Math.ceil(sr / (want / 1.6)); lag++) { let s = 0; for (let i = 0; i < W; i++) s += x[a + i] * x[a + i + lag]; if (s > best) { best = s; bl = lag; } }
      let peak = 0; for (const v of x) peak = Math.max(peak, Math.abs(v));
      out.push({ p, midi, want, got: sr / bl, peak });
    }
    return out;
  });
  let worst = 0;
  for (const r of pitch) { const cents = 1200 * Math.log2(r.got / r.want); worst = Math.max(worst, Math.abs(cents)); if (Math.abs(cents) > 25 || r.peak < 0.01) fails.push(`${r.p} note ${r.midi}: ${r.got.toFixed(1)} Hz instead of ${r.want.toFixed(1)} Hz (${cents.toFixed(0)} cents), peak ${r.peak.toFixed(3)}`); }
  console.log(`pitch of ${pitch.length} single notes: worst deviation ${worst.toFixed(1)} cents (a quarter of a semitone is 25). Peaks: ` + pitch.filter((_, i) => i % 2 === 0).map(r => r.p + ' ' + r.peak.toFixed(2)).join(', '));
  // character: what makes the saloon piano, the e-piano of the eighties and the harmonica what they are, measured on single notes
  const ch = await page.evaluate(async () => {
    const sr = 44100, out = {};
    const play = async (p, midi, secs, hammer) => {
      const ctx = new OfflineAudioContext(1, Math.floor(sr * secs), sr), g = ctx.createGain(); g.connect(ctx.destination);
      const N = 24, re = new Float32Array(N + 1), im = new Float32Array(N + 1); for (let n = 1; n <= N; n++) { re[n] = 2 * Math.sin(Math.PI * n / 2) / (Math.PI * n); im[n] = 2 * (1 - Math.cos(Math.PI * n / 2)) / (Math.PI * n); }
      const rg = { ctx, pulse: ctx.createPeriodicWave(re, im) };
      if (hammer) { const nb = ctx.createBuffer(1, sr, sr), d = nb.getChannelData(0); let q = 7; for (let i = 0; i < d.length; i++) { q = (q * 1103515245 + 12345) & 0x7fffffff; d[i] = q / 0x3fffffff - 1; } rg.noise = nb; }      // with the noise the hammer knocks; without it only the strings sound
      MUSIC._tone(rg, MUSIC.PATCH[p], midi, 0.05, secs - .2, 0.8, g);
      return (await ctx.startRendering()).getChannelData(0);
    };
    const rms = (x, a, b) => { let q = 0; for (let i = a; i < b; i++) q += x[i] * x[i]; return Math.sqrt(q / (b - a)); };
    const bright = (x, a, b) => { let d = 0, q = 0; for (let i = a; i < b - 1; i++) { d += (x[i + 1] - x[i]) ** 2; q += x[i] * x[i]; } return Math.sqrt(d / q) * sr / (2 * Math.PI); };      // the mean frequency of the sound, in Hz
    const at = ms => Math.floor(sr * (.05 + ms / 1000));
    const dip = x => { const e = []; for (let i = at(16); i + 353 < at(600); i += 353) e.push(rms(x, i, i + 353)); let worst = 1; for (let i = 0; i < e.length; i++) { let later = 0; for (let k = i; k < e.length; k++) later = Math.max(later, e[k]); worst = Math.min(worst, e[i] / later); } return worst; };      // 1: the note dies away evenly; near 0: it drops out and comes back
    const pitch = (x, a, len, want) => { let best = -1, bl = 0; const s = []; const lo = Math.floor(sr / (want * 1.3)), hi = Math.ceil(sr / (want / 1.3)); for (let lag = lo; lag <= hi; lag++) { let q = 0; for (let i = 0; i < len; i++) q += x[a + i] * x[a + i + lag]; s[lag] = q; if (q > best) { best = q; bl = lag; } }
      const y0 = s[bl - 1], y1 = s[bl], y2 = s[bl + 1], fine = y0 !== undefined && y2 !== undefined ? bl + (y0 - y2) / (2 * (y0 - 2 * y1 + y2)) : bl; return 1200 * Math.log2(sr / fine / want); };      // cents off the written note
    // how unevenly a held note dies away, in dB: the level every 16 ms from 0.3 to 0.9 s after the stroke, less the straight line through it.
    // Near 0: it fades evenly, as on a piano that is in tune. Several dB: its strings beat against each other
    const wobble = x => { const y = []; for (let i = at(300); i + 706 < at(900); i += 706) y.push(20 * Math.log10(rms(x, i, i + 706) + 1e-9)); const n = y.length, mx = (n - 1) / 2, my = y.reduce((a, b) => a + b, 0) / n; let sxy = 0, sxx = 0; y.forEach((v, i) => { sxy += (i - mx) * (v - my); sxx += (i - mx) ** 2; }); const k = sxy / sxx; let lo = 1e9, hi = -1e9; y.forEach((v, i) => { const r = v - my - k * (i - mx); lo = Math.min(lo, r); hi = Math.max(hi, r); }); return hi - lo; };
    const fallen = x => 20 * Math.log10(rms(x, at(300), at(700)) / rms(x, at(20), at(120)));      // how far a held note has fallen from its first tenth of a second to the time around half a second, in dB
    /* The brightness of the stroke is the mean of 16 strokes. The hammer is made of noise, and every stroke takes another stretch of it, drawn at random
       (the saloon piano's hammer has two such parts, the knock and the tick of a hammer gone hard, which lasts a few thousandths of a second). One stroke
       alone therefore measures the dice as much as the instrument: high up, the saloon piano is 13 to 15 % brighter than the plain one on average, give or
       take 2 %, and one stroke in ten came out below the mark of 10 %. */
    const stroke = async (p, midi, first) => { let s = bright(first, at(0), at(25)); for (let k = 1; k < 16; k++) s += bright(await play(p, midi, .4, true), at(0), at(25)); return s / 16; };
    for (const midi of [48, 60, 72, 84]) {
      const h = await play('honky', midi, 1.2, true), pn = await play('piano', midi, 1.2, true), gr = await play('grand', midi, 1.4, true);
      out['honky' + midi] = { dip: dip(h), wobble: wobble(h), attack: await stroke('honky', midi, h), later: bright(h, at(250), at(310)), db400: fallen(h) };
      out['piano' + midi] = { dip: dip(pn), wobble: wobble(pn), attack: await stroke('piano', midi, pn), later: bright(pn, at(250), at(310)), db400: fallen(pn) };
      out['grand' + midi] = { dip: dip(gr), wobble: wobble(gr), attack: await stroke('grand', midi, gr), later: bright(gr, at(250), at(310)), db400: fallen(gr) };
    }
    for (const midi of [60, 72]) { const ep = await play('epiano', midi, 1); out['epiano' + midi] = { attack: bright(ep, at(0), at(25)), later: bright(ep, at(250), at(310)) }; }
    // the hammer: the first milliseconds of a note with and without its knock
    { const a = await play('honky', 72, .4, true), b = await play('honky', 72, .4, false), c = await play('piano', 72, .4, true); out.knock = { withIt: bright(a, at(0), at(6)), without: bright(b, at(0), at(6)), plain: bright(c, at(0), at(6)) }; }
    for (const p of ['harmonica', 'whistle']) { const x = await play(p, 57, .6), want = 220; out[p] = { early: pitch(x, at(4), Math.floor(sr * .03), want), late: pitch(x, at(110), Math.floor(sr * .06), want) }; }
    const bj = await play('banjo', 64, .8), ny = await play('nylon', 64, .8);
    out.banjo = { attack: bright(bj, at(0), at(25)), nylon: bright(ny, at(0), at(25)), db300: 20 * Math.log10(rms(bj, at(300), at(330)) / rms(bj, at(10), at(40))) };
    return out;
  });
  const f1 = x => x.toFixed(2), hz = x => Math.round(x) + ' Hz';
  const d1 = x => x.toFixed(1);
  for (const m of [48, 60, 72, 84]) {
    const h = ch['honky' + m], pn = ch['piano' + m], g = ch['grand' + m];
    console.log(`note ${m}: a held note of the saloon piano wavers by ${d1(h.wobble)} dB (plain piano ${d1(pn.wobble)}, piano for slow pieces ${d1(g.wobble)}) and never falls below ${f1(h.dip)} of what comes after; brightness at the stroke (the mean of 16 strokes) and a quarter of a second later: saloon ${hz(h.attack)} and ${hz(h.later)}, plain ${hz(pn.attack)} and ${hz(pn.later)}, slow ${hz(g.attack)} and ${hz(g.later)}; fallen by half a second: ${d1(h.db400)}, ${d1(pn.db400)}, ${d1(g.db400)} dB`);
    // the saloon piano: its strings have drifted apart, so a held note wavers; but they are never equally loud, so it does not drop out
    if (!(h.wobble > 2.5)) fails.push(`saloon piano, note ${m}: its strings should beat against each other (a held note wavers by only ${d1(h.wobble)} dB)`);
    if (!(h.dip > 0.2)) fails.push(`saloon piano, note ${m}: the strings cancel each other, the note drops to ${f1(h.dip)} of its level and comes back`);
    if (!(pn.wobble < h.wobble - 2 && g.wobble < h.wobble - 2)) fails.push(`note ${m}: a piano that is in tune should die away more evenly than the saloon piano (plain ${d1(pn.wobble)} dB, slow ${d1(g.wobble)} dB, saloon ${d1(h.wobble)} dB)`);
    if (!(pn.dip > 0.9 && g.dip > 0.9)) fails.push(`note ${m}: a piano that is in tune should not come back after it has faded (plain ${f1(pn.dip)}, slow ${f1(g.dip)})`);
    if (!(h.attack > pn.attack * 1.1)) fails.push(`saloon piano, note ${m}: its attack should be brighter than the plain piano's (${hz(h.attack)} against ${hz(pn.attack)})`);
    // a struck string: bright at the stroke, and the high overtones are gone at once
    for (const [name, x] of [['saloon piano', h], ['plain piano', pn], ['piano for slow pieces', g]]) if (!(x.attack > x.later * 1.15)) fails.push(`${name}, note ${m}: the stroke should be brighter than what rings on (${hz(x.attack)} against ${hz(x.later)})`);
    if (!(g.db400 > pn.db400 + 3)) fails.push(`piano for slow pieces, note ${m}: should ring longer than the plain piano (${d1(g.db400)} dB against ${d1(pn.db400)} dB by half a second)`);
  }
  // the higher the key, the sooner the note is gone: that is what makes a piano tinkle at the top
  for (const p of ['honky', 'piano', 'grand']) if (!(ch[p + 48].db400 > ch[p + 84].db400 + 1.5)) fails.push(`${p}: a high note should die sooner than a low one (${d1(ch[p + 84].db400)} dB against ${d1(ch[p + 48].db400)} dB by half a second)`);
  console.log(`the hammer of the saloon piano: the first 6 ms are at ${hz(ch.knock.withIt)} with it, ${hz(ch.knock.without)} without; the plain piano with its hammer ${hz(ch.knock.plain)}`);
  if (!(ch.knock.withIt > ch.knock.without * 1.15 && ch.knock.withIt > ch.knock.plain * 1.15)) fails.push(`saloon piano: the tick of its hard hammers cannot be measured (${hz(ch.knock.withIt)} with the hammer, ${hz(ch.knock.without)} without, plain piano ${hz(ch.knock.plain)})`);
  for (const m of [60, 72]) {
    const e = ch['epiano' + m];
    console.log(`note ${m}: e-piano ${hz(e.attack)} at the attack, ${hz(e.later)} later`);
    if (!(e.attack > e.later * 1.8)) fails.push(`e-piano, note ${m}: no bell-like attack (${hz(e.attack)} against ${hz(e.later)} later)`);
  }
  console.log(`harmonica starts ${ch.harmonica.early.toFixed(0)} cents below its note and arrives at ${ch.harmonica.late.toFixed(0)}; whistling ${ch.whistle.early.toFixed(0)} and ${ch.whistle.late.toFixed(0)}; banjo attack ${hz(ch.banjo.attack)} (guitar ${hz(ch.banjo.nylon)}), ${ch.banjo.db300.toFixed(0)} dB after 0.3 s`);
  for (const p of ['harmonica', 'whistle']) if (!(ch[p].early < -12 && Math.abs(ch[p].late) < 12)) fails.push(`${p}: should reach its note from below (${ch[p].early.toFixed(0)} cents at first, ${ch[p].late.toFixed(0)} later)`);
  if (!(ch.banjo.attack > ch.banjo.nylon * 1.15 && ch.banjo.db300 < -20)) fails.push(`banjo: should be brighter than the guitar and short (${hz(ch.banjo.attack)} against ${hz(ch.banjo.nylon)}, ${ch.banjo.db300.toFixed(0)} dB after 0.3 s)`);
  console.log(errors.length ? 'ERRORS\n' + errors.join('\n') : 'no page errors');
  console.log(fails.length ? 'FAILED\n  ' + fails.join('\n  ') : 'SOUND OK');
  await browser.close();
  process.exit(fails.length || errors.length ? 1 : 0);
})();
