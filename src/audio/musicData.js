/**
 * Dados da trilha "Asfalto Zero" — usada pelo sintetizador em tempo real
 * e pelo exportador de arquivo MIDI.
 */
export const BPM = 126;
export const STEPS_PER_BAR = 16;
export const BARS = 8;
export const TOTAL_STEPS = STEPS_PER_BAR * BARS;

const PROGRESSION = [
  { root: 45, notes: [57, 60, 64] }, // Am
  { root: 41, notes: [53, 57, 60] }, // F
  { root: 36, notes: [48, 52, 55] }, // C
  { root: 43, notes: [55, 59, 62] }, // G
  { root: 45, notes: [57, 60, 64] }, // Am
  { root: 41, notes: [53, 57, 60] }, // F
  { root: 38, notes: [50, 53, 57] }, // Dm
  { root: 40, notes: [52, 56, 59] }  // E
];

const LEAD = [
  // bar 1 (Am)
  [[0, 69, 2], [2, 72, 2], [4, 76, 2], [6, 81, 2], [8, 79, 2], [10, 76, 2], [12, 72, 2], [14, 74, 2]],
  // bar 2 (F)
  [[0, 77, 2], [2, 76, 2], [4, 72, 2], [6, 69, 2], [8, 72, 2], [10, 74, 2], [14, 72, 2]],
  // bar 3 (C)
  [[0, 76, 2], [2, 79, 2], [4, 84, 2], [6, 83, 2], [8, 79, 2], [10, 76, 2], [12, 79, 2], [14, 76, 2]],
  // bar 4 (G)
  [[0, 74, 2], [2, 79, 2], [4, 83, 2], [6, 86, 2], [8, 83, 2], [10, 79, 2], [12, 74, 2], [14, 71, 2]],
  // bar 5 (Am)
  [[0, 81, 2], [2, 79, 2], [4, 76, 2], [6, 81, 2], [8, 84, 2], [10, 83, 2], [12, 81, 2], [14, 76, 2]],
  // bar 6 (F)
  [[0, 77, 2], [2, 81, 2], [4, 84, 2], [6, 81, 2], [8, 77, 2], [10, 76, 2], [12, 74, 2], [14, 72, 2]],
  // bar 7 (Dm)
  [[0, 74, 2], [2, 77, 2], [4, 81, 2], [6, 86, 2], [8, 84, 2], [10, 81, 2], [12, 77, 2], [14, 74, 2]],
  // bar 8 (E)
  [[0, 76, 2], [2, 80, 2], [4, 83, 2], [6, 88, 2], [8, 83, 2], [10, 80, 2], [12, 76, 2], [14, 71, 2]]
];

/** Monta todas as notas em passos absolutos de 1/16. */
export function buildSong() {
  const lead = [];
  const bass = [];
  const arp = [];
  const pad = [];
  const drums = [];

  for (let bar = 0; bar < BARS; bar++) {
    const start = bar * STEPS_PER_BAR;
    const chord = PROGRESSION[bar];

    for (const [step, note, dur] of LEAD[bar]) {
      lead.push({ t: start + step, n: note, d: dur, v: 0.92 });
    }

    const bassPattern = [0, 0, 12, 0, 7, 0, 12, 7];
    bassPattern.forEach((offset, i) => {
      bass.push({ t: start + i * 2, n: chord.root + offset, d: 1.8, v: i % 2 ? 0.72 : 0.9 });
    });

    const arpNotes = [chord.notes[0] + 12, chord.notes[1] + 12, chord.notes[2] + 12];
    const arpOrder = [0, 1, 2, 1, 2, 0, 1, 2];
    arpOrder.forEach((ni, i) => {
      arp.push({ t: start + i * 2, n: arpNotes[ni], d: 1.7, v: 0.34 + (i % 2) * 0.1 });
    });

    for (const n of chord.notes) {
      pad.push({ t: start, n: n + 12, d: STEPS_PER_BAR - 0.5, v: 0.5 });
    }

    const kickSteps = [0, 4, 8, 12];
    if (bar === 3 || bar === 7) kickSteps.push(14);
    for (const st of kickSteps) drums.push({ t: start + st, type: 'kick', v: 0.95 });
    for (const st of [4, 12]) drums.push({ t: start + st, type: 'snare', v: 0.75 });
    for (let st = 0; st < 16; st += 2) {
      drums.push({ t: start + st, type: 'hat', v: st % 4 === 0 ? 0.55 : 0.34 });
    }
    if (bar % 4 === 0) drums.push({ t: start, type: 'crash', v: 0.5 });
  }

  return { bpm: BPM, stepsPerBar: STEPS_PER_BAR, bars: BARS, totalSteps: TOTAL_STEPS, lead, bass, arp, pad, drums };
}

/* ------------------------------------------------------------------ */
/* Exportação MIDI (Standard MIDI File tipo 0)                         */
/* ------------------------------------------------------------------ */
const PPQ = 96;
const SIXTEENTH = PPQ / 4; // 24 ticks
const DRUM_MAP = { kick: 36, snare: 38, hat: 42, crash: 49 };
const INSTRUMENTS = [
  { key: 'lead', channel: 0, program: 81 },
  { key: 'bass', channel: 1, program: 38 },
  { key: 'arp', channel: 2, program: 80 },
  { key: 'pad', channel: 3, program: 89 }
];

function vlq(value) {
  const bytes = [value & 0x7f];
  let v = value >> 7;
  while (v > 0) {
    bytes.unshift((v & 0x7f) | 0x80);
    v >>= 7;
  }
  return bytes;
}

function textEvent(type, text) {
  const bytes = [...text].map((c) => c.charCodeAt(0));
  return [0xff, type, ...vlq(bytes.length), ...bytes];
}

/** Gera os bytes de um arquivo .mid com a trilha completa. */
export function buildMidiBytes(song = buildSong()) {
  const events = [];
  const tickOf = (step) => Math.round(step * SIXTEENTH);

  events.push({ tick: 0, priority: 0, data: [0xff, 0x51, 0x03, 0x07, 0x44, 0x1e] }); // 126 BPM
  events.push({ tick: 0, priority: 0, data: textEvent(0x03, 'Asfalto Zero - Circuito Turbo') });
  events.push({ tick: 0, priority: 0, data: textEvent(0x04, 'Trilha original sintetizada') });

  for (const inst of INSTRUMENTS) {
    events.push({ tick: 0, priority: 1, data: [0xc0 | inst.channel, inst.program] });
    for (const note of song[inst.key]) {
      const start = tickOf(note.t);
      const dur = Math.max(6, tickOf(note.d));
      const vel = Math.round(20 + note.v * 90);
      events.push({ tick: start, priority: 2, data: [0x90 | inst.channel, note.n, vel] });
      events.push({ tick: start + dur, priority: 1, data: [0x80 | inst.channel, note.n, 0x40] });
    }
  }

  for (const hit of song.drums) {
    const start = tickOf(hit.t);
    const vel = Math.round(30 + hit.v * 90);
    events.push({ tick: start, priority: 2, data: [0x99, DRUM_MAP[hit.type], vel] });
    events.push({ tick: start + 8, priority: 1, data: [0x89, DRUM_MAP[hit.type], 0x40] });
  }

  events.sort((a, b) => a.tick - b.tick || a.priority - b.priority);

  const track = [];
  let lastTick = 0;
  for (const ev of events) {
    track.push(...vlq(ev.tick - lastTick), ...ev.data);
    lastTick = ev.tick;
  }
  track.push(0x00, 0xff, 0x2f, 0x00);

  const header = [
    0x4d, 0x54, 0x68, 0x64, 0x00, 0x00, 0x00, 0x06,
    0x00, 0x00, 0x00, 0x01, (PPQ >> 8) & 0xff, PPQ & 0xff
  ];
  const trackHeader = [
    0x4d, 0x54, 0x72, 0x6b,
    (track.length >> 24) & 0xff, (track.length >> 16) & 0xff,
    (track.length >> 8) & 0xff, track.length & 0xff
  ];
  return new Uint8Array([...header, ...trackHeader, ...track]);
}

export function downloadMidi() {
  const bytes = buildMidiBytes();
  const blob = new Blob([bytes], { type: 'audio/midi' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = 'asfalto-zero-trilha.mid';
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}
