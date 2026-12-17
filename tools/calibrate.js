/* Loudness of single notes of every instrument, A-weighted (roughly as the ear hears it), to balance the instruments.
   Prints for each instrument the level at three pitches and the factor that would bring its loudness factor g to the target. */
const { chromium } = require('playwright');
const path = require('path');
(async () => {
  const browser = await chromium.launch({ executablePath: require('./chrome.js'), args: ['--no-sandbox'] });
  const page = await browser.newPage();
  await page.goto('about:blank');
  await page.addScriptTag({ path: path.join(__dirname, '..', 'src', 'music.js') });
  const res = await page.evaluate(async () => {
    function fft(re, im) { const n = re.length; for (let i = 1, j = 0; i < n; i++) { let b = n >> 1; for (; j & b; b >>= 1) j ^= b; j ^= b; if (i < j) { [re[i], re[j]] = [re[j], re[i]]; [im[i], im[j]] = [im[j], im[i]]; } }
      for (let len = 2; len <= n; len <<= 1) { const ang = -2 * Math.PI / len, wr = Math.cos(ang), wi = Math.sin(ang); for (let i = 0; i < n; i += len) { let cr = 1, ci = 0; for (let k = 0; k < len / 2; k++) { const ur = re[i + k], ui = im[i + k], vr = re[i + k + len / 2] * cr - im[i + k + len / 2] * ci, vi = re[i + k + len / 2] * ci + im[i + k + len / 2] * cr; re[i + k] = ur + vr; im[i + k] = ui + vi; re[i + k + len / 2] = ur - vr; im[i + k + len / 2] = ui - vi; const t = cr * wr - ci * wi; ci = cr * wi + ci * wr; cr = t; } } } }
    const aw = f => { const f2 = f * f; return 1.2589 * (12194 ** 2 * f2 * f2) / ((f2 + 20.6 ** 2) * Math.sqrt((f2 + 107.7 ** 2) * (f2 + 737.9 ** 2)) * (f2 + 12194 ** 2)); };
    const out = {};
    for (const [p, P] of Object.entries(MUSIC.PATCH)) {
      out[p] = [];
      for (const midi of (['bass', 'tuba', 'cbass'].includes(p) ? [38, 43, 50] : [60, 72, 82])) {
        const sr = 32768, ctx = new OfflineAudioContext(1, sr, sr), g = ctx.createGain(); g.connect(ctx.destination);
        const N = 24, re0 = new Float32Array(N + 1), im0 = new Float32Array(N + 1); for (let n = 1; n <= N; n++) { re0[n] = 2 * Math.sin(Math.PI * n / 2) / (Math.PI * n); im0[n] = 2 * (1 - Math.cos(Math.PI * n / 2)) / (Math.PI * n); }
        MUSIC._tone({ ctx, pulse: ctx.createPeriodicWave(re0, im0) }, Object.assign({}, P, { g: 1 }), midi, 0.02, 0.36, 1, g);
        const x = (await ctx.startRendering()).getChannelData(0), n = 16384, re = new Float64Array(n), im = new Float64Array(n);
        let raw = 0, peak = 0; for (let i = 0; i < n; i++) { re[i] = x[i]; raw += x[i] * x[i]; peak = Math.max(peak, Math.abs(x[i])); }
        fft(re, im); let a = 0; for (let k = 1; k < n / 2; k++) { const w = aw(k * sr / n); a += 2 * (re[k] * re[k] + im[k] * im[k]) * w * w; }
        out[p].push({ midi, raw: Math.sqrt(raw / n), a: Math.sqrt(a) / n, peak });
      }
    }
    return out;
  });
  const db = x => (20 * Math.log10(x)).toFixed(1).padStart(6);
  console.log('instrument   A-weighted dB at low/mid/high        unweighted dB                 peak     g for target');
  const TARGET = 0.05;
  for (const [p, rows] of Object.entries(res)) {
    const mean = Math.exp(rows.reduce((s, r) => s + Math.log(r.a), 0) / rows.length);
    console.log(p.padEnd(11) + rows.map(r => db(r.a)).join(' ') + '        ' + rows.map(r => db(r.raw)).join(' ') + '      ' + rows.map(r => r.peak.toFixed(2)).join(' ') + '    ' + (TARGET / mean).toFixed(3));
  }
  await browser.close();
})();
