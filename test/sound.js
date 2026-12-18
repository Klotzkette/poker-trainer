/* Sound checks in a real browser: every style is played into memory and measured (loudness, clipping, silence),
   each group of instruments on its own, and the pitch of single notes is compared with the pitch that was written.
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
  const MUSIC_STYLES = await page.evaluate(() => MUSIC.STYLE_KEYS);
  const fails = [];
  console.log(`style    seed  events   peak    rms dB   lead   chords  bass   drums  quiet seconds`);
  for (const style of MUSIC_STYLES) for (const seed of [11, 222, 3333]) {
    const r = await page.evaluate(async ([seed, style, secs]) => {
      const all = await MUSIC.offline(seed, style, secs), out = { name: all.name, events: all.events, peak: all.peak, rms: all.rms, bad: all.bad, quiet: all.quiet, n: all.wins.length };
      for (const g of ['ld', 'cp', 'bs', 'dr']) out[g] = (await MUSIC.offline(seed, style, secs, g)).rms;
      return out;
    }, [seed, style, SECS]);
    console.log(`${style.padEnd(8)} ${String(seed).padStart(4)}  ${String(r.events).padStart(5)}   ${r.peak.toFixed(3)}   ${db(r.rms).padStart(6)}   ${db(r.ld).padStart(5)}  ${db(r.cp).padStart(5)}  ${db(r.bs).padStart(5)}  ${db(r.dr).padStart(5)}   ${r.quiet}/${r.n}`);
    if (r.bad) fails.push(`${style} ${seed}: ${r.bad} samples are not numbers`);
    if (r.peak >= 0.99) fails.push(`${style} ${seed}: clipping, peak ${r.peak.toFixed(3)}`);
    if (r.rms < 0.03 || r.rms > 0.3) fails.push(`${style} ${seed}: loudness ${db(r.rms)} dB`);
    if (r.quiet > 1) fails.push(`${style} ${seed}: ${r.quiet} silent seconds`);
  }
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
    const play = async (p, midi, secs) => {
      const ctx = new OfflineAudioContext(1, Math.floor(sr * secs), sr), g = ctx.createGain(); g.connect(ctx.destination);
      const N = 24, re = new Float32Array(N + 1), im = new Float32Array(N + 1); for (let n = 1; n <= N; n++) { re[n] = 2 * Math.sin(Math.PI * n / 2) / (Math.PI * n); im[n] = 2 * (1 - Math.cos(Math.PI * n / 2)) / (Math.PI * n); }
      MUSIC._tone({ ctx, pulse: ctx.createPeriodicWave(re, im) }, MUSIC.PATCH[p], midi, 0.05, secs - .2, 0.8, g);
      return (await ctx.startRendering()).getChannelData(0);
    };
    const rms = (x, a, b) => { let q = 0; for (let i = a; i < b; i++) q += x[i] * x[i]; return Math.sqrt(q / (b - a)); };
    const bright = (x, a, b) => { let d = 0, q = 0; for (let i = a; i < b - 1; i++) { d += (x[i + 1] - x[i]) ** 2; q += x[i] * x[i]; } return Math.sqrt(d / q) * sr / (2 * Math.PI); };      // the mean frequency of the sound, in Hz
    const at = ms => Math.floor(sr * (.05 + ms / 1000));
    const dip = x => { const e = []; for (let i = at(16); i + 353 < at(600); i += 353) e.push(rms(x, i, i + 353)); let worst = 1; for (let i = 0; i < e.length; i++) { let later = 0; for (let k = i; k < e.length; k++) later = Math.max(later, e[k]); worst = Math.min(worst, e[i] / later); } return worst; };      // 1: the note dies away evenly; near 0: it drops out and comes back
    const pitch = (x, a, len, want) => { let best = -1, bl = 0; const s = []; const lo = Math.floor(sr / (want * 1.3)), hi = Math.ceil(sr / (want / 1.3)); for (let lag = lo; lag <= hi; lag++) { let q = 0; for (let i = 0; i < len; i++) q += x[a + i] * x[a + i + lag]; s[lag] = q; if (q > best) { best = q; bl = lag; } }
      const y0 = s[bl - 1], y1 = s[bl], y2 = s[bl + 1], fine = y0 !== undefined && y2 !== undefined ? bl + (y0 - y2) / (2 * (y0 - 2 * y1 + y2)) : bl; return 1200 * Math.log2(sr / fine / want); };      // cents off the written note
    for (const midi of [60, 72]) {
      const h = await play('honky', midi, 1), pn = await play('piano', midi, 1), gr = await play('grand', midi, 1.4), ep = await play('epiano', midi, 1);
      out['honky' + midi] = { dip: dip(h), attack: bright(h, at(0), at(25)), later: bright(h, at(250), at(310)) };
      out['piano' + midi] = { dip: dip(pn), attack: bright(pn, at(0), at(25)) };
      out['grand' + midi] = { dip: dip(gr), db400: 20 * Math.log10(rms(gr, at(400), at(430)) / rms(gr, at(20), at(50))), dbPiano400: 20 * Math.log10(rms(pn, at(400), at(430)) / rms(pn, at(20), at(50))) };
      out['epiano' + midi] = { attack: bright(ep, at(0), at(25)), later: bright(ep, at(250), at(310)) };
    }
    for (const p of ['harmonica', 'whistle']) { const x = await play(p, 57, .6), want = 220; out[p] = { early: pitch(x, at(4), Math.floor(sr * .03), want), late: pitch(x, at(110), Math.floor(sr * .06), want) }; }
    const bj = await play('banjo', 64, .8), ny = await play('nylon', 64, .8);
    out.banjo = { attack: bright(bj, at(0), at(25)), nylon: bright(ny, at(0), at(25)), db300: 20 * Math.log10(rms(bj, at(300), at(330)) / rms(bj, at(10), at(40))) };
    return out;
  });
  const f1 = x => x.toFixed(2), hz = x => Math.round(x) + ' Hz';
  for (const m of [60, 72]) {
    const h = ch['honky' + m], pn = ch['piano' + m], g = ch['grand' + m], e = ch['epiano' + m];
    console.log(`note ${m}: saloon piano beats down to ${f1(h.dip)} of its level (plain piano ${f1(pn.dip)}, piano for slow pieces ${f1(g.dip)}), attack ${hz(h.attack)} against ${hz(pn.attack)}; the slow piano has fallen ${g.db400.toFixed(1)} dB after 0.4 s (plain piano ${g.dbPiano400.toFixed(1)} dB); e-piano ${hz(e.attack)} at the attack, ${hz(e.later)} later`);
    if (!(h.dip > 0.12 && h.dip < 0.62)) fails.push(`saloon piano, note ${m}: the two strings should beat without cancelling each other, lowest level ${f1(h.dip)}`);
    if (!(h.attack > pn.attack * 1.1)) fails.push(`saloon piano, note ${m}: its attack should be brighter than the plain piano's (${hz(h.attack)} against ${hz(pn.attack)})`);
    if (!(g.dip > 0.3)) fails.push(`piano for slow pieces, note ${m}: drops to ${f1(g.dip)} of its level`);
    if (!(g.db400 > g.dbPiano400 + 5)) fails.push(`piano for slow pieces, note ${m}: should ring longer than the plain piano (${g.db400.toFixed(1)} dB against ${g.dbPiano400.toFixed(1)} dB after 0.4 s)`);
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
