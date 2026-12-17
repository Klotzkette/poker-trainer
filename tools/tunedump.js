/* Prints a piece as text, bar by bar: chords, tune, bass. Usage: node tools/tunedump.js <style> <seed> [bars] */
const { MUSIC } = require('../src/music.js');
const N = ['C', 'C#', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B'], nn = m => N[m % 12] + (Math.floor(m / 12) - 1);
const style = process.argv[2] || 'swing', seed = +process.argv[3] || 1, bars = +process.argv[4] || 14;
const sg = MUSIC.compose(seed, style);
console.log(`${sg.name} in ${N[sg.key]}${sg.minor ? ' minor' : ' major'}, ${sg.bpm} bpm, swing ${sg.swing.toFixed(2)}, form ${sg.form}, ${sg.bars} bars, ${sg.dur.toFixed(0)} s, lead ${sg.patches.lead}/${sg.patches.lead2}, chords ${sg.patches.comp}, bass ${sg.patches.bass}`);
for (let b = 0; b < Math.min(bars, sg.bars); b++) {
  const ev = sg.ev.filter(e => Math.floor(e.t / sg.SB) === b), ch = sg.grid[b].map(c => N[c.pc] + c.q).join(' ');
  const line = g => { const cells = new Array(sg.SB).fill('  .  '); for (const e of ev.filter(e => e.g === g && typeof e.n === 'number')) { const st = Math.floor(e.t - b * sg.SB); if (cells[st].trim() === '.' || g !== 'ld') cells[st] = (nn(e.n) + (e.d >= 1.8 ? '_' : '')).padEnd(5); } return cells.join(''); };
  console.log(String(b + 1).padStart(3) + ' ' + ch.padEnd(12) + '| ' + line('ld') + '| bass ' + line('bs') + '| ' + [...new Set(ev.filter(e => e.g === 'ld').map(e => e.p))].join(','));
}
