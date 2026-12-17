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
  const fails = [];
  console.log(`style    seed  events   peak    rms dB   lead   chords  bass   drums  quiet seconds`);
  for (const style of ['rag', 'swing', 'lounge', 'bossa', 'tango', 'boogie', 'waltz']) for (const seed of [11, 222, 3333]) {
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
  console.log(errors.length ? 'ERRORS\n' + errors.join('\n') : 'no page errors');
  console.log(fails.length ? 'FAILED\n  ' + fails.join('\n  ') : 'SOUND OK');
  await browser.close();
  process.exit(fails.length || errors.length ? 1 : 0);
})();
