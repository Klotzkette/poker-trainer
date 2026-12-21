'use strict';
/* =====================================================================
   MUSIC: background music. The standard programme is a small band in the manner of a late-eighties computer game,
   playing everything mixed; on request a saloon piano plays on its own, out of tune and with hard hammers.
   Nothing is recorded and no existing tune is used. COMPOSE writes a new piece every time (pure functions, so the
   notes can be checked without a browser): ragtime, a saloon piano, a Western gallop, a cowboy waltz, swing, slow
   lounge, bossa nova, tango, boogie-woogie or a musette waltz, in a random key and tempo, with a tune built from a
   few short motifs. PLAY turns the notes into sound with Web Audio oscillators: the pianos as struck strings (two or
   three to a key, each with its overtones and its own dying away, and a hammer), the band with small synthesizers
   (two-operator FM, pulse, triangle), and noise for the drums. Silent until the listener switches it on.
   Time is counted in steps of an eighth note: a bar has 8 steps, a waltz bar 6; quicker notes lie on half steps.
   Pitches are MIDI numbers (60 = middle C).
   ===================================================================== */
const MUSIC = (() => {
  const mulberry = seed => { let s = seed | 0; return () => { let t = (s = (s + 0x6D2B79F5) | 0); t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };

  /* ---------- harmony ----------
     Chords are written the way musicians note them by ear: I, IV, V7 ... are steps of the key, upper case major, lower
     case minor; 'I6 vi7 | ii7 V7' is two bars with two chords each. t: the notes of the chord, w: further notes a tune
     may pass through on its way (semitones above the chord's root). */
  const DEG = { I: 0, II: 2, III: 4, IV: 5, V: 7, VI: 9, VII: 11 };
  const Q = {
    M: { t: [0, 4, 7], w: [2, 9] }, 6: { t: [0, 4, 7, 9], w: [2] }, M7: { t: [0, 4, 7, 11], w: [2, 9] },
    7: { t: [0, 4, 7, 10], w: [2, 9] }, '7b9': { t: [0, 4, 7, 10], w: [1, 5, 8] },
    m: { t: [0, 3, 7], w: [2, 5, 10] }, m6: { t: [0, 3, 7, 9], w: [2, 5] }, m7: { t: [0, 3, 7, 10], w: [2, 5] },
    o7: { t: [0, 3, 6, 9], w: [2, 5, 8, 11] }, h7: { t: [0, 3, 6, 10], w: [5, 8] }
  };
  function chord(tok, key) {
    const m = /^([b#]?)([IV]+|[iv]+)(.*)$/.exec(tok), up = m[2] === m[2].toUpperCase();
    const q = up ? (m[3] || 'M') : (m[3] === '' ? 'm' : m[3] === '7' ? 'm7' : m[3] === '6' ? 'm6' : m[3]);
    return { pc: (key + DEG[m[2].toUpperCase()] + (m[1] === 'b' ? 11 : m[1] === '#' ? 1 : 0)) % 12, q };
  }
  function parseBars(str, key, stretch) {      // stretch 2: every chord lasts twice as long (a bar with two chords becomes two bars)
    const out = [];
    for (const bar of str.split('|')) {
      const cs = bar.trim().split(/\s+/).map(t => chord(t, key));
      if (stretch === 2) { if (cs.length === 1) out.push(cs, cs.slice()); else for (const c of cs) out.push([c]); } else out.push(cs);
    }
    return out;
  }
  // the note with this pitch class that lies closest to `ref`, kept between lo and hi
  function near(pc, ref, lo, hi) { pc = ((pc % 12) + 12) % 12; let n = ref - ((((ref - pc) % 12) + 12) % 12); if (ref - n > 6) n += 12; while (n < lo) n += 12; while (n > hi) n -= 12; return n; }
  function cellNotes(cell) {                    // 'x-xx.x--' -> [[start, length], ...]: x starts a note, - holds it, . is a rest
    const out = [];
    for (let i = 0; i < cell.length; i++) {
      if (cell[i] === 'x') out.push([i, 1]);
      else if (cell[i] === '-' && out.length && out[out.length - 1][0] + out[out.length - 1][1] === i) out[out.length - 1][1]++;
    }
    return out;
  }

  /* ---------- the styles ----------
     bpm: quarter notes a minute. swing: where the off-beat eighth falls inside the beat (.5 even, .67 triplet feel).
     modes: chord sequences for the sections A and B, one mode is drawn; forms: the order of the sections.
     cells: rhythms of one bar for the tune; cad: rhythms that close a phrase.
     leads2: who may take the second strain (otherwise another one of leads). solo: how often the piece is for the piano
     alone (no drums, the bass is the pianist's left hand). orn: [how often a note gets a crushed note before it, how often
     a long note becomes a tremolo], for piano leads. hiB: the second strain is played an octave higher. leap: a tune with
     wider steps. compBy: which accompaniment goes with which instrument (the banjo rolls, the guitar strums). */
  const STYLES = {
    rag: { bpb: 4, bpm: [164, 186], swing: [.5, .5], end: 'I', forms: ['AABA', 'ABA', 'ABAA'], intro: 'V7 | V7 | V7 | V7',
      modes: [{ A: ['I | I | V7 | V7 | V7 | V7 | I | I | I | I7 | IV | #ivo7 | I VI7 | II7 V7 | I | I V7',
        'I | I | IV | I | I | VI7 | II7 | V7 | I | I | IV | I | IV #ivo7 | I VI7 | II7 V7 | I',
        'I | VI7 | II7 | V7 | I | VI7 | II7 | V7 | I | I7 | IV | iv6 | I VI7 | II7 V7 | I | I V7'],
      B: ['IV | IV | I | I | V7 | V7 | I | I7 | IV | IV | I | VI7 | II7 | II7 | V7 | V7',
        'vi | vi | III7 | III7 | vi | vi | II7 | V7 | I | I | IV | #ivo7 | I VI7 | II7 V7 | I | V7'] }],
      cells: ['xx-xx-x-', 'x-xxx-x-', 'xxxxx-x-', 'xx-x-x-x', 'x-xx-xx-', 'x---x-x-', 'xx-xxx-x', '.xxxx-x-', 'xxxxxxxx', 'x-x-xx-x'], cad: ['x-x-x---', 'x---x---', 'xxxxx---'],
      leads: ['honky', 'honky', 'honky', 'honky', 'piano', 'clar'], leads2: ['honky', 'piano', 'clar', 'pulse'], comps: ['honky'], basses: ['tuba', 'bass', 'cbass'], bass: ['stride'], comp: [''], drums: 'rag', range: [69, 88],
      solo: .5, soloBass: 'honky', orn: [.1, .5] },
    saloon: { bpb: 4, bpm: [126, 152], swing: [.5, .58], end: 'I', forms: ['AABA', 'ABA', 'AABA'], intro: 'I | V7 | I | V7',
      modes: [{ A: ['I | I | I | V7 | V7 | V7 | V7 | I | I | I7 | IV | IV | I | V7 | I | I',
        'I | IV | I | I | I | II7 | V7 | V7 | I | IV | I | VI7 | II7 | V7 | I | I V7',
        'I | I | IV | I | V7 | V7 | I | I | I | I7 | IV | iv6 | I VI7 | II7 V7 | I | I'],
      B: ['IV | IV | I | I | V7 | V7 | I | I7 | IV | IV | I | VI7 | II7 | V7 | I | I',
        'V7 | V7 | I | I | V7 | V7 | I | I7 | IV | #ivo7 | I | VI7 | II7 | V7 | I | V7'] }],
      cells: ['x-x-x-x-', 'x---x-x-', 'x-xxx-x-', 'xx-xx-x-', 'x-x-xx-x', 'x--xx-x-', '.xxxx-x-', 'x-xx-xx-', 'x---x---', 'xx-x-x-x'], cad: ['x-x-x---', 'x---x---', 'x-------'],
      leads: ['honky'], leads2: ['honky'], comps: ['honky'], basses: ['honky'], bass: ['stride'], comp: [''], drums: 'rag', range: [67, 86],
      solo: 1, soloBass: 'honky', orn: [.22, .85], hiB: 1 },
    gallop: { bpb: 4, bpm: [124, 148], swing: [.5, .5], end: 'I', forms: ['AABA', 'ABA', 'ABA'], intro: 'I | I | I | I', leap: 1,
      modes: [{ A: ['I | I | IV | I | I | I | V7 | V7 | I | I | IV | I | I | V7 | I | I', 'I | I | I | I | IV | IV | I | I | V7 | V7 | I | vi | IV | V7 | I | I'],
        B: ['IV | IV | I | I | V7 | V7 | I | I | IV | IV | I | vi | II7 | II7 | V7 | V7', 'vi | vi | IV | IV | I | I | V7 | V7 | vi | vi | IV | IV | I | V7 | I | V7'] },
      { A: ['I | bVII | IV | I | I | bVII | V7 | V7 | I | bVII | IV | I | IV | V7 | I | I', 'I | I | bVII | bVII | IV | IV | I | I | I | I | bVII | bVII | IV | V7 | I | I'],
        B: ['IV | IV | I | I | bVII | bVII | V7 | V7 | IV | IV | I | I | bVII | IV | V7 | V7'] },
      { minor: 1, intro: 'i | i | i | i', A: ['i | i | bVII | bVII | bVI | bVI | V7b9 | V7b9 | i | i | bVII | bVII | bVI | V7b9 | i | i', 'i | i | iv | iv | i | i | V7b9 | V7b9 | i | i | iv | iv | i | V7b9 | i | i'],
        B: ['bIII | bIII | bVII | bVII | bVI | bVI | V7b9 | V7b9 | bIII | bIII | bVII | bVII | iv | V7b9 | i | V7b9'] }],
      cells: ['x---x---', 'x-----xx', 'x---x-x-', 'x-x-x---', 'x--x--x-', 'x-x-x-x-', 'x---..xx', 'x-xxx---'], cad: ['x-------', 'x-----..', 'x---x---'],
      leads: ['brass', 'harmonica', 'whistle', 'strings'], comps: ['banjo', 'banjo', 'nylon'], basses: ['cbass', 'bass', 'tuba'], bass: ['gallopB'], comp: ['roll', 'gstrum'], compBy: { banjo: 'roll', nylon: 'gstrum' }, drums: 'gallop', range: [65, 84] },
    prairie: { bpb: 3, bpm: [102, 128], swing: [.5, .5], end: 'I', forms: ['ABA', 'ABA', 'AABA'], intro: 'I | I | V7 | V7', leap: 1,
      modes: [{ A: ['I | I | IV | I | I | I | V7 | V7 | I | I | IV | I | I | V7 | I | I', 'I | I | I | I7 | IV | IV | I | I | V7 | V7 | I | vi | II7 | V7 | I | I',
        'I | IV | I | I | I | IV | V7 | V7 | I | IV | I | vi | IV | V7 | I | I'],
      B: ['IV | IV | I | I | V7 | V7 | I | I7 | IV | IV | I | VI7 | II7 | V7 | I | V7', 'V7 | V7 | I | I | V7 | V7 | I | I7 | IV | IV | I | I | II7 | II7 | V7 | V7'] }],
      cells: ['x-----', 'x---x-', 'x-x-x-', 'x---xx', 'x--xx-', '.xx-x-', 'x-xxx-', 'x-x---'], cad: ['x-----', 'x---..', 'x-x---'],
      leads: ['harmonica', 'harmonica', 'whistle', 'strings'], leads2: ['honky', 'honky', 'strings', 'whistle', 'harmonica'], comps: ['nylon', 'nylon', 'honky'], basses: ['cbass', 'bass'], bass: ['oom', 'pick3'], comp: [''], drums: 'prairie', range: [65, 84] },
    swing: { bpb: 4, bpm: [120, 148], swing: [.62, .67], end: 'I6', forms: ['AABA', 'AABA', 'ABAB'], intro: 'I6 vi7 | ii7 V7 | I6 vi7 | ii7 V7', antic: 1,
      modes: [{ A: ['I6 | vi7 | ii7 | V7 | I6 | vi7 | ii7 V7 | I6', 'I6 VI7 | ii7 V7 | I6 I7 | IV6 iv6 | I6 VI7 | II7 V7 | I6 IV6 | I6',
        'IM7 | IM7 | II7 | II7 | ii7 | V7 | I6 | ii7 V7', 'I6 | I6 | ii7 | V7 | ii7 | V7 | I6 VI7 | ii7 V7'],
      B: ['III7 | III7 | VI7 | VI7 | II7 | II7 | V7 | V7', 'v7 | I7 | IVM7 | IVM7 | vi7 | II7 | ii7 | V7', 'IV6 | iv6 | I6 | I7 | IV6 | #ivo7 | ii7 | V7'] }],
      cells: ['x-xxx-x-', '.xxxx-x-', 'x-.xx-.x', 'xxxxxxx-', 'x--x--x-', 'x---.xxx', '.x-x-x--', 'x-x-x-x-', 'xxx-xxx-', 'x-xx-x-x'], cad: ['x-----..', 'x---x---', 'x--x----'],
      leads: ['grand', 'grand', 'grand', 'vibes', 'clar', 'brass', 'epiano'], comps: ['grand', 'epiano', 'nylon'], basses: ['bass'], bass: ['walk'], comp: ['charleston', 'push', 'four'], drums: 'swing', jazz: 1, range: [67, 86] },
    lounge: { bpb: 4, bpm: [78, 94], swing: [.6, .64], end: 'IM7', forms: ['ABA', 'AAB', 'ABA'], intro: 'IM7 | V7', antic: 1,
      modes: [{ A: ['IM7 | vi7 | ii7 | V7 | iii7 | VI7 | ii7 V7 | IM7', 'IM7 | I7 | IVM7 | iv6 | iii7 | VI7 | ii7 V7 | I6'],
        B: ['IVM7 | iv6 | iii7 | VI7 | ii7 | V7 | IM7 | ii7 V7', 'ii7 | V7 | IM7 | vi7 | ii7 | V7 | iii7 VI7 | ii7 V7'] },
      { minor: 1, intro: 'i7 | V7b9', A: ['i7 | iv7 | bVII7 | bIIIM7 | bVIM7 | iih7 | V7b9 | i7', 'i7 | i7 | iv7 | iv7 | iih7 | V7b9 | i7 | iih7 V7b9'],
        B: ['iv7 | bVII7 | bIIIM7 | bVIM7 | iih7 | V7b9 | i7 | V7b9', 'bVIM7 | bVIM7 | iv7 | iv7 | iih7 | iih7 | V7b9 | V7b9'] }],
      cells: ['x---x---', 'x--x--x-', 'x-----xx', '.x-x----', 'x-xxx---', '..xxx-x-', 'x---..xx', 'x-x---x-'], cad: ['x-------', 'x-----..', 'x---x---'],
      leads: ['epiano', 'epiano', 'grand', 'grand', 'grand', 'vibes', 'brass', 'flute'], comps: ['epiano', 'epiano', 'grand', 'organ'], basses: ['bass'], bass: ['two'], comp: ['pad', 'pad', 'arp'], drums: 'lounge', jazz: 1, range: [65, 84] },
    bossa: { bpb: 4, bpm: [124, 142], swing: [.5, .5], end: 'I6', forms: ['AABA', 'ABAB', 'AABA'], intro: 'IM7 | IM7 | ii7 | V7', antic: 1,
      modes: [{ A: ['IM7 | IM7 | II7 | II7 | ii7 | V7 | IM7 | ii7 V7', 'IM7 | vi7 | ii7 | V7 | IM7 | vi7 | ii7 V7 | I6'],
        B: ['IVM7 | bVII7 | IM7 | VI7 | ii7 | V7 | iii7 VI7 | ii7 V7', 'ii7 | V7 | IM7 | IM7 | iv7 | bVII7 | IM7 | V7'] },
      { minor: 1, intro: 'i7 | i7 | iih7 | V7b9', A: ['i7 | iih7 V7b9 | i7 | iih7 V7b9 | i7 | iv7 bVII7 | bIIIM7 | iih7 V7b9', 'i7 | i7 | iv7 | iv7 | iih7 | V7b9 | i7 | i7'],
        B: ['iv7 | bVII7 | bIIIM7 | bVIM7 | iih7 | V7b9 | i7 | V7b9', 'bIIIM7 | bIIIM7 | iv7 | bVII7 | bIIIM7 | bVIM7 | iih7 | V7b9'] }],
      cells: ['x--x--x-', 'x-----xx', '.x-x-x--', 'x---x-x-', 'x--x----', 'xx-x--x-', '.xx-x-x-', 'x-x--x--'], cad: ['x-------', 'x-----..', 'x--x----'],
      leads: ['grand', 'grand', 'epiano', 'flute', 'vibes', 'clar'], comps: ['nylon', 'nylon', 'epiano'], basses: ['bass'], bass: ['bossaB'], comp: ['bossaC'], drums: 'bossa', jazz: 1, range: [67, 86] },
    tango: { bpb: 4, bpm: [206, 234], swing: [.5, .5], end: 'i', stretch: 2, forms: ['AABA', 'ABA', 'AABA'], intro: 'i | i | V7b9 | V7b9',
      modes: [{ minor: 1, A: ['i | i | V7b9 | V7b9 | V7b9 | V7b9 | i | i', 'i | iv | V7b9 | i | i | iv | V7b9 | i', 'i | bVII | bVI | V7b9 | i | bVII | bVI V7b9 | i'],
        B: ['bIII | bVII7 | bIII | bIII | iv | i | iih7 V7b9 | i', 'iv | iv | i | i | V7b9 | V7b9 | i | V7b9', 'bVI | bVI | bIII | bIII | iih7 | V7b9 | i | V7b9'] }],
      cells: ['x--xx-x-', 'x-x-x-x-', 'xxxxx-x-', 'x---x---', 'x-----xx', 'x--x--x-', 'xxxxxxxx', 'x-xxx-x-'], cad: ['x-------', 'x---x---', 'x-x-x---'],
      leads: ['accordion', 'accordion', 'accordion', 'piano', 'piano', 'strings'], leads2: ['accordion', 'piano', 'strings', 'clar', 'pulse'], comps: ['piano'], basses: ['bass', 'piano'], bass: ['haba', 'marc'], comp: [''], drums: 'tango', range: [67, 86] },
    boogie: { bpb: 4, bpm: [138, 166], swing: [.6, .66], end: 'I7', forms: ['AAA'], intro: 'I7 | I7 | V7 | V7', blues: 1, riff: 1,
      modes: [{ A: ['I7 | IV7 | I7 | I7 | IV7 | IV7 | I7 | I7 | V7 | IV7 | I7 | I7 V7', 'I7 | I7 | I7 | I7 | IV7 | IV7 | I7 | I7 | V7 | IV7 | I7 | V7'], B: ['I7 | IV7 | I7 | I7 | IV7 | IV7 | I7 | I7 | V7 | IV7 | I7 | I7 V7'] }],
      cells: ['xxx-xxx-', 'x-x-x-xx', '.x.x.x.x', 'x--x--x-', 'xx-xx-x-', 'x-xxx-x-', 'x---..xx', 'xxxxx-x-'], cad: ['x-x-x---', 'x-----..', 'xxx-x---'],
      leads: ['honky', 'piano', 'piano', 'organ'], leads2: ['honky', 'piano', 'organ', 'brass', 'pulse'], comps: ['piano', 'piano', 'organ'], basses: ['bass', 'piano'], bass: ['boogieB'], comp: ['back', 'hold'], drums: 'boogie', range: [67, 86], orn: [.08, .45] },
    waltz: { bpb: 3, bpm: [150, 180], swing: [.5, .5], end: 'I', forms: ['AABA', 'ABA', 'AABA'], intro: 'I | I | V7 | V7',
      modes: [{ A: ['I | I | V7 | V7 | V7 | V7 | I | I | I | I | IV | IV | V7 | V7 | I | I', 'I | I | I | I | V7 | V7 | V7 | V7 | ii7 | V7 | I | vi | ii7 | V7 | I | I'],
        B: ['IV | IV | I | I | V7 | V7 | I | I7 | IV | IV | I | VI7 | ii7 | V7 | I | V7', 'vi | vi | III7 | III7 | vi | vi | II7 | V7 | I | I | IV | IV | V7 | V7 | I | V7'] },
      { minor: 1, intro: 'i | i | V7b9 | V7b9', A: ['i | i | V7b9 | V7b9 | V7b9 | V7b9 | i | i | iv | iv | i | i | V7b9 | V7b9 | i | i', 'i | i | iv | iv | V7b9 | V7b9 | i | i | iv | bVII7 | bIII | bVI | iih7 | V7b9 | i | i'],
        B: ['bIII | bIII | bVII7 | bVII7 | bVII7 | bVII7 | bIII | bIII | iv | iv | i | i | iih7 | V7b9 | i | V7b9'] }],
      cells: ['x-x-x-', 'x--xx-', 'xxxxxx', 'x---x-', 'x-xxx-', 'xxxxx-', '.xxxx-', 'x-x---'], cad: ['x-----', 'x---..', 'x-x---'],
      leads: ['accordion', 'accordion', 'accordion', 'piano', 'piano', 'flute', 'clar'], leads2: ['accordion', 'piano', 'flute', 'clar', 'vibes', 'pulse'], comps: ['piano', 'nylon'], basses: ['tuba', 'bass'], bass: ['oom'], comp: [''], drums: 'waltz', range: [69, 88] }
  };
  const STYLE_KEYS = Object.keys(STYLES);
  const GROUPS = { west: ['saloon', 'rag', 'gallop', 'prairie'] }, GROUP_KEYS = Object.keys(GROUPS);      // a choice of several styles that are drawn in turn
  const PIANOS = ['piano', 'honky', 'grand'];
  const HOUSE = ['saloon', 'rag', 'boogie', 'prairie'];      // the saloon piano on its own ('auto', a choice in the settings): stride, ragtime, boogie-woogie and a waltz
  const OPENER = 'boogie';                                   // switched on, the music opens with a boogie-woogie, wherever the chosen programme has one

  /* ---------- writing a piece ---------- */
  function compose(seed, want, opt) {              // opt.piano: for the saloon piano alone, whatever the style
    const R = mulberry(seed), ri = (a, b) => a + Math.floor(R() * (b - a + 1)), pick = a => a[Math.floor(R() * a.length)];
    const name = STYLE_KEYS.includes(want) ? want : pick(STYLE_KEYS), S = STYLES[name], mode = pick(S.modes), minor = !!mode.minor;
    const key = ri(0, 11), bpm = ri(S.bpm[0], S.bpm[1]), SB = S.bpb * 2, stepSec = 30 / bpm, swing = S.swing[0] + R() * (S.swing[1] - S.swing[0]);
    const P = { lead: pick(S.leads), comp: pick(S.comps), bass: pick(S.basses) };
    P.lead2 = S.leads2 ? pick(S.leads2) : pick(S.leads.filter(x => x !== P.lead));      // who plays the second strain; with leads2 it may be the same instrument again
    const alone = !!(opt && opt.piano);
    const light = alone || (!!S.solo && R() < S.solo);      // for the piano alone: no drums, and the bass is the pianist's left hand
    if (light) P.lead = P.lead2 = P.comp = P.bass = 'honky';      // alone means alone: no clarinet takes the second strain
    const bassPat = pick(S.bass), compPat = S.compBy ? S.compBy[P.comp] : pick(S.comp), boogieRun = pick([[0, 4, 7, 9, 10, 9, 7, 4], [0, 7, 9, 7, 10, 7, 9, 7], [0, 4, 7, 4, 9, 4, 7, 4]]);
    const tonic = chord(minor ? (name === 'lounge' || name === 'bossa' ? 'i7' : 'i') : S.end, key), dom = chord(minor ? 'V7b9' : 'V7', key);
    const lo = S.range[0], hi = P.lead === 'whistle' || P.lead2 === 'whistle' ? Math.min(S.range[1], 77) : S.range[1];      // whistling sounds an octave higher than written: the tune then stays lower, so that it does not get shrill
    const home = near(tonic.pc + Q[tonic.q].t[R() < .5 ? 2 : 1], (lo + hi) / 2 | 0, lo + 3, Math.min(hi, Math.max(hi - 5, lo + 14)));

    // the sections, and how long the piece gets: about a minute to a minute and a half
    const prog = { A: pick(mode.A), B: pick(mode.B) }, secLen = n => parseBars(prog[n], key, S.stretch).length, barSec = SB * stepSec;
    const form = pick(S.forms).split(''), len = () => form.reduce((s, n) => s + secLen(n), 0) * barSec;
    while (len() < 56) form.push(name === 'boogie' || form[form.length - 1] === 'B' ? 'A' : (form.filter(x => x === 'B').length < 2 ? 'B' : 'A'));
    while (form.length > 2 && len() > 96) form.splice(1, 1);
    if (form[form.length - 1] === 'B' && name !== 'boogie') form.push('A');
    const bars = [];
    parseBars(mode.intro || S.intro, key, 1).forEach((ch, k, a) => bars.push({ ch, name: 'intro', sec: -1, k, len: a.length }));
    form.forEach((n, si) => parseBars(prog[n], key, S.stretch).forEach((ch, k, a) => bars.push({ ch, name: n, sec: si, k, len: a.length })));
    for (let b = 0; b < bars.length; b++) {     // the last bar of a section: home on the tonic at the very end, otherwise a turn back into the next one
      const B = bars[b]; if (B.sec < 0 || B.k !== B.len - 1) continue;
      if (b === bars.length - 1) B.ch = [tonic];
      else if (B.ch.length === 1 && B.ch[0].pc === key) B.ch = [B.ch[0], dom];
    }
    bars.push({ ch: [tonic], name: 'end', sec: form.length, k: 0, len: 1 });
    const at = (B, st) => (B.ch.length === 1 ? B.ch[0] : SB === 6 ? B.ch[st < 4 ? 0 : 1] : B.ch[Math.min(B.ch.length - 1, Math.floor(st * B.ch.length / SB))]);

    const ev = [], push = (g, p, t, d, n, v, o) => {      // o: an ornament (a crushed note). Whistling lies an octave above the written tune.
      if (p === 'whistle' && g === 'ld' && typeof n === 'number') n += 12;
      ev.push(o ? { t, d, n, v: Math.max(.05, Math.min(1, v)), g, p, o } : { t, d, n, v: Math.max(.05, Math.min(1, v)), g, p });
    };
    const hit = (k, t, v) => { if (!light) ev.push({ t, d: 0, n: k, v, g: 'dr', p: '' }); };
    function voic(ch) {                          // a chord for the middle of the keyboard, three or four notes close together
      const t = Q[ch.q].t;
      const pcs = !S.jazz ? t : [t[1], t[3] === undefined ? t[2] : t[3], ch.q === '7b9' ? 1 : ['7', 'M7', '6', 'm7'].includes(ch.q) ? 2 : t[2]];
      return [...new Set(pcs.map(x => near(ch.pc + x, 62, 54, 71)))].sort((a, b) => a - b);
    }
    let lastBass = 43;
    const bassNote = (t, d, n, v) => { push('bs', P.bass, t, d, n, v); lastBass = n; };
    const ACC = {
      stride(b, B, nx) {                         // ragtime left hand: bass on one and three, the chord on two and four
        const c0 = at(B, 0), c1 = at(B, 4), r0 = near(c0.pc, 43, 36, 50), t0 = b * SB;
        const second = c1 !== c0 ? near(c1.pc, 43, 36, 50) : near(c0.pc + Q[c0.q].t[2], r0 - 5, 36, 50);
        bassNote(t0, 1.7, r0, .9); bassNote(t0 + 4, 1.7, second, .8);
        push('cp', P.comp, t0 + 2, light ? .9 : 1.2, voic(c0), .62); push('cp', P.comp, t0 + 6, light ? .9 : 1.2, voic(c1), .58);      // alone, the chords are struck short: it bounces
        if (nx && R() < (name === 'saloon' ? .32 : .2)) { const tg = near(nx.pc, second, 36, 50), dir = tg >= second ? -1 : 1; bassNote(t0 + 6, .95, tg + 2 * dir, .7); bassNote(t0 + 7, .95, tg + dir, .74); }
      },
      gallopB(b, B, nx) {                        // the riding figure: a firm step on every beat, root and fifth in turn (banjo, guitar and hooves add the two quick notes before the next beat)
        for (let q = 0; q < 4; q++) {
          const c = at(B, q * 2), r = near(c.pc, 41, 36, 48), t0 = b * SB + q * 2;
          bassNote(t0, .95, q % 2 && c === at(B, 0) ? near(c.pc + Q[c.q].t[2], r - 5, 36, 50) : r, q % 2 ? .78 : .92);
          if (q === 3 && nx && nx.pc !== c.pc && R() < .4) { const from = lastBass, tg = near(nx.pc, from, 36, 50), dir = from <= tg ? -1 : 1; bassNote(t0 + 1, .5, tg + 2 * dir, .6); bassNote(t0 + 1.5, .5, tg + dir, .66); }
        }
      },
      pick3(b, B) {                              // cowboy waltz, second manner: the bass on one, then the guitar picks the chord note by note
        const c = at(B, 0), t0 = b * SB;
        bassNote(t0, 2.6, near(c.pc, 43, 36, 50), .88);
        [0, 1, 2, 1, 2].forEach((x, i) => { const v = voic(at(B, 1 + i)); push('cp', P.comp, t0 + 1 + i, 1.4, v[Math.min(x, v.length - 1)], i % 2 ? .5 : .58); });
      },
      walk(b, B, nx) {                           // swing: four notes to the bar that lead into the next chord
        for (let q = 0; q < 4; q++) {
          const ch = at(B, q * 2), before = q ? at(B, q * 2 - 2) : null, after = q < 3 ? at(B, q * 2 + 2) : nx, t = Q[ch.q].t, prev = lastBass;
          let n;
          if (q === 0 || ch !== before) n = near(ch.pc, prev, 36, 55);
          else if (after && (after !== ch || q === 3)) { const tg = near(after.pc, prev, 36, 55); n = R() < .3 ? near(after.pc + 7, prev, 36, 55) : tg + (prev <= tg ? -1 : 1); }
          else n = near(ch.pc + (q === 1 ? pick([t[1], t[2], 2]) : pick([t[2], t[1], t[3] === undefined ? 9 : t[3]])), prev, 36, 55);
          if (n === prev) n = near(ch.pc + t[2], prev + 5, 36, 55);
          bassNote(b * SB + q * 2, 1.9, n, q % 2 ? .76 : .88);
        }
      },
      two(b, B, nx) {                            // slow pieces: root and fifth, two notes to the bar
        const c0 = at(B, 0), c1 = at(B, 4), r = near(c0.pc, lastBass, 36, 53), t0 = b * SB;
        bassNote(t0, 3.7, r, .86);
        bassNote(t0 + 4, nx && R() < .35 ? 2.8 : 3.7, c1 !== c0 ? near(c1.pc, r, 36, 53) : near(c0.pc + Q[c0.q].t[2], r - 5, 36, 53), .76);
        if (nx && ev[ev.length - 1].d < 3) { const tg = near(nx.pc, lastBass, 36, 53); bassNote(t0 + 7, .95, tg + (lastBass <= tg ? -1 : 1), .62); }
      },
      bossaB(b, B, nx) {
        const c0 = at(B, 0), c1 = at(B, 4), r = near(c0.pc, 43, 36, 53), t0 = b * SB;
        const f = c1 !== c0 ? near(c1.pc, r, 36, 53) : near(c0.pc + Q[c0.q].t[2], r - 5, 36, 53);
        bassNote(t0, 2.7, r, .86); bassNote(t0 + 3, .9, r, .58); bassNote(t0 + 4, 2.7, f, .78); bassNote(t0 + 7, .9, nx ? near(nx.pc, f, 36, 53) : f, .6);
      },
      haba(b, B) {                               // tango: the habanera figure, long - short - long - long
        const c = at(B, 0), c2 = at(B, 4), r = near(c.pc, 41, 36, 48), r2 = near(c2.pc, 41, 36, 48), t0 = b * SB;
        bassNote(t0, 2.6, r, .95); bassNote(t0 + 3, .9, near(c.pc + Q[c.q].t[2], r + 7, 38, 57), .66);
        bassNote(t0 + 4, 1.7, c2 === c ? near(c.pc, r + 12, 43, 60) : r2, .8); bassNote(t0 + 6, 1.7, near(c2.pc + Q[c2.q].t[2], r2 + 7, 38, 57), .74);
        if (B.k % 4 === 0) push('cp', P.comp, t0, .8, voic(c), .7);
        push('cp', P.comp, t0 + 4, .7, voic(c2), .52); push('cp', P.comp, t0 + 6, .7, voic(c2), .5);
      },
      marc(b, B) {                               // tango marcato: four firm steps to the bar
        for (let q = 0; q < 4; q++) {
          const c = at(B, q * 2), r = near(c.pc, 41, 36, 48), t0 = b * SB;
          bassNote(t0 + q * 2, 1.1, q === 2 && c === at(B, 0) ? near(c.pc + Q[c.q].t[2], r - 5, 36, 50) : r, q % 2 ? .72 : .92);
          push('cp', P.comp, t0 + q * 2, .6, voic(c), q === 0 ? .66 : .5);
        }
      },
      boogieB(b, B) {                            // boogie-woogie: eight to the bar
        for (let st = 0; st < 8; st++) {
          const c = at(B, st), r = near(c.pc, 41, 36, 47), two = B.ch.length > 1;
          bassNote(b * SB + st, .92, r + boogieRun[two ? st % 4 : st], st % 2 ? .6 : .8);
        }
      },
      oom(b, B) {                                // waltz: bass on one, the chord on two and three
        const c = at(B, 0), r = near(c.pc, 43, 36, 50), t0 = b * SB, alt = B.k % 2 === 1 && bars[b - 1] && at(bars[b - 1], 0).pc === c.pc && at(bars[b - 1], 0).q === c.q;
        bassNote(t0, 1.8, alt ? near(c.pc + Q[c.q].t[2], r - 5, 36, 50) : r, .9);
        push('cp', P.comp, t0 + 2, 1.3, voic(c), .58); push('cp', P.comp, t0 + 4, 1.3, voic(at(B, 4)), .52);
      }
    };
    const COMP = {
      charleston(b, B) { push('cp', P.comp, b * SB, 2.6, voic(at(B, 0)), .6); push('cp', P.comp, b * SB + 3, 1, voic(at(B, 3)), .5); },
      push(b, B, nx) { push('cp', P.comp, b * SB + 3, 1.6, voic(at(B, 3)), .56); push('cp', P.comp, b * SB + 7, 1, voic(nx || at(B, 7)), .54); },
      four(b, B) { for (let q = 0; q < 4; q++) push('cp', P.comp, b * SB + q * 2, .7, voic(at(B, q * 2)), q % 2 ? .56 : .42); },
      pad(b, B) { const two = B.ch.length > 1; push('cp', P.comp, b * SB, two ? 3.8 : 7.6, voic(at(B, 0)), .52); if (two) push('cp', P.comp, b * SB + 4, 3.7, voic(at(B, 4)), .48); },
      bossaC(b, B, nx) { for (const st of (b % 2 === 0 ? [0, 3, 6] : [2, 5])) push('cp', P.comp, b * SB + st, 1.5, voic(at(B, st)), .52); },
      back(b, B) { push('cp', P.comp, b * SB + 2, 1, voic(at(B, 2)), .56); push('cp', P.comp, b * SB + 6, 1, voic(at(B, 6)), .56); },
      hold(b, B) { push('cp', P.comp, b * SB, 3.2, voic(at(B, 0)), .5); if (B.ch.length > 1) push('cp', P.comp, b * SB + 4, 3, voic(at(B, 4)), .5); },
      arp(b, B) {                                // the chord note by note, up and down, the way a sequencer of the time played it
        for (let st = 0; st < SB; st++) { const v = voic(at(B, st)); push('cp', P.comp, b * SB + st, 2.2, v[[0, 1, 2, 1][st % 4] % v.length], st % 4 === 0 ? .46 : .36); }
      },
      gstrum(b, B) {                             // the guitar strikes the two quick notes of the riding figure
        for (let q = 0; q < 4; q++) { const t0 = b * SB + q * 2, v = voic(at(B, q * 2 + 1)); push('cp', P.comp, t0 + 1, .5, v, .5); push('cp', P.comp, t0 + 1.5, .5, v, .58); }
      },
      roll(b, B) {                               // a banjo roll: sixteenth notes through the chord, the riding figure a little louder
        for (let k = 0; k < 16; k++) { const v = voic(at(B, k / 2)); push('cp', P.comp, b * SB + k / 2, .5, v[[0, 2, 1, 2][k % 4] % v.length], k % 4 === 0 ? .52 : k % 4 === 1 ? .28 : .42); }
      }
    };
    const introRun = alone ? ri(1, 2) : ri(0, 2);
    const DRUMS = {
      rag(t0) { if (light) return; hit('kick', t0, .4); hit('brush', t0 + 2, .5); hit('kick', t0 + 4, .34); hit('brush', t0 + 6, .5); },
      swing(t0, B) {
        for (const [st, v] of [[0, .5], [2, .62], [3, .4], [4, .5], [6, .62], [7, .4]]) hit('ride', t0 + st, v);
        hit('hat', t0 + 2, .5); hit('hat', t0 + 6, .5); hit('kick', t0, .3); hit('kick', t0 + 4, .22);
        if (B.k === B.len - 1) { hit('snare', t0 + 5, .36); hit('snare', t0 + 6, .5); hit('snare', t0 + 7, .66); } else if (R() < .3) hit('snare', t0 + pick([3, 5, 7]), .3);
      },
      lounge(t0) { for (let q = 0; q < 4; q++) hit('brush', t0 + q * 2, q % 2 ? .6 : .36); hit('kick', t0, .3); hit('hat', t0 + 2, .3); hit('hat', t0 + 6, .3); },
      bossa(t0, B, b) {
        for (let st = 0; st < 8; st++) hit('shaker', t0 + st, st % 2 ? .5 : .32);
        for (const st of [0, 3, 4, 7]) hit('kick', t0 + st, st % 4 ? .28 : .42);
        for (const st of (b % 2 === 0 ? [0, 3, 6] : [2, 5])) hit('rim', t0 + st, .6);
      },
      tango(t0, B) { if (B.k % 2 === 0) hit('tom', t0, .4); if (B.k === B.len - 1) for (let st = 4; st < 8; st++) hit('snare', t0 + st, .26 + (st - 4) * .12); },
      boogie(t0, B) {
        for (let st = 0; st < 8; st++) hit('hat', t0 + st, st % 2 ? .3 : .5);
        hit('kick', t0, .6); hit('kick', t0 + 4, .5); hit('snare', t0 + 2, .6); hit('snare', t0 + 6, .62);
        if (B.k === B.len - 1) { hit('snare', t0 + 5, .4); hit('snare', t0 + 7, .52); hit('tom', t0 + 7, .4); }
      },
      waltz(t0, B) { hit('kick', t0, .38); hit('brush', t0 + 2, .46); hit('brush', t0 + 4, .42); if (B.k % 8 === 0) hit('ting', t0, .4); },
      gallop(t0, B) {                            // hooves: a wood block on the beat and two lighter ones before the next, a tambourine on two and four
        for (let q = 0; q < 4; q++) { hit('block', t0 + q * 2, q % 2 ? .5 : .62); hit('blockLo', t0 + q * 2 + 1, .36); hit('blockLo', t0 + q * 2 + 1.5, .44); }
        hit('kick', t0, .34); hit('kick', t0 + 4, .28); hit('tamb', t0 + 2, .4); hit('tamb', t0 + 6, .44);
        if (B.k === B.len - 1 && B.name !== 'intro') for (let x = 0; x < 4; x++) hit('snare', t0 + 6 + x * .5, .24 + x * .1);
      },
      prairie(t0, B) { hit('brush', t0 + 2, .34); hit('brush', t0 + 4, .3); if (B.k % 4 === 0) hit('kick', t0, .26); }
    };

    /* the tune: a few motifs of two bars each (a rhythm and a line that rises and falls), repeated and varied the way
       songs do it; where the chord changes the same line is fitted to the new chord */
    function unit(cad) {
      const cells = cad ? [pick(S.cells), pick(S.cad)] : [pick(S.cells), pick(S.cells)], n = cellNotes(cells[0]).length + cellNotes(cells[1]).length;
      const shape = pick(['arch', 'arch', 'fall', 'rise', 'wave']), d = [0];
      for (let i = 1; i < n; i++) {
        const ph = i / n, up = shape === 'arch' ? ph < .5 : shape === 'rise' ? true : shape === 'fall' ? false : Math.floor(ph * 4) % 2 === 0, r = R();
        d.push(S.leap ? (r < .08 ? 0 : r < .2 ? (up ? 3 : -3) : r < .3 ? (up ? -1 : 1) : r < .62 ? (up ? 2 : -2) : (up ? 1 : -1))      // wider steps: thirds, fourths and fifths, as in a bugle call or a cowboy song
          : (r < .1 ? 0 : r < .2 ? (up ? 3 : -3) : r < .32 ? (up ? -1 : 1) : r < .5 ? (up ? 2 : -2) : (up ? 1 : -1)));
      }
      return { cells, d, cad: cad || 0, lift: 0 };
    }
    const vary = u => { const d = u.d.slice(); for (let i = Math.max(1, d.length - 3); i < d.length; i++) d[i] = pick([-2, -1, 1, 2]); return { cells: u.cells, d, cad: 0, lift: u.lift }; };
    function makeTune(nBars, lift) {
      const U = nBars / 2, a = unit(), b = unit(), c = unit(), a2 = vary(a), half = unit(1), full = unit(2);
      b.lift = 3; c.lift = -2;
      const plan = U === 4 ? [a, a2, b, full] : U === 8 ? [a, b, a2, half, a, b, c, full] : U === 6 ? [a, a2, a, a2, b, full] : null;
      const out = plan || Array.from({ length: U }, (_, i) => (i === U - 1 ? full : i % 4 === 3 ? half : i % 2 ? b : a));
      return out.map(u => Object.assign({}, u, { lift: u.lift + (lift || 0) }));
    }
    const ladders = {};
    function ladder(ch) {                        // the notes a tune may use over this chord, low to high; strong = notes of the chord itself
      const id = ch.pc + ch.q; if (ladders[id]) return ladders[id];
      const t = Q[ch.q].t.map(x => (ch.pc + x) % 12), w = (S.blues ? [0, 3, 5, 6, 7, 10].map(x => (key + x) % 12) : Q[ch.q].w.map(x => (ch.pc + x) % 12)), L = { n: [], strong: [] };
      for (let m = lo - 4; m <= hi + 4; m++) { const pc = m % 12, s = t.includes(pc); if (s || w.includes(pc)) { L.n.push(m); L.strong.push(s); } }
      return (ladders[id] = L);
    }
    function playTune(tune, bar0, patch, o) {
      const sustained = !!PATCH[patch].hold; let prev = home;
      tune.forEach((u, ui) => {
        let di = 0, flip = 1, dir = 1; prev = home + u.lift;
        u.cells.forEach((cell, k) => {
          const b = bar0 + ui * 2 + k, B = bars[b], notes = cellNotes(cell);
          notes.forEach(([st, du], ni) => {
            const last = u.cad && k === 1 && ni === notes.length - 1, nb = bars[b + 1];
            const ch = S.antic && st === SB - 1 && nb ? nb.ch[0] : at(B, st), L = ladder(ch), step = u.d[di++] * flip;
            let i = 0; for (let x = 1; x < L.n.length; x++) if (Math.abs(L.n[x] - prev) < Math.abs(L.n[i] - prev)) i = x;
            i += step; if (step) dir = step > 0 ? 1 : -1;
            if (i < 0 || L.n[Math.max(0, Math.min(L.n.length - 1, i))] < lo) { i = L.n.findIndex(x => x >= lo); flip = -flip; dir = 1; }
            else if (i >= L.n.length || L.n[i] > hi) { i = L.n.length - 1; while (L.n[i] > hi) i--; flip = -flip; dir = -1; }
            if (!S.riff && L.n[i] === prev && du < 2 && L.n[i + dir] !== undefined) i += dir;
            if (last && u.cad === 2) { let bi = -1; for (let x = 0; x < L.n.length; x++) if (L.n[x] % 12 === ch.pc && L.n[x] >= lo && L.n[x] <= hi && (bi < 0 || Math.abs(L.n[x] - L.n[i]) < Math.abs(L.n[bi] - L.n[i]))) bi = x; if (bi >= 0) i = bi; }
            else if ((du >= 2 || st % 4 === 0 || last) && !L.strong[i]) {
              for (const x of [i + dir, i - dir, i + 2 * dir, i - 2 * dir]) if (L.strong[x] && L.n[x] >= lo && L.n[x] <= hi) { i = x; break; }
            }
            const n = L.n[i], t = b * SB + st, d = sustained ? Math.max(.6, du - .14) : name === 'tango' && du === 1 ? .62 : du;
            const v = o.vel * (st === 0 ? 1 : st % 2 === 0 ? .93 : .85), pn = n + 12 * (o.up || 0);      // three fixed loudnesses, as a sequencer plays them
            if (o.grace && !last && du <= 2 && st % 2 === 0 && R() < o.grace) push('ld', patch, t - .25, .25, pn - 1, v * .6, 1);      // a crushed note: the key a semitone below, struck just before
            else if (o.roll && du >= 2 && st >= 2 && st % 2 === 0 && at(B, st - 1) === ch && R() < o.roll) {      // a rolled chord: the notes of the chord below the tune, one after the other, quickly up into it
              const below = []; for (let x = i - 1; x >= 0 && below.length < 3 && n - L.n[x] <= 12; x--) if (L.strong[x]) below.unshift(L.n[x]);
              if (below.length >= 2) below.forEach((m, k) => push('ld', patch, t - (below.length - k) * .25, .25, m, v * (.5 + .08 * k), 2));
            }
            if (o.trem && du >= 3 && at(B, st + du - .5) === ch && R() < o.trem) {      // a long note becomes a tremolo between two octaves, the way a saloon pianist holds it (not across a change of chord: a held note may stay, a struck one would clash)
              const other = o.klimp ? pn + 12 : pn - 12;      // alone: the tune and the key an octave above; with a band: the two hands
              for (let k = 0, K = du * 2 - 1; k < K; k++) push('ld', patch, t + k * .5, k === K - 1 ? 1 : .5, k % 2 ? other : pn, v * (k === 0 ? 1 : k % 2 ? .6 : .76));
            } else if (o.trill && du >= 4 && L.n[i + 1] !== undefined && L.n[i + 1] - n <= 2 && at(B, st + 1.5) === ch && R() < o.trill) {      // a trill with the note above, then the note is held
              for (let k = 0; k < 4; k++) push('ld', patch, t + k * .5, .5, k % 2 ? L.n[i + 1] : pn, v * (k ? .7 : 1));
              push('ld', patch, t + 2, d - 2, pn, v * .8); push('ld', patch, t + 2, d - 2, pn + 12, v * .4);
            } else {
              push('ld', patch, t, d, pn, v * (o.klimp && o.top ? .62 : 1));
              if (o.klimp) push('ld', patch, t, d, pn + 12, v * (o.top ? 1 : .46));      // the right hand in octaves: the tune and the key an octave above, which glitters; in the second strain the upper one leads
              else if (o.oct && (du >= 2 || st % 2 === 0)) push('ld', patch, t, d, pn - 12, v * .5);
              if (o.harm && du >= 3) { let x = i - 1; while (x > 0 && (!L.strong[x] || n - L.n[x] < 3)) x--; if (L.strong[x] && n - L.n[x] <= 9) push('ld', patch, t, d, L.n[x], v * .5); }
              if (o.fill && last && du >= 3 && R() < o.fill) {      // the phrase is over and the hand is free: a little run up the chord, high on the keyboard
                const tones = []; for (let m = n + 13; m <= Math.min(hi + 12, n + 29); m++) if (Q[ch.q].t.includes((((m - ch.pc) % 12) + 12) % 12)) tones.push(m);
                for (let k = 0, K = Math.min(tones.length, 5, Math.floor((du - 1) * 2)); k < K; k++) {
                  if (at(B, st + 1 + k * .5) !== ch) break;
                  push('ld', patch, t + 1 + k * .5, k === K - 1 ? 1 : .5, tones[k], v * (.5 + .07 * k));
                }
              }
            }
            prev = n;
          });
        });
      });
    }

    // put it together, bar by bar
    const tunes = {}, seen = {};
    for (let b = 0; b < bars.length; b++) {
      const B = bars[b], nx = bars[b + 1] ? bars[b + 1].ch[0] : null, t0 = b * SB;
      if (B.name === 'end') {
        const v = voic(tonic), r = near(tonic.pc, 41, 36, 50), top = near(tonic.pc, home, lo, hi);
        if (name === 'tango') {                  // a tango ends on two chords: dominant, then home
          push('cp', P.comp, t0, 1.2, voic(dom), 1); bassNote(t0, 1.2, near(dom.pc, 41, 36, 50), 1); push('ld', P.lead, t0, 1.2, near(dom.pc + 4, home, lo, hi), .9);
          push('cp', P.comp, t0 + 2, 1.6, v, .74); bassNote(t0 + 2, 1.6, r, .8); push('ld', P.lead, t0 + 2, 1.6, top, .7); hit('tom', t0, .6); hit('tom', t0 + 2, .4);
        } else if (name === 'gallop') {          // rides out: the riding figure once more, then the last chord
          bassNote(t0, .9, r, .9); bassNote(t0 + 1, .45, r, .6); bassNote(t0 + 1.5, .45, r, .7); bassNote(t0 + 2, 4, r, .95);
          push('cp', P.comp, t0, .9, v, .7); push('cp', P.comp, t0 + 2, 4, v, .8);
          push('ld', P.lead, t0, 1.8, near(tonic.pc + Q[tonic.q].t[2], top - 6, lo, hi), .8); push('ld', P.lead, t0 + 2, 4, top, .9);
          hit('block', t0, .6); hit('blockLo', t0 + 1, .4); hit('blockLo', t0 + 1.5, .46); hit('block', t0 + 2, .66); hit('kick', t0 + 2, .5); hit('tamb', t0 + 2, .5);
        } else if (name === 'rag' || name === 'boogie' || name === 'saloon') {   // a short tag: home, dominant, home
          push('cp', P.comp, t0, .9, v, .7); bassNote(t0, .9, r, .86); push('cp', P.comp, t0 + 2, .9, voic(dom), .7); bassNote(t0 + 2, .9, near(dom.pc, r, 36, 50), .82);
          push('cp', P.comp, t0 + 4, 3, v, .82); bassNote(t0 + 4, 3, r, .92); push('ld', P.lead, t0 + 4, 3, top, .85); hit('kick', t0 + 4, .6);
          if (light) push('ld', P.lead, t0 + 6, 1.5, Math.min(hi + 12, top + 12), .55);      // and one bright note far up to finish
        } else {
          push('cp', P.comp, t0, SB - 1.5, v, .6); bassNote(t0, SB - 1.5, r, .86); push('ld', P.lead, t0, SB - 1.5, top, .76);
          v.forEach((n, i) => push('ld', P.lead2, t0 + 1 + i, 2.2, n + 12, .42)); if (name !== 'prairie') hit('ride', t0, .5); hit('kick', t0, name === 'prairie' ? .26 : .4);
        }
        continue;
      }
      const useBass = B.name === 'B' && S.bass.length > 1 ? S.bass[(S.bass.indexOf(bassPat) + 1) % S.bass.length] : bassPat;
      ACC[useBass](b, B, nx);
      if (compPat) COMP[compPat](b, B, nx);
      DRUMS[S.drums](t0, B, b);
      if (B.name === 'intro') {
        if (name === 'gallop' && B.k >= 2) {                     // a horn call over the hooves: the notes of the chord, as a bugle has them
          const c = B.ch[0], t3 = Q[c.q].t, root = near(c.pc, home, hi - 18, hi - 7), below = root - 12 + t3[2], first = P.lead === 'whistle' && below < 60 ? root : below;      // (nobody whistles that low: then the call starts on the key note)
          if (B.k === 2) for (const [st, d, n] of [[0, 1, first], [1, .5, first], [1.5, .5, first], [2, 2, root], [4, 2, root + t3[1]], [6, 2, root]]) push('ld', P.lead, t0 + st, d * .95, n, .7);
          else push('ld', P.lead, t0, 6, root + t3[2], .74);
        }
        if ((name === 'rag' || name === 'saloon') && introRun && B.k < 2) {              // a run in octaves over the waiting chord, down or up
          const L = ladder(B.ch[0]), top = L.n.findIndex(x => x >= hi - 2 - B.k * 7), bottom = L.n.findIndex(x => x >= lo + B.k * 6);
          for (let st = 0; st < 8; st++) { const n = L.n[introRun === 1 ? Math.max(0, top - st) : Math.min(L.n.length - 1, bottom + st)]; push('ld', P.lead, t0 + st, 1, n, .7); push('ld', P.lead, t0 + st, 1, n - 12, .4); }
        }
        continue;
      }
      if (B.k === 0) {                           // a section begins: its tune, played by the instrument that has its turn
        const first = !seen[B.name], rep = (seen[B.name] = (seen[B.name] || 0) + 1);
        const solo = rep >= 3 || (name === 'boogie' && rep >= 2), id = solo ? B.name + B.sec : B.name;
        if (!tunes[id]) tunes[id] = makeTune(B.len, B.name === 'B' ? 3 : solo ? 2 : 0);
        const patch = B.name === 'B' || (rep === 2 && R() < .6) ? P.lead2 : P.lead;
        const pno = PIANOS.includes(patch), orn = pno && (S.orn || alone) ? (S.orn || [.12, .5]) : [0, 0], klimp = light && pno;      // klimp: the piano is alone, and its right hand has more to do
        playTune(tunes[id], b, patch, { vel: .8, oct: pno && name !== 'boogie', harm: !first && R() < .6, up: !klimp && S.hiB && B.name === 'B' ? 1 : 0, grace: orn[0], trem: orn[1],
          klimp, top: klimp && (B.name === 'B' || (rep >= 2 && R() < .4)), roll: klimp ? (S.bpb === 3 ? .3 : .24) : 0, trill: klimp ? .4 : 0, fill: klimp ? .8 : 0 });
      }
    }
    ev.sort((x, y) => x.t - y.t);
    const steps = bars.length * SB;
    return { name, key, minor, bpm, bpb: S.bpb, SB, stepSec, swing, lag: (swing - .5) * 2 * stepSec, steps, dur: steps * stepSec + 1.1, bars: bars.length, intro: bars.findIndex(B => B.sec >= 0), form: form.join(''), patches: P, solo: light, alone, room: light && PIANOS.includes(P.lead) ? 'saloon' : '', ev, seed,
      grid: bars.map(B => B.ch.map(c => ({ pc: c.pc, q: c.q, t: Q[c.q].t, w: Q[c.q].w }))) };
  }
  // where a step lies in time: an eighth note is stepSec long, and in swing the off-beat one comes late
  function toSec(sg, step) {
    const w = Math.floor(step + 1e-9), fr = step - w, a = w * sg.stepSec + (w % 2 ? sg.lag : 0);
    return fr < 1e-9 ? a : a + fr * ((w + 1) * sg.stepSec + ((w + 1) % 2 ? sg.lag : 0) - a);
  }

  /* ---------- the instruments ----------
     w: wave of the sounding oscillator. fm: [ratio, index at the start, index later, seconds]: a second oscillator bends
     the first, the way the sound chips of the time did it; much index is a bright sound. a: attack, dec: how fast the note
     falls to `sus` times its loudness, rel: fading after the note ends. twin: a second, slightly detuned oscillator (cents);
     twinG: how loud it is beside the first (1 if not given: the two then cancel each other for a moment whenever they beat).
     vib: [times a second, cents, seconds before it sets in]. hold: the sound lasts as long as the note is held. g: loudness.
     fall: a held note goes on dying away, as a piano string does (seconds). wild: every key is out of tune by its own amount,
     as on a saloon piano nobody has tuned for years. scoop: [cents, seconds]: the note is reached from below, as on a
     harmonica. more: further sounds struck together with this one (the tine of the e-piano). pf: a piano, see below. */
  const PATCH = {
    epiano: { w: 'sine', fm: [1, 2.2, .35, .14], a: .004, dec: .7, sus: .22, rel: .16, g: .42, more: [{ w: 'sine', fm: [14, .9, 0, .05], a: .001, dec: .16, sus: 0, rel: .06, g: .1 }] },      // with the bell-like tine of the FM pianos of the eighties
    piano: { pf: { apart: 4, sour: 0, three: 0, bright: .5, ring: 1.1, zing: .2, hold: .45, drop: .07, rel: .045, knock: .5, stretch: [3, 6, 10] }, g: .35 },
    grand: { pf: { apart: 3, sour: 0, three: 0, bright: .4, ring: 3.4, zing: .3, hold: .8, drop: .1, rel: .07, knock: .35, stretch: [3, 6, 10] }, g: .28 },      // for slow pieces: it rings on
    honky: { pf: { apart: 24, sour: 6, three: 1, bright: 1, ring: 1.15, zing: .2, hold: .5, drop: .06, rel: .04, knock: 1, tack: 2.2, stretch: [6, 12, 18] }, g: .21 },      // the saloon piano: of the three strings of a key one has drifted far away and one a little, every key is off by its own amount, and the hammers are hard
    banjo: { w: 'sine', fm: [3, 2.4, .25, .03], a: .001, dec: .22, sus: 0, rel: .06, g: .44 },
    harmonica: { w: 'pulse', lp: 2500, a: .035, dec: .2, sus: .86, rel: .09, g: .4, twin: 7, twinG: .45, vib: [5.6, 13, .26], scoop: [-45, .08], hold: 1 },
    whistle: { w: 'sine', fm: [1, .14, .14, 1], a: .045, dec: .2, sus: .94, rel: .1, g: .27, vib: [5.8, 15, .22], scoop: [-35, .07], hold: 1 },
    vibes: { w: 'sine', fm: [4, .9, 0, .05], a: .002, dec: .75, sus: 0, rel: .3, g: .49 },
    nylon: { w: 'triangle', fm: [3, .8, 0, .035], a: .002, dec: .28, sus: 0, rel: .12, g: .9 },
    clar: { w: 'square', lp: 1900, a: .022, dec: .2, sus: .8, rel: .07, g: .28, vib: [5.2, 7, .2], hold: 1 },
    pulse: { w: 'pulse', lp: 5200, a: .004, dec: .12, sus: .7, rel: .05, g: .46, vib: [6, 6, .16], hold: 1 },
    brass: { w: 'sine', fm: [1, .5, 2.4, .05], lp: 3000, a: .03, dec: .3, sus: .85, rel: .08, g: .29, vib: [5.4, 9, .22], hold: 1 },
    flute: { w: 'sine', fm: [1, .25, .25, 1], a: .05, dec: .3, sus: .9, rel: .1, g: .36, vib: [5, 8, .16], hold: 1 },
    accordion: { w: 'sawtooth', lp: 2600, a: .03, dec: .3, sus: .9, rel: .07, g: .29, twin: 13, hold: 1 },
    strings: { w: 'sawtooth', lp: 3200, a: .07, dec: .3, sus: .9, rel: .14, g: .41, vib: [5.8, 13, .12], hold: 1 },
    organ: { w: 'triangle', a: .006, dec: .3, sus: 1, rel: .05, g: .23, twin: 1200, vib: [6.3, 5, 0], hold: 1 },
    bass: { w: 'sine', fm: [1, 1.7, .3, .07], a: .005, dec: .45, sus: .3, rel: .07, g: .55 },
    tuba: { w: 'sawtooth', lp: 520, a: .02, dec: .3, sus: .8, rel: .06, g: .4, hold: 1 },
    cbass: { w: 'triangle', a: .004, dec: .3, sus: .85, rel: .04, g: .48, hold: 1 }
  };
  const mtof = m => 440 * Math.pow(2, (m - 69) / 12);
  /* ---------- the piano ----------
     A struck string is not one sound that fades. The hammer knocks; the high overtones flash up and are gone within a fraction of a
     second; the low ones stay and die slowly, the sooner the higher the key. Every key has two or three strings. On a piano that is
     looked after they agree. On a saloon piano they have drifted apart, each key by its own amount, and that jangle is its sound.
     pf: apart: cents between the strings of a key. sour: how far a whole key may be off. three: three strings from the middle of the
     keyboard up. bright: how much the high overtones add at the stroke. ring, zing: seconds the low and the high overtones last at
     the low end of the keyboard. hold, drop: the level the sound falls to right after the stroke, and how fast. rel: the damper.
     knock: the hammer. tack: the tick of a hammer that has gone hard with the years. stretch: cents by which the high overtones lie above the pure ones (a stiff string), for the low, the middle
     and the high part of the keyboard. */
  function pianoWaves(ctx) {
    // overtone n with strength a; the phases are scattered so that the peaks of the overtones do not all fall on one moment
    const wave = (from, amps) => { const N = from + amps.length, re = new Float32Array(N), im = new Float32Array(N); amps.forEach((a, i) => { const n = from + i, ph = n * n * .7; re[n] = a * Math.sin(ph); im[n] = a * Math.cos(ph); }); return ctx.createPeriodicWave(re, im, { disableNormalization: true }); };
    const fall = (from, count, slope, lvl) => Array.from({ length: count }, (_, i) => lvl * Math.pow(from / (from + i), slope) * ((from + i) % 8 === 0 ? .3 : 1));      // every eighth overtone is weak: the hammer strikes the string at an eighth of its length
    // What rings on (body): low keys have a weak fundamental and many overtones, high keys little more than the fundamental.
    // What flashes up at the stroke and is gone (ring): everything above that; on the high keys it starts with the second overtone, which is why they go "plink"
    return { body: [wave(1, [.5, .9, .7, .46, .3, .2, .13]), wave(1, [1, .58, .32, .17, .08]), wave(1, [1, .26, .06])],
      ring: [wave(8, fall(8, 18, 1, .34)), wave(5, fall(5, 14, 1.1, .32)), wave(2, [.34, .24, .16, .1, .06, .04])] };
  }
  const keyHash = (n, k) => Math.abs(Math.sin(n * 12.9898 + k * 78.233) * 43758.5453) % 1;      // a fixed number between 0 and 1 for every key: the same key is always out of tune in the same way
  function piano(rg, P, notes, t, d, v, dest) {
    const ctx = rg.ctx, K = P.pf, W = rg.pw || (rg.pw = pianoWaves(ctx)), list = typeof notes === 'number' ? [notes] : notes;
    const end = t + Math.max(.05, d), stop = end + K.rel * 5.5 + .01, peak = v * P.g / Math.sqrt(list.length), a = .002;      // stop: the damper has taken the sound away (to a 250th); what sounds no longer is not computed any longer
    for (const n of list) {
      const f = mtof(n), reg = n < 50 ? 0 : n <= 76 ? 1 : 2, up = Math.max(0, n - 36), tBody = K.ring * Math.pow(2, -up / 22), tRing = K.zing * Math.pow(2, -up / 26);
      // the strings of this key: how far apart, and how far the whole key is off. On the saloon piano the strings have drifted by so and so
      // many cents all over the keyboard (less high up, where it would only rattle): the higher the key, the faster it beats. On a piano that
      // is looked after the tuner leaves less than one beat a second everywhere, and that is fewer cents the higher the key
      const wide = K.apart >= 10, off = K.sour ? K.sour * (keyHash(n, 1) * 2 - 1) : 0;
      const spread = K.apart * (.55 + .9 * keyHash(n, 0)) * (wide ? Math.max(.5, Math.min(1.1, 1.25 - (n - 48) / 48)) : Math.min(1.5, 261.6 / f));
      // [cents, loudness]: one string carries the key and one has drifted far. From the middle of the keyboard up there is a third, which
      // still agrees with the first but for one beat in two and a half seconds: the way a saloon piano gets out of tune, one string of
      // three first. The far string is the quieter side, so the two sides beat against each other without cancelling; weighed by
      // loudness they lie around the note
      const strings = n < 41 ? [[0, 1]] : K.three && n >= 53 ? [[-.3 * spread, 1], [.7 * spread, .8], [-.3 * spread - 692 / f, .55]] : [[-.35 * spread, 1], [.65 * spread, .55]];
      const jangle = strings.length > 1 && wide;      // far apart: the high overtones of two strings flutter against each other at the stroke, many times a second
      const body = ctx.createGain(), ring = ctx.createGain(), rp = peak * K.bright * (.55 + .45 * v) / (jangle ? 1.3 : 1);      // a hard stroke is a bright one
      body.gain.setValueAtTime(0, t); body.gain.linearRampToValueAtTime(peak, t + a); body.gain.setTargetAtTime(peak * K.hold, t + a, K.drop);
      if (t + a + K.drop * 3 < end) body.gain.setTargetAtTime(0, t + a + K.drop * 3, tBody);
      body.gain.setTargetAtTime(0, end, K.rel);
      ring.gain.setValueAtTime(0, t); ring.gain.linearRampToValueAtTime(rp, t + .0015); ring.gain.setTargetAtTime(0, t + .0015, tRing); ring.gain.setTargetAtTime(0, end, K.rel * .7);
      body.connect(dest); ring.connect(dest);
      const part = (to, lvl) => { if (lvl === 1) return to; const g = ctx.createGain(); g.gain.value = lvl; g.connect(to); return g; };
      for (const [cents, lvl] of strings) { const o = ctx.createOscillator(); o.setPeriodicWave(W.body[reg]); o.frequency.value = f; o.detune.value = off + cents; o.connect(part(body, lvl)); o.start(t); o.stop(stop); }
      for (const [cents, lvl] of jangle ? strings.slice(0, 2) : strings.slice(0, 1)) {
        const o = ctx.createOscillator(); o.setPeriodicWave(W.ring[reg]); o.frequency.value = f; o.detune.value = off + cents + K.stretch[reg];
        o.connect(part(ring, lvl)); o.start(t); o.stop(Math.min(stop, t + .0015 + tRing * 6.5 + .02));
      }
    }
    if (rg.noise) {                              // the hammer (one for a chord: its top note)
      const hit = (hz, q, lvl, rise, tau) => { const s = ctx.createBufferSource(), fl = ctx.createBiquadFilter(), g = ctx.createGain(); s.buffer = rg.noise;
        fl.type = 'bandpass'; fl.frequency.value = hz; fl.Q.value = q;
        g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v * P.g * lvl, t + rise); g.gain.setTargetAtTime(0, t + rise, tau);
        s.connect(fl); fl.connect(g); g.connect(dest); s.start(t, Math.random() * .8); s.stop(t + rise + tau * 8 + .01); };
      const top = list[list.length - 1], hz = Math.min(4800, 700 + mtof(top) * 1.5), high = 1 + Math.max(0, top - 60) / 12;
      if (K.knock) hit(hz, .8, K.knock * high, .001, .005 + 2 / hz);      // felt on string: a short knock, higher for the high keys, and beside their thin sound the louder part
      if (K.tack) hit(4300, 1.1, K.tack * (.6 + .5 * v), .0004, .0016);      // a hammer gone hard: a tick of a few thousandths of a second, the same for every key
    }
  }
  function tone(rg, P, notes, t, d, v, dest) {
    if (P.pf) return piano(rg, P, notes, t, d, v, dest);
    const ctx = rg.ctx, list = typeof notes === 'number' ? [notes] : notes, peak = v * P.g / Math.sqrt(list.length), end = t + Math.max(.05, d);
    const env = ctx.createGain(), stop = end + P.rel * 1.8 + .03;
    env.gain.setValueAtTime(0, t); env.gain.linearRampToValueAtTime(peak, t + P.a);
    if (P.sus < 1) env.gain.setTargetAtTime(peak * P.sus, t + P.a, P.dec / 2.2);
    if (P.fall && t + P.a + P.dec < end) env.gain.setTargetAtTime(0, t + P.a + P.dec, P.fall);
    env.gain.setTargetAtTime(0, end, P.rel / 3);
    let outNode = env;
    if (P.lp) { const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = P.lp; f.Q.value = .7; env.connect(f); outNode = f; }
    outNode.connect(dest);
    let wob = null;
    if (P.vib) { const l = ctx.createOscillator(); wob = ctx.createGain(); l.frequency.value = P.vib[0]; wob.gain.setValueAtTime(0, t); wob.gain.setValueAtTime(0, t + P.vib[2]); wob.gain.linearRampToValueAtTime(P.vib[1], t + P.vib[2] + .14); l.connect(wob); l.start(t); l.stop(stop); }
    for (const n of list) {
      const f = mtof(n); let mg = null;
      if (P.fm) {
        const mo = ctx.createOscillator(), fmHz = f * P.fm[0], tame = Math.min(1, 15000 / (fmHz * (1 + Math.max(P.fm[1], P.fm[2]))));      // high up, a bright sound is bent less: its overtones would otherwise fold back as noise
        mg = ctx.createGain(); mo.frequency.value = fmHz;
        mg.gain.setValueAtTime(P.fm[1] * tame * fmHz, t); mg.gain.setTargetAtTime(P.fm[2] * tame * fmHz, t, P.fm[3]);
        mo.connect(mg); mo.start(t); mo.stop(stop);
      }
      // two strings to a key: on the saloon piano every key has its own amount of being out of tune (less high up, where it would only rattle),
      // a third of it below the note and two thirds above, because the second string is the quieter one
      const apart = !P.twin ? 0 : P.wild ? P.twin * (.6 + .8 * (Math.abs(Math.sin(n * 12.9898) * 43758.5453) % 1)) * Math.max(.45, Math.min(1.1, 1.25 - (n - 48) / 48)) : P.twin, base = P.wild ? -apart / 3 : 0;
      let second = env; if (P.twin && P.twinG) { second = ctx.createGain(); second.gain.value = P.twinG; second.connect(env); }
      for (let k = 0; k < (P.twin ? 2 : 1); k++) {
        const o = ctx.createOscillator(), cents = base + (k ? apart : 0);
        if (P.w === 'pulse') o.setPeriodicWave(rg.pulse); else o.type = P.w;
        o.frequency.value = f; if (cents) o.detune.value = cents;
        if (P.scoop) { o.detune.setValueAtTime(cents + P.scoop[0], t); o.detune.linearRampToValueAtTime(cents, t + P.scoop[1]); }
        if (wob) wob.connect(o.detune); if (mg) mg.connect(o.frequency);
        o.connect(k ? second : env); o.start(t); o.stop(stop);
      }
    }
    if (P.more) for (const L of P.more) tone(rg, L, list[list.length - 1], t, d, v, dest);      // of a chord only the top note gets it: enough to hear, and less work for the computer
  }
  function drum(rg, k, t, v) {
    const ctx = rg.ctx, dest = rg.g.dr;
    const noise = (type, freq, q, att, tau, lvl, later) => {
      const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain(), at = t + (later || 0); s.buffer = rg.noise;
      f.type = type; f.frequency.value = freq; f.Q.value = q;
      g.gain.setValueAtTime(0, at); g.gain.linearRampToValueAtTime(lvl * v, at + att); g.gain.setTargetAtTime(0, at + att, tau);
      s.connect(f); f.connect(g); g.connect(dest); s.start(at, Math.random() * .8); s.stop(at + att + tau * 7 + .02);
    };
    const ping = (type, f0, f1, glide, tau, lvl) => {
      const o = ctx.createOscillator(), g = ctx.createGain(); o.type = type;
      o.frequency.setValueAtTime(f0, t); if (f1 !== f0) o.frequency.exponentialRampToValueAtTime(f1, t + glide);
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(lvl * v, t + .002); g.gain.setTargetAtTime(0, t + .002, tau);
      o.connect(g); g.connect(dest); o.start(t); o.stop(t + tau * 7 + .03);
    };
    if (k === 'kick') ping('sine', 135, 46, .08, .05, 1.1);
    else if (k === 'snare') { noise('bandpass', 1900, .6, .001, .045, .9); ping('triangle', 190, 150, .05, .03, .4); }
    else if (k === 'brush') noise('bandpass', 3300, .5, .014, .05, .5);
    else if (k === 'hat') noise('highpass', 7200, .7, .001, .012, .42);
    else if (k === 'ride') { noise('bandpass', 6200, 1.6, .001, .09, .3); ping('square', 5300, 5300, 0, .05, .03); }
    else if (k === 'rim') { ping('triangle', 1750, 1750, 0, .008, .5); noise('bandpass', 2600, 2, .001, .006, .3); }
    else if (k === 'shaker') noise('highpass', 5000, .7, .006, .018, .26);
    else if (k === 'tom') ping('sine', 170, 92, .12, .07, .9);
    else if (k === 'ting') { ping('sine', 4186, 4186, 0, .3, .12); ping('sine', 6280, 6280, 0, .22, .06); }
    else if (k === 'block') { ping('triangle', 1180, 1180, 0, .011, .86); noise('bandpass', 2500, 3, .001, .004, .3); }      // wood blocks, high and low: the hooves
    else if (k === 'blockLo') { ping('triangle', 790, 790, 0, .013, .86); noise('bandpass', 1700, 3, .001, .004, .28); }
    else if (k === 'tamb') { noise('highpass', 6500, .8, .001, .028, .3); noise('highpass', 8200, .8, .001, .02, .2, .032); }      // a tambourine: the shake and its jingles
  }
  // the wiring for one piece: lead, chords, bass and drums each with their own level and place between left and right, a short echo for a little room
  function rig(ctx, dest, solo, room) {
    const bus = ctx.createGain(), g = {}, saloon = room === 'saloon';      // saloon: a piano alone in a wooden room. The bass to the left, as the pianist hears it; no chorus; a short slap back from the wall
    for (const [k, lvl, pan] of (saloon ? [['ld', .5, .24], ['cp', .34, -.08], ['bs', .46, -.3], ['dr', .42, .1]] : [['ld', .45, .2], ['cp', .3, -.24], ['bs', .42, 0], ['dr', .42, .1]])) {
      const gn = ctx.createGain(); gn.gain.value = solo && solo !== k ? 0 : lvl; let node = gn;
      if (ctx.createStereoPanner) { const p = ctx.createStereoPanner(); p.pan.value = pan; gn.connect(p); node = p; }
      node.connect(bus); g[k] = gn;
    }
    const send = ctx.createGain(), dl = ctx.createDelay(.5), fb = ctx.createGain(), lp = ctx.createBiquadFilter();
    send.gain.value = saloon ? .2 : .15; dl.delayTime.value = saloon ? .095 : .19; fb.gain.value = saloon ? .16 : .24; lp.type = 'lowpass'; lp.frequency.value = saloon ? 3600 : 2300;
    g.ld.connect(send); g.cp.connect(send); if (saloon) g.bs.connect(send); send.connect(dl); dl.connect(lp); lp.connect(fb); fb.connect(dl); lp.connect(bus);
    // a chorus, as the keyboards and sound modules of the eighties had it: lead and chords once more, a few milliseconds late and slowly swaying, on the other side
    const cd = ctx.createDelay(.06), lfo = ctx.createOscillator(), depth = ctx.createGain(), wet = ctx.createGain();
    cd.delayTime.value = .016; lfo.frequency.value = .55; depth.gain.value = .003; wet.gain.value = saloon || solo === 'bs' || solo === 'dr' ? 0 : .3;
    lfo.connect(depth); depth.connect(cd.delayTime); g.ld.connect(cd); g.cp.connect(cd); cd.connect(wet);
    if (ctx.createStereoPanner) { const p = ctx.createStereoPanner(); p.pan.value = -.5; wet.connect(p); p.connect(bus); } else wet.connect(bus);
    lfo.start();
    if (saloon) {                                // the case of an upright: boxy in the low middle, a clang around 2.5 kHz, dull at the very top
      const set = (type, hz, q, db) => { const f = ctx.createBiquadFilter(); f.type = type; f.frequency.value = hz; f.Q.value = q; if (db) f.gain.value = db; return f; };
      const chain = [set('highpass', 70, .7), set('peaking', 420, .9, 2.5), set('peaking', 2500, 1.1, 5), set('lowpass', 7500, .5)];
      bus.connect(chain[0]); chain.forEach((f, i) => f.connect(chain[i + 1] || dest));
    } else bus.connect(dest);
    const nb = ctx.createBuffer(1, Math.floor(ctx.sampleRate * 1.5), ctx.sampleRate), ch = nb.getChannelData(0);
    for (let i = 0; i < ch.length; i++) ch[i] = Math.random() * 2 - 1;
    const N = 24, re = new Float32Array(N + 1), im = new Float32Array(N + 1), duty = .25;   // a pulse wave, a quarter on, three quarters off
    for (let n = 1; n <= N; n++) { re[n] = 2 * Math.sin(2 * Math.PI * n * duty) / (Math.PI * n); im[n] = 2 * (1 - Math.cos(2 * Math.PI * n * duty)) / (Math.PI * n); }
    return { ctx, bus, g, lfo, noise: nb, pulse: ctx.createPeriodicWave(re, im) };
  }
  function drop(rg) {                            // a piece is over: take its wiring away, and stop the oscillator of its chorus
    try { rg.bus.disconnect(); } catch (e) { /* gone already */ }
    try { rg.lfo.stop(); } catch (e) { /* stopped already */ }
  }
  function fire(rg, sg, e, t0) {
    const t = t0 + toSec(sg, e.t);
    if (e.g === 'dr') drum(rg, e.n, t, e.v); else tone(rg, PATCH[e.p], e.n, t, toSec(sg, e.t + e.d) - toSec(sg, e.t), e.v, rg.g[e.g]);
  }
  function limiter(ctx) {                        // keeps loud moments from distorting
    const c = ctx.createDynamicsCompressor();
    c.threshold.value = -8; c.knee.value = 6; c.ratio.value = 10; c.attack.value = .003; c.release.value = .2;
    return c;
  }

  /* ---------- playing ---------- */
  let AC = null, lim = null, out = null, run = null, timer = 0, on = false, vol = .6, pref = 'mix', bag = [], listener = null, count = 0, lastName = '', opening = false;
  const level = v => v * v * 1.15;
  const pool = () => (GROUP_KEYS.includes(pref) ? GROUPS[pref] : pref === 'auto' ? HOUSE : STYLE_KEYS);      // the styles the chosen programme draws from ('mix', the standard: all of them)
  const shuffled = a => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  function nextStyle() {
    if (STYLE_KEYS.includes(pref)) return pref;
    if (!bag.length) { bag = shuffled(pool()); if (bag.length > 1 && bag[bag.length - 1] === lastName) bag.unshift(bag.pop()); }      // never the style that has just been played (also not after "next piece", when nothing is playing at that moment)
    return bag.pop();
  }
  /* The first piece after switching on. A programme that has a boogie-woogie opens with it, every time; the rest of the round follows
     in a random order, so the boogie comes again only when every other style has had its turn. A single style, or a choice without a
     boogie (Western only), is what the listener asked for: it opens with its own. */
  function firstStyle() {
    if (STYLE_KEYS.includes(pref) || !pool().includes(OPENER)) return nextStyle();
    bag = shuffled(pool().filter(x => x !== OPENER));
    return OPENER;
  }
  function begin(t0) {
    const first = opening; opening = false;
    const old = run, sg = compose((Math.random() * 4294967296) | 0, first ? firstStyle() : nextStyle(), { piano: pref === 'auto' });
    run = { sg, rg: rig(AC, lim, undefined, sg.room), t0, i: 0 }; count++; lastName = sg.name;
    if (old) setTimeout(() => drop(old.rg), Math.max(0, (old.t0 + old.sg.dur - AC.currentTime + 3) * 1000));
    if (listener) listener(info());
  }
  function tick() {
    if (!on || !AC || AC.state !== 'running') return;
    const now = AC.currentTime;
    if (!run || (run.i >= run.sg.ev.length && now > run.t0 + run.sg.dur - .4)) begin(run ? Math.max(now + .1, run.t0 + run.sg.dur + .7) : now + .15);
    const sg = run.sg, horizon = now + .34;
    while (run.i < sg.ev.length && run.t0 + toSec(sg, sg.ev[run.i].t) < horizon) {
      const e = sg.ev[run.i++];
      if (run.t0 + toSec(sg, e.t) > now - .08) fire(run.rg, sg, e, run.t0);     // what is long past (a sleeping tab) is left out
    }
  }
  function start() {
    const Ctor = typeof window !== 'undefined' && (window.AudioContext || window.webkitAudioContext);
    if (!Ctor) return false;
    if (!AC) { AC = new Ctor(); lim = limiter(AC); out = AC.createGain(); out.gain.value = level(vol); lim.connect(out); out.connect(AC.destination); document.addEventListener('visibilitychange', () => { if (on && AC) { if (document.hidden) AC.suspend(); else AC.resume(); } }); }
    on = true; run = null; opening = true; AC.resume();
    out.gain.cancelScheduledValues(AC.currentTime); out.gain.setTargetAtTime(level(vol), AC.currentTime, .05);
    clearInterval(timer); timer = setInterval(tick, 70); tick();
    return true;
  }
  function stop() {
    if (!on) return; on = false; clearInterval(timer); timer = 0;
    const old = run; run = null;
    if (AC && old) { old.rg.bus.gain.setTargetAtTime(0, AC.currentTime, .05); setTimeout(() => { drop(old.rg); if (!on && AC) AC.suspend(); }, 400); }
    if (listener) listener(null);
  }
  function skip() {
    if (!on || !AC) return;
    const old = run; if (old) { old.rg.bus.gain.setTargetAtTime(0, AC.currentTime, .06); setTimeout(() => drop(old.rg), 500); }
    run = null; begin(AC.currentTime + .4); tick();
  }
  function info() { return run ? { name: run.sg.name, key: run.sg.key, minor: run.sg.minor, bpm: run.sg.bpm, solo: run.sg.solo } : null; }      // solo: the piano plays alone
  /* For the tests: plays the first `seconds` of a piece into memory instead of the loudspeaker and measures it.
     The notes are handed to the audio engine a third of a second before they sound, as tick() does it on the page. So the engine
     holds only what is sounding, the test measures what the page does, and it is several times faster than with all notes at once. */
  async function offline(seed, style, seconds, solo, opt) {
    const sr = 22050, ctx = new OfflineAudioContext(2, Math.floor(sr * seconds), sr), sg = compose(seed, style, opt), l = limiter(ctx), o = ctx.createGain();
    o.gain.value = level(1); l.connect(o); o.connect(ctx.destination);
    const rg = rig(ctx, l, solo, sg.room); let n = 0;
    const feed = now => { while (n < sg.ev.length) { const at = .1 + toSec(sg, sg.ev[n].t); if (at > seconds - .05 || at >= now + .34) break; fire(rg, sg, sg.ev[n++], .1); } };
    if (ctx.suspend) { feed(0); for (let k = 1; k * .25 < seconds; k++) { const at = Math.floor(k * .25 * sr / 128) * 128 / sr; ctx.suspend(at).then(() => { feed(at); ctx.resume(); }); } }
    else feed(Infinity);                         // a browser that cannot pause such a rendering gets all notes at once
    const buf = await ctx.startRendering(), L = buf.getChannelData(0), Rr = buf.getChannelData(1);
    let peak = 0, sum = 0, bad = 0, quiet = 0; const win = sr, wins = [];
    for (let i = 0; i < L.length; i++) { const x = (L[i] + Rr[i]) / 2; if (!isFinite(x)) bad++; const a = Math.max(Math.abs(L[i]), Math.abs(Rr[i])); if (a > peak) peak = a; sum += x * x; }
    for (let s = win; s + win <= L.length; s += win) { let q = 0; for (let i = s; i < s + win; i++) q += L[i] * L[i]; const r = Math.sqrt(q / win); wins.push(r); if (r < .003) quiet++; }
    return { name: sg.name, events: n, peak, rms: Math.sqrt(sum / L.length), bad, quiet, wins, bpm: sg.bpm, left: Array.from(L.subarray(0, Math.min(L.length, sr * 12))), sr };
  }
  return {
    STYLE_KEYS, GROUPS, GROUP_KEYS, HOUSE, OPENER, PIANOS, compose, toSec, cellNotes, offline, STYLES, PATCH, _tone: tone,
    _draw() { return (lastName = nextStyle()); },      // for the tests: which style comes next, without playing it
    _open() { return (lastName = firstStyle()); },     // for the tests: which style opens after switching on
    start, stop, skip, info, toggle() { if (on) stop(); else start(); return on; },
    get on() { return on; }, get count() { return count; }, get state() { return AC ? AC.state : 'none'; },
    set onchange(fn) { listener = fn; },
    setVolume(v) { vol = Math.max(0, Math.min(1, v)); if (out && AC) out.gain.setTargetAtTime(level(vol), AC.currentTime, .04); },
    setStyle(s) { pref = STYLE_KEYS.includes(s) || GROUP_KEYS.includes(s) || s === 'auto' ? s : 'mix'; bag = []; },      // anything unknown: the standard, everything mixed with the band
    get pref() { return pref; }
  };
})();
if (typeof module !== 'undefined' && module.exports) module.exports.MUSIC = MUSIC;
