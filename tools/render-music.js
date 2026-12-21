/* Plays a piece into a WAV file instead of the loudspeaker (44.1 kHz, stereo, 16 bit), to look at it or listen to it outside the page.
   Usage: node tools/render-music.js <style> <seed> <seconds> <file.wav> [ld|cp|bs|dr|-] [piano]
   The fifth argument plays one group alone (lead, chords, bass, drums; "-" for all of them). "piano" as the sixth writes the piece
   for the saloon piano alone, as the standard programme of the page does.
   The music is written and played by src/music.js in a real browser, exactly as on the page. */
const { chromium } = require('playwright');
const path = require('path'), fs = require('fs');
const [style, seed, secs, file, soloArg, pianoArg] = process.argv.slice(2), solo = soloArg && soloArg !== '-' ? soloArg : '', alone = pianoArg === 'piano';
if (!file) { console.error('usage: node tools/render-music.js <style> <seed> <seconds> <file.wav> [ld|cp|bs|dr|-] [piano]'); process.exit(2); }
(async () => {
  const browser = await chromium.launch({ executablePath: require('./chrome.js'), args: ['--no-sandbox'] });
  const page = await browser.newPage();
  await page.goto('about:blank');
  await page.addScriptTag({ path: process.env.MUSIC_JS ? path.resolve(process.env.MUSIC_JS) : path.join(__dirname, '..', 'src', 'music.js') });
  const r = await page.evaluate(async ([style, seed, secs, solo, alone]) => {
    // MUSIC.offline() measures at 22 kHz; here the same rendering is done at 44.1 kHz and the whole result is kept
    const Orig = window.OfflineAudioContext; let kept = null;
    window.OfflineAudioContext = class extends Orig {
      constructor(ch, len, sr) { super(ch, Math.floor(len / sr * 44100), 44100); }
      startRendering() { return super.startRendering().then(b => (kept = b)); }
    };
    const opt = alone ? { piano: true } : undefined, info = await MUSIC.offline(seed, style, secs, solo || undefined, opt);
    const L = kept.getChannelData(0), R = kept.getChannelData(1), n = L.length, pcm = new Int16Array(n * 2);
    for (let i = 0; i < n; i++) { pcm[2 * i] = Math.max(-32768, Math.min(32767, Math.round(L[i] * 32767))); pcm[2 * i + 1] = Math.max(-32768, Math.min(32767, Math.round(R[i] * 32767))); }
    const bytes = new Uint8Array(pcm.buffer); let bin = ''; for (let i = 0; i < bytes.length; i += 32768) bin += String.fromCharCode.apply(null, bytes.subarray(i, i + 32768));
    const sg = MUSIC.compose(seed, style, opt);
    return { b64: btoa(bin), n, name: info.name, bpm: info.bpm, peak: info.peak, rms: info.rms, key: sg.key, minor: sg.minor, form: sg.form, patches: sg.patches, solo: sg.solo, dur: sg.dur };
  }, [style, +seed, +secs, solo, alone]);
  const data = Buffer.from(r.b64, 'base64'), head = Buffer.alloc(44);
  head.write('RIFF', 0); head.writeUInt32LE(36 + data.length, 4); head.write('WAVEfmt ', 8); head.writeUInt32LE(16, 16); head.writeUInt16LE(1, 20); head.writeUInt16LE(2, 22);
  head.writeUInt32LE(44100, 24); head.writeUInt32LE(44100 * 4, 28); head.writeUInt16LE(4, 32); head.writeUInt16LE(16, 34); head.write('data', 36); head.writeUInt32LE(data.length, 40);
  fs.writeFileSync(file, Buffer.concat([head, data]));
  console.log(`${file}: ${r.name}, ${r.bpm} bpm, key ${r.key}${r.minor ? ' minor' : ''}, form ${r.form}, ${JSON.stringify(r.patches)}${r.solo ? ', piano alone' : ''}, whole piece ${r.dur.toFixed(0)} s; written ${(r.n / 44100).toFixed(1)} s, peak ${r.peak.toFixed(2)}`);
  await browser.close();
})();
