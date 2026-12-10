import { getAudioContext, getNoiseBuffer } from './sfx';

/** Convert MIDI note number (e.g. 69 = A4) to Hz */
function mtof(midi: number): number {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

interface BgmTrack {
  bpm: number;
  leadType: OscillatorType;
  harmonyType: OscillatorType;
  bassType: OscillatorType;
  /** 128-step (8 bars of 16th notes: A1-A2-B-C) catchy lead melody; 0 = rest */
  lead: number[];
  /** 128-step counter-melody / 3rd-harmony / brass accent; 0 = rest */
  harmony: number[];
  /** 128-step driving sub/octave bassline; 0 = rest */
  bass: number[];
  /** 128-step fast chiptune arpeggio; 0 = rest */
  arp: number[];
  /** 128-step warm chord-pad trigger notes (usually bar boundaries); 0 = rest */
  pad: number[][];
  /** 64- or 128-step percussion pattern: K=kick, S=snare, H=closed hat, O=open hat, T=tom, C=crash, .=rest */
  drums: string;
}

/** Expand compact 16-step chord arpeggio groups from root MIDI + chord intervals */
function buildArpBar(roots: number[], offsets: number[]): number[] {
  const out: number[] = [];
  for (let i = 0; i < 16; i++) {
    const r = roots[Math.floor(i / 4)] ?? roots[0];
    if (r <= 0) {
      out.push(0);
    } else {
      out.push(r + offsets[i % offsets.length]);
    }
  }
  return out;
}

function buildPadSection(chords: Array<[number, number, number]>, stepsPerChord = 16): number[][] {
  const out: number[][] = [];
  for (const ch of chords) {
    out.push(ch);
    for (let k = 1; k < stepsPerChord; k++) out.push([]);
  }
  return out;
}

/** Shift every non-zero MIDI note in an array by semitones */
function shiftNotes(notes: number[], semitones: number): number[] {
  return notes.map((n) => (n > 0 ? n + semitones : 0));
}

// 10 multi-instrument 128-step (8-bar A1-A2-B-C) Undertale-style boss & action suites
const TRACKS: Record<number, BgmTrack> = {
  // Stage 1: Iron Bastion — Heroic A-minor Rock/Chiptune March (136 BPM)
  1: {
    bpm: 136,
    leadType: 'square',
    harmonyType: 'triangle',
    bassType: 'sawtooth',
    lead: [
      // Bar 1-2 (A1: iconic hook)
      69, 0, 72, 0, 76, 0, 74, 72, 71, 0, 72, 74, 76, 0, 69, 0,
      79, 0, 76, 0, 74, 72, 71, 0, 72, 74, 76, 79, 81, 0, 76, 0,
      // Bar 3-4 (A2: octave answer + turnaround)
      81, 0, 79, 76, 77, 0, 76, 74, 72, 0, 74, 72, 71, 0, 69, 0,
      69, 72, 76, 0, 79, 0, 76, 74, 76, 0, 74, 72, 71, 72, 76, 0,
      // Bar 5-6 (B: emotional bridge F -> G -> Em -> Am)
      77, 0, 77, 79, 81, 0, 77, 0, 79, 0, 79, 81, 83, 0, 79, 0,
      76, 0, 74, 72, 71, 0, 72, 74, 76, 79, 81, 0, 83, 0, 79, 0,
      // Bar 7-8 (C: heroic finale climb)
      81, 0, 81, 83, 84, 0, 81, 79, 77, 0, 79, 77, 76, 0, 72, 0,
      74, 76, 77, 79, 81, 0, 83, 0, 84, 0, 83, 81, 79, 0, 76, 0,
    ],
    harmony: [
      // Counter-melody & 3rds
      64, 0, 69, 0, 72, 0, 71, 69, 67, 0, 69, 71, 72, 0, 64, 0,
      76, 0, 72, 0, 71, 69, 67, 0, 69, 71, 72, 76, 76, 0, 72, 0,
      76, 0, 74, 72, 72, 0, 72, 71, 69, 0, 71, 69, 68, 0, 64, 0,
      64, 69, 72, 0, 74, 0, 72, 71, 72, 0, 71, 69, 68, 69, 71, 0,
      72, 0, 72, 74, 77, 0, 72, 0, 74, 0, 74, 76, 79, 0, 74, 0,
      72, 0, 71, 69, 67, 0, 69, 71, 72, 74, 76, 0, 79, 0, 76, 0,
      77, 0, 77, 79, 81, 0, 77, 76, 74, 0, 76, 74, 72, 0, 69, 0,
      69, 72, 74, 76, 77, 0, 79, 0, 81, 0, 79, 76, 74, 0, 71, 0,
    ],
    bass: [
      45, 0, 45, 45, 52, 0, 45, 0, 43, 0, 43, 43, 50, 0, 43, 0,
      41, 0, 41, 41, 48, 0, 41, 0, 40, 0, 47, 0, 52, 0, 40, 0,
      45, 45, 57, 45, 41, 41, 53, 41, 43, 43, 55, 43, 40, 40, 52, 40,
      45, 45, 57, 45, 43, 43, 55, 43, 41, 41, 53, 41, 40, 47, 52, 40,
      41, 41, 53, 41, 41, 53, 41, 53, 43, 43, 55, 43, 43, 55, 43, 55,
      40, 40, 52, 40, 40, 52, 40, 52, 45, 45, 57, 45, 43, 43, 55, 43,
      41, 41, 53, 41, 41, 53, 41, 53, 43, 43, 55, 43, 45, 45, 57, 45,
      50, 50, 62, 50, 43, 43, 55, 43, 45, 0, 52, 0, 40, 47, 52, 0,
    ],
    arp: [
      ...buildArpBar([57, 57, 55, 55], [0, 3, 7, 12]),
      ...buildArpBar([53, 53, 52, 52], [0, 4, 7, 12]),
      ...buildArpBar([57, 53, 55, 52], [0, 3, 7, 12]),
      ...buildArpBar([57, 55, 53, 52], [0, 4, 7, 12]),
      ...buildArpBar([53, 53, 55, 55], [0, 4, 7, 12]),
      ...buildArpBar([52, 52, 57, 55], [0, 3, 7, 12]),
      ...buildArpBar([53, 53, 55, 57], [0, 4, 7, 12]),
      ...buildArpBar([50, 55, 57, 52], [0, 3, 7, 12]),
    ],
    pad: buildPadSection([
      [57, 60, 64],
      [55, 59, 62],
      [53, 57, 60],
      [52, 56, 59],
      [53, 57, 60],
      [55, 59, 62],
      [53, 57, 60],
      [52, 59, 64],
    ]),
    drums:
      'C.H.S.H.K.KHS.HO' +
      'K.H.S.H.K.KHS.TT' +
      'C.H.S.HOK.KHS.HO' +
      'K.H.S.H.KKSKTTSS',
  },

  // Stage 2: Obsidian Stalker — Tense D-minor Stealth-Duel (142 BPM)
  2: {
    bpm: 142,
    leadType: 'sawtooth',
    harmonyType: 'square',
    bassType: 'triangle',
    lead: [
      62, 62, 74, 0, 69, 0, 68, 67, 65, 0, 62, 65, 67, 0, 0, 0,
      60, 60, 72, 0, 69, 0, 67, 65, 64, 65, 67, 69, 73, 0, 69, 0,
      74, 0, 74, 77, 76, 0, 74, 72, 70, 0, 69, 67, 69, 0, 72, 0,
      74, 72, 70, 69, 67, 0, 65, 64, 62, 65, 69, 73, 74, 0, 0, 0,
      // Section B: syncopated sneaking motif
      65, 0, 69, 70, 74, 0, 72, 70, 69, 0, 67, 65, 67, 0, 69, 0,
      70, 0, 72, 74, 77, 0, 76, 74, 73, 0, 76, 74, 73, 69, 64, 0,
      // Section C: high chase
      74, 74, 86, 0, 81, 0, 80, 79, 77, 0, 74, 77, 79, 0, 81, 0,
      82, 0, 81, 79, 77, 0, 76, 74, 73, 74, 76, 79, 81, 0, 74, 0,
    ],
    harmony: [
      57, 57, 69, 0, 65, 0, 64, 62, 62, 0, 57, 62, 64, 0, 0, 0,
      55, 55, 67, 0, 64, 0, 62, 60, 61, 62, 64, 65, 69, 0, 64, 0,
      69, 0, 69, 72, 72, 0, 69, 67, 65, 0, 64, 62, 64, 0, 67, 0,
      69, 67, 65, 64, 62, 0, 60, 61, 57, 62, 64, 69, 69, 0, 0, 0,
      62, 0, 65, 67, 69, 0, 67, 65, 64, 0, 62, 60, 62, 0, 64, 0,
      65, 0, 67, 69, 72, 0, 70, 69, 69, 0, 73, 70, 69, 64, 61, 0,
      69, 69, 81, 0, 77, 0, 76, 74, 74, 0, 69, 74, 76, 0, 77, 0,
      77, 0, 77, 74, 74, 0, 72, 70, 69, 70, 73, 76, 76, 0, 69, 0,
    ],
    bass: [
      38, 0, 50, 0, 38, 0, 50, 0, 38, 0, 50, 0, 41, 43, 45, 0,
      36, 0, 48, 0, 36, 0, 48, 0, 33, 0, 45, 0, 37, 0, 45, 0,
      38, 38, 50, 38, 36, 36, 48, 36, 34, 34, 46, 34, 33, 33, 45, 33,
      34, 34, 46, 34, 31, 31, 43, 31, 33, 0, 45, 0, 38, 45, 50, 0,
      34, 34, 46, 34, 36, 36, 48, 36, 38, 38, 50, 38, 33, 33, 45, 33,
      34, 34, 46, 34, 36, 36, 48, 36, 33, 45, 33, 45, 37, 45, 49, 45,
      38, 38, 50, 38, 38, 38, 50, 38, 34, 34, 46, 34, 36, 36, 48, 36,
      34, 34, 46, 34, 31, 31, 43, 31, 33, 37, 45, 49, 38, 0, 50, 0,
    ],
    arp: [
      ...buildArpBar([50, 50, 50, 53], [0, 3, 7, 12]),
      ...buildArpBar([48, 48, 45, 49], [0, 4, 7, 12]),
      ...buildArpBar([50, 48, 46, 45], [0, 3, 7, 12]),
      ...buildArpBar([46, 43, 45, 50], [0, 4, 7, 12]),
      ...buildArpBar([46, 48, 50, 45], [0, 4, 7, 12]),
      ...buildArpBar([46, 48, 45, 49], [0, 3, 7, 12]),
      ...buildArpBar([50, 50, 46, 48], [0, 3, 7, 12]),
      ...buildArpBar([46, 43, 45, 50], [0, 4, 7, 12]),
    ],
    pad: buildPadSection([
      [50, 53, 57],
      [48, 52, 55],
      [50, 53, 57],
      [45, 49, 52],
      [46, 50, 53],
      [45, 49, 52],
      [50, 53, 57],
      [45, 52, 57],
    ]),
    drums:
      'C.HKS.H.K.KHS.KH' +
      'K.HKS.HOK.KHS.TT' +
      'C.HKS.H.KHHKS.KH' +
      'K.HKS.H.KKHKTTSS',
  },

  // Stage 3: Twin Surge — Fast E-minor Dual Overdrive (150 BPM)
  3: {
    bpm: 150,
    leadType: 'square',
    harmonyType: 'sawtooth',
    bassType: 'sawtooth',
    lead: [
      64, 67, 71, 76, 0, 74, 71, 0, 72, 71, 69, 67, 66, 67, 71, 0,
      64, 67, 71, 79, 0, 78, 76, 0, 74, 72, 71, 69, 71, 0, 76, 0,
      79, 0, 78, 76, 74, 0, 72, 71, 69, 71, 72, 74, 76, 0, 71, 0,
      72, 74, 76, 79, 0, 78, 76, 74, 72, 71, 69, 67, 66, 0, 64, 0,
      // B: key modulation lift (C -> D -> Em -> Bm)
      72, 0, 76, 79, 78, 0, 74, 71, 72, 0, 74, 76, 79, 0, 76, 0,
      81, 0, 79, 78, 76, 0, 74, 72, 71, 74, 76, 78, 83, 0, 79, 0,
      // C: climax twin riff
      76, 79, 83, 88, 0, 86, 83, 0, 84, 83, 81, 79, 78, 79, 83, 0,
      76, 79, 83, 86, 0, 84, 83, 81, 79, 78, 76, 74, 76, 0, 83, 0,
    ],
    harmony: [
      59, 64, 67, 71, 0, 71, 67, 0, 67, 67, 64, 64, 63, 64, 67, 0,
      59, 64, 67, 74, 0, 74, 71, 0, 71, 69, 67, 64, 66, 0, 71, 0,
      74, 0, 74, 72, 71, 0, 69, 67, 64, 67, 69, 71, 71, 0, 67, 0,
      67, 71, 72, 74, 0, 74, 72, 71, 69, 67, 64, 62, 63, 0, 59, 0,
      67, 0, 72, 76, 74, 0, 71, 67, 67, 0, 69, 72, 76, 0, 72, 0,
      76, 0, 74, 72, 71, 0, 69, 67, 66, 71, 72, 74, 78, 0, 74, 0,
      71, 76, 79, 83, 0, 81, 79, 0, 79, 78, 76, 74, 74, 76, 79, 0,
      71, 76, 79, 81, 0, 79, 78, 76, 74, 74, 71, 71, 71, 0, 79, 0,
    ],
    bass: [
      40, 40, 52, 40, 40, 52, 40, 52, 48, 48, 60, 48, 47, 47, 59, 47,
      40, 40, 52, 40, 43, 43, 55, 43, 45, 45, 57, 45, 47, 51, 54, 47,
      43, 43, 55, 43, 42, 42, 54, 42, 40, 40, 52, 40, 47, 47, 59, 47,
      48, 48, 60, 48, 50, 50, 62, 50, 45, 45, 57, 45, 47, 54, 59, 47,
      48, 48, 60, 48, 50, 50, 62, 50, 40, 40, 52, 40, 43, 43, 55, 43,
      45, 45, 57, 45, 50, 50, 62, 50, 47, 47, 59, 47, 47, 54, 59, 47,
      40, 40, 52, 40, 40, 52, 40, 52, 48, 48, 60, 48, 47, 47, 59, 47,
      40, 40, 52, 40, 45, 45, 57, 45, 47, 54, 59, 47, 40, 47, 52, 40,
    ],
    arp: [
      ...buildArpBar([52, 52, 48, 47], [0, 3, 7, 12]),
      ...buildArpBar([52, 55, 57, 59], [0, 4, 7, 12]),
      ...buildArpBar([55, 54, 52, 59], [0, 3, 7, 12]),
      ...buildArpBar([48, 50, 57, 59], [0, 4, 7, 12]),
      ...buildArpBar([48, 50, 52, 55], [0, 4, 7, 12]),
      ...buildArpBar([57, 50, 59, 59], [0, 3, 7, 12]),
      ...buildArpBar([52, 52, 48, 47], [0, 3, 7, 12]),
      ...buildArpBar([52, 57, 59, 52], [0, 4, 7, 12]),
    ],
    pad: buildPadSection([
      [52, 55, 59],
      [48, 52, 55],
      [55, 59, 62],
      [47, 51, 54],
      [48, 52, 55],
      [50, 54, 57],
      [52, 55, 59],
      [47, 54, 59],
    ]),
    drums:
      'CHHKS.HKK.HKS.HO' +
      'KHHKS.HKK.HKS.TT' +
      'CHHKS.HKKHHKS.HO' +
      'KHHKSKHHKKSSTTSS',
  },

  // Stage 4: Skyway — Soaring C-minor Turbo Chase (148 BPM)
  4: {
    bpm: 148,
    leadType: 'square',
    harmonyType: 'triangle',
    bassType: 'triangle',
    lead: [
      72, 0, 75, 0, 79, 0, 77, 75, 74, 0, 75, 77, 79, 0, 72, 0,
      80, 0, 79, 77, 75, 0, 74, 72, 74, 75, 77, 79, 82, 0, 79, 0,
      84, 0, 82, 80, 79, 0, 75, 77, 79, 0, 77, 75, 74, 0, 72, 0,
      75, 77, 79, 0, 80, 79, 77, 75, 74, 0, 72, 74, 75, 0, 79, 0,
      // B: turbo sky glide Ab -> Bb -> Cm -> G7
      80, 0, 80, 82, 84, 0, 80, 0, 82, 0, 82, 84, 86, 0, 82, 0,
      79, 0, 77, 75, 74, 0, 75, 77, 79, 80, 82, 0, 83, 0, 79, 0,
      // C: octave takeoff
      84, 0, 87, 0, 91, 0, 89, 87, 86, 0, 87, 89, 91, 0, 84, 0,
      80, 0, 79, 77, 75, 0, 77, 79, 82, 0, 83, 0, 84, 0, 79, 0,
    ],
    harmony: [
      67, 0, 72, 0, 75, 0, 74, 72, 70, 0, 72, 74, 75, 0, 67, 0,
      75, 0, 74, 72, 70, 0, 68, 67, 70, 72, 74, 75, 79, 0, 74, 0,
      79, 0, 79, 75, 75, 0, 72, 74, 75, 0, 74, 72, 71, 0, 67, 0,
      72, 74, 75, 0, 75, 74, 72, 70, 68, 0, 67, 68, 70, 0, 74, 0,
      75, 0, 75, 79, 80, 0, 75, 0, 77, 0, 77, 79, 82, 0, 77, 0,
      75, 0, 74, 72, 70, 0, 72, 74, 75, 77, 79, 0, 79, 0, 74, 0,
      79, 0, 84, 0, 87, 0, 86, 84, 82, 0, 84, 86, 87, 0, 79, 0,
      75, 0, 75, 74, 72, 0, 74, 75, 77, 0, 79, 0, 79, 0, 75, 0,
    ],
    bass: [
      36, 48, 36, 48, 36, 48, 36, 48, 44, 56, 44, 56, 46, 58, 46, 58,
      44, 56, 44, 56, 41, 53, 41, 53, 43, 55, 43, 55, 43, 46, 48, 55,
      36, 48, 36, 48, 39, 51, 39, 51, 41, 53, 41, 53, 43, 55, 43, 55,
      44, 56, 44, 56, 46, 58, 46, 58, 43, 55, 43, 55, 36, 43, 48, 36,
      44, 56, 44, 56, 44, 56, 44, 56, 46, 58, 46, 58, 46, 58, 46, 58,
      36, 48, 36, 48, 41, 53, 41, 53, 43, 55, 43, 55, 43, 47, 50, 55,
      36, 48, 36, 48, 36, 48, 36, 48, 44, 56, 44, 56, 46, 58, 46, 58,
      44, 56, 41, 53, 43, 55, 43, 55, 46, 58, 43, 55, 36, 48, 36, 0,
    ],
    arp: [
      ...buildArpBar([60, 60, 56, 58], [0, 3, 7, 12]),
      ...buildArpBar([56, 53, 55, 55], [0, 4, 7, 12]),
      ...buildArpBar([60, 63, 53, 55], [0, 3, 7, 12]),
      ...buildArpBar([56, 58, 55, 60], [0, 4, 7, 12]),
      ...buildArpBar([56, 56, 58, 58], [0, 4, 7, 12]),
      ...buildArpBar([60, 53, 55, 55], [0, 3, 7, 12]),
      ...buildArpBar([60, 60, 56, 58], [0, 3, 7, 12]),
      ...buildArpBar([56, 53, 55, 60], [0, 4, 7, 12]),
    ],
    pad: buildPadSection([
      [60, 63, 67],
      [56, 60, 63],
      [58, 62, 65],
      [55, 59, 62],
      [56, 60, 63],
      [58, 62, 65],
      [60, 63, 67],
      [55, 62, 67],
    ]),
    drums:
      'C.H.S.H.KHK.S.HO' +
      'K.H.S.H.KHK.S.TT' +
      'C.H.S.HOKHK.S.HO' +
      'K.HKS.H.KHK.SSTT',
  },

  // Stage 5: Prism Tempest — Playful-Frantic F#m Bullet Dance (156 BPM)
  5: {
    bpm: 156,
    leadType: 'square',
    harmonyType: 'square',
    bassType: 'triangle',
    lead: [
      66, 69, 73, 0, 72, 73, 76, 0, 74, 73, 71, 69, 68, 69, 73, 0,
      66, 73, 78, 0, 77, 78, 81, 0, 79, 78, 76, 74, 73, 71, 69, 0,
      78, 76, 74, 73, 71, 73, 74, 0, 76, 74, 73, 71, 69, 71, 73, 0,
      66, 68, 69, 71, 73, 74, 76, 78, 81, 0, 78, 0, 73, 0, 69, 0,
      // B: spinning prism waltz-feel in 4/4
      74, 0, 78, 81, 0, 78, 76, 74, 73, 0, 76, 80, 0, 78, 76, 73,
      71, 0, 74, 78, 0, 76, 74, 71, 73, 74, 76, 78, 80, 0, 73, 0,
      // C: sparkling bullet-curtain cascade
      78, 81, 85, 0, 84, 85, 88, 0, 86, 85, 83, 81, 80, 81, 85, 0,
      78, 81, 85, 88, 0, 86, 85, 83, 81, 80, 78, 76, 78, 0, 85, 0,
    ],
    harmony: [
      61, 66, 69, 0, 68, 69, 73, 0, 71, 69, 68, 66, 64, 66, 69, 0,
      61, 69, 73, 0, 73, 74, 78, 0, 76, 74, 73, 71, 69, 68, 66, 0,
      73, 73, 71, 69, 68, 69, 71, 0, 73, 71, 69, 68, 66, 68, 69, 0,
      61, 64, 66, 68, 69, 71, 73, 74, 78, 0, 73, 0, 69, 0, 66, 0,
      69, 0, 74, 78, 0, 74, 73, 71, 68, 0, 73, 76, 0, 74, 73, 68,
      66, 0, 71, 74, 0, 73, 71, 66, 68, 71, 73, 74, 76, 0, 68, 0,
      73, 78, 81, 0, 80, 81, 85, 0, 83, 81, 80, 78, 76, 78, 81, 0,
      73, 78, 81, 85, 0, 83, 81, 80, 78, 76, 73, 73, 73, 0, 81, 0,
    ],
    bass: [
      42, 0, 54, 42, 42, 0, 54, 42, 38, 0, 50, 38, 40, 0, 52, 40,
      42, 0, 54, 42, 45, 0, 57, 45, 47, 0, 59, 47, 49, 0, 61, 49,
      38, 50, 38, 50, 40, 52, 40, 52, 45, 57, 45, 57, 49, 61, 49, 61,
      42, 54, 42, 54, 47, 59, 47, 59, 49, 61, 49, 61, 42, 49, 54, 42,
      38, 50, 38, 50, 38, 50, 38, 50, 49, 61, 49, 61, 49, 61, 49, 61,
      47, 59, 47, 59, 47, 59, 47, 59, 49, 61, 49, 61, 49, 53, 56, 61,
      42, 54, 42, 54, 42, 54, 42, 54, 38, 50, 38, 50, 40, 52, 40, 52,
      42, 54, 42, 54, 47, 59, 47, 59, 49, 56, 61, 49, 42, 0, 54, 0,
    ],
    arp: [
      ...buildArpBar([54, 54, 50, 52], [0, 3, 7, 12]),
      ...buildArpBar([54, 57, 59, 61], [0, 4, 7, 12]),
      ...buildArpBar([50, 52, 57, 61], [0, 4, 7, 12]),
      ...buildArpBar([54, 59, 61, 54], [0, 3, 7, 12]),
      ...buildArpBar([50, 50, 61, 61], [0, 4, 7, 12]),
      ...buildArpBar([59, 59, 61, 61], [0, 3, 7, 12]),
      ...buildArpBar([54, 54, 50, 52], [0, 3, 7, 12]),
      ...buildArpBar([54, 59, 61, 54], [0, 4, 7, 12]),
    ],
    pad: buildPadSection([
      [54, 57, 61],
      [50, 54, 57],
      [50, 54, 57],
      [49, 53, 56],
      [50, 54, 57],
      [59, 62, 66],
      [54, 57, 61],
      [49, 56, 61],
    ]),
    drums:
      'CHSHKHSHKHSHKHSO' +
      'KHSHKHSHKHSHKHTT' +
      'CHSHKHSHKHSHKHSO' +
      'KHSHKHSHKKSHKSSS',
  },

  // Stage 6: Spire Sentinel — Majestic G-minor Tower Ascent (140 BPM)
  6: {
    bpm: 140,
    leadType: 'sawtooth',
    harmonyType: 'square',
    bassType: 'triangle',
    lead: [
      67, 0, 70, 74, 79, 0, 77, 75, 74, 0, 70, 72, 74, 0, 67, 0,
      75, 0, 77, 79, 82, 0, 81, 79, 77, 75, 74, 72, 74, 0, 79, 0,
      79, 0, 77, 75, 74, 0, 75, 74, 72, 0, 70, 69, 70, 0, 74, 0,
      75, 74, 72, 70, 69, 0, 67, 66, 67, 70, 74, 77, 79, 0, 0, 0,
      // B: harmonic spire chimes Eb -> F -> Gm -> D7
      75, 0, 79, 82, 0, 81, 79, 77, 75, 0, 77, 79, 81, 0, 77, 0,
      79, 0, 82, 86, 0, 84, 82, 81, 79, 77, 75, 74, 78, 0, 74, 0,
      // C: grand tower peak
      79, 0, 82, 86, 91, 0, 89, 87, 86, 0, 82, 84, 86, 0, 79, 0,
      87, 0, 89, 91, 94, 0, 93, 91, 89, 87, 86, 84, 86, 0, 91, 0,
    ],
    harmony: [
      62, 0, 67, 70, 74, 0, 72, 70, 70, 0, 67, 69, 70, 0, 62, 0,
      70, 0, 72, 74, 77, 0, 75, 74, 72, 70, 69, 67, 70, 0, 74, 0,
      74, 0, 72, 70, 70, 0, 70, 69, 67, 0, 65, 63, 67, 0, 70, 0,
      70, 69, 67, 65, 66, 0, 62, 62, 62, 67, 70, 72, 74, 0, 0, 0,
      70, 0, 75, 79, 0, 77, 75, 74, 72, 0, 74, 75, 77, 0, 74, 0,
      74, 0, 79, 82, 0, 81, 79, 77, 75, 74, 72, 70, 74, 0, 69, 0,
      74, 0, 79, 82, 86, 0, 84, 82, 82, 0, 79, 81, 82, 0, 74, 0,
      82, 0, 84, 86, 89, 0, 87, 86, 84, 82, 81, 79, 82, 0, 86, 0,
    ],
    bass: [
      43, 43, 55, 0, 43, 43, 55, 0, 39, 39, 51, 0, 41, 41, 53, 0,
      39, 39, 51, 0, 41, 41, 53, 0, 38, 38, 50, 0, 43, 46, 50, 0,
      43, 43, 55, 43, 41, 41, 53, 41, 39, 39, 51, 39, 38, 38, 50, 38,
      39, 39, 51, 39, 38, 38, 50, 38, 43, 46, 50, 55, 43, 0, 55, 0,
      39, 39, 51, 39, 41, 41, 53, 41, 41, 41, 53, 41, 41, 53, 41, 53,
      43, 43, 55, 43, 46, 46, 58, 46, 39, 39, 51, 39, 38, 45, 50, 38,
      43, 43, 55, 43, 43, 43, 55, 43, 39, 39, 51, 39, 41, 41, 53, 41,
      39, 39, 51, 39, 41, 41, 53, 41, 38, 45, 50, 38, 43, 0, 55, 0,
    ],
    arp: [
      ...buildArpBar([55, 55, 51, 53], [0, 3, 7, 12]),
      ...buildArpBar([51, 53, 50, 55], [0, 4, 7, 12]),
      ...buildArpBar([55, 53, 51, 50], [0, 3, 7, 12]),
      ...buildArpBar([51, 50, 55, 55], [0, 4, 7, 12]),
      ...buildArpBar([51, 53, 53, 53], [0, 4, 7, 12]),
      ...buildArpBar([55, 58, 51, 50], [0, 3, 7, 12]),
      ...buildArpBar([55, 55, 51, 53], [0, 3, 7, 12]),
      ...buildArpBar([51, 53, 50, 55], [0, 4, 7, 12]),
    ],
    pad: buildPadSection([
      [55, 58, 62],
      [51, 55, 58],
      [53, 57, 60],
      [50, 54, 57],
      [51, 55, 58],
      [53, 57, 60],
      [55, 58, 62],
      [50, 57, 62],
    ]),
    drums:
      'C.H.S.KHK.H.S.HO' +
      'K.H.S.KHK.H.S.TT' +
      'C.H.S.KHK.HKS.HO' +
      'K.H.S.KHKKHKTTSS',
  },

  // Stage 7: Crossfire Duo — B-minor Bouncing Dual-Voice Synth (152 BPM)
  7: {
    bpm: 152,
    leadType: 'square',
    harmonyType: 'triangle',
    bassType: 'triangle',
    lead: [
      71, 0, 74, 78, 0, 76, 74, 73, 71, 0, 67, 69, 71, 0, 74, 0,
      79, 0, 78, 76, 74, 0, 73, 71, 73, 74, 76, 78, 83, 0, 78, 0,
      83, 0, 81, 79, 78, 0, 76, 74, 73, 74, 76, 78, 79, 0, 78, 0,
      74, 76, 78, 79, 81, 0, 78, 76, 74, 0, 73, 71, 73, 0, 78, 0,
      // B: call-and-response tag-team motif
      79, 0, 79, 81, 83, 0, 79, 0, 81, 0, 81, 83, 85, 0, 81, 0,
      78, 0, 76, 74, 73, 0, 74, 76, 78, 81, 83, 0, 85, 0, 81, 0,
      // C: double-time finale
      83, 0, 86, 90, 0, 88, 86, 85, 83, 0, 79, 81, 83, 0, 86, 0,
      91, 0, 90, 88, 86, 0, 85, 83, 81, 83, 85, 88, 90, 0, 83, 0,
    ],
    harmony: [
      66, 0, 71, 74, 0, 73, 71, 69, 66, 0, 62, 64, 66, 0, 71, 0,
      74, 0, 74, 73, 71, 0, 69, 66, 69, 71, 73, 74, 78, 0, 74, 0,
      78, 0, 78, 74, 74, 0, 73, 71, 69, 71, 73, 74, 74, 0, 74, 0,
      71, 73, 74, 76, 78, 0, 74, 73, 71, 0, 69, 66, 69, 0, 73, 0,
      74, 0, 74, 78, 79, 0, 74, 0, 76, 0, 76, 78, 81, 0, 76, 0,
      74, 0, 73, 71, 69, 0, 71, 73, 74, 76, 78, 0, 81, 0, 76, 0,
      78, 0, 83, 86, 0, 85, 83, 81, 78, 0, 74, 76, 78, 0, 83, 0,
      86, 0, 86, 85, 83, 0, 81, 78, 78, 79, 81, 85, 85, 0, 78, 0,
    ],
    bass: [
      47, 59, 47, 59, 43, 55, 43, 55, 45, 57, 45, 57, 47, 59, 47, 59,
      43, 55, 43, 55, 42, 54, 42, 54, 45, 57, 47, 59, 42, 49, 54, 42,
      47, 59, 47, 59, 45, 57, 45, 57, 43, 55, 43, 55, 42, 54, 42, 54,
      43, 55, 43, 55, 45, 57, 45, 57, 47, 59, 42, 54, 47, 54, 59, 47,
      43, 55, 43, 55, 43, 55, 43, 55, 45, 57, 45, 57, 45, 57, 45, 57,
      42, 54, 42, 54, 42, 54, 42, 54, 47, 59, 45, 57, 42, 49, 54, 42,
      47, 59, 47, 59, 43, 55, 43, 55, 45, 57, 45, 57, 47, 59, 47, 59,
      43, 55, 42, 54, 45, 57, 45, 57, 42, 49, 54, 42, 47, 0, 59, 0,
    ],
    arp: [
      ...buildArpBar([59, 55, 57, 59], [0, 3, 7, 12]),
      ...buildArpBar([55, 54, 57, 54], [0, 4, 7, 12]),
      ...buildArpBar([59, 57, 55, 54], [0, 3, 7, 12]),
      ...buildArpBar([55, 57, 59, 59], [0, 4, 7, 12]),
      ...buildArpBar([55, 55, 57, 57], [0, 4, 7, 12]),
      ...buildArpBar([54, 54, 59, 54], [0, 3, 7, 12]),
      ...buildArpBar([59, 55, 57, 59], [0, 3, 7, 12]),
      ...buildArpBar([55, 54, 57, 59], [0, 4, 7, 12]),
    ],
    pad: buildPadSection([
      [59, 62, 66],
      [55, 59, 62],
      [57, 61, 64],
      [54, 58, 61],
      [55, 59, 62],
      [57, 61, 64],
      [59, 62, 66],
      [54, 61, 66],
    ]),
    drums:
      'C.HKS.H.KHHKS.HO' +
      'K.HKS.H.KHHKS.TT' +
      'C.HKS.HOKHHKS.HO' +
      'K.HKS.H.KKHKTTSS',
  },

  // Stage 8: Tempest Wire — C#m Airborne Breeze & Momentum (154 BPM)
  8: {
    bpm: 154,
    leadType: 'square',
    harmonyType: 'square',
    bassType: 'triangle',
    lead: [
      73, 76, 80, 0, 78, 76, 75, 73, 71, 73, 76, 0, 80, 0, 76, 0,
      81, 0, 80, 78, 76, 0, 75, 73, 75, 76, 78, 80, 85, 0, 80, 0,
      85, 0, 83, 81, 80, 0, 78, 76, 75, 76, 78, 80, 81, 0, 78, 0,
      76, 75, 73, 71, 73, 75, 76, 78, 80, 0, 78, 0, 75, 0, 73, 0,
      // B: floating wind bridge A -> B -> C#m -> G#
      81, 0, 85, 88, 0, 85, 83, 81, 83, 0, 85, 87, 88, 0, 83, 0,
      85, 0, 83, 81, 80, 0, 78, 76, 75, 78, 80, 83, 87, 0, 83, 0,
      // C: aerial momentum chorus
      85, 88, 92, 0, 90, 88, 87, 85, 83, 85, 88, 0, 92, 0, 88, 0,
      93, 0, 92, 90, 88, 0, 87, 85, 87, 88, 90, 92, 97, 0, 92, 0,
    ],
    harmony: [
      68, 73, 76, 0, 75, 73, 71, 68, 66, 68, 73, 0, 76, 0, 73, 0,
      76, 0, 76, 75, 73, 0, 71, 68, 71, 73, 75, 76, 80, 0, 76, 0,
      80, 0, 80, 76, 76, 0, 75, 73, 71, 73, 75, 76, 76, 0, 75, 0,
      73, 71, 68, 66, 68, 71, 73, 75, 76, 0, 75, 0, 71, 0, 68, 0,
      76, 0, 81, 85, 0, 81, 80, 76, 78, 0, 80, 83, 83, 0, 78, 0,
      80, 0, 80, 76, 76, 0, 75, 73, 71, 75, 76, 78, 83, 0, 78, 0,
      80, 85, 88, 0, 87, 85, 83, 80, 78, 80, 85, 0, 88, 0, 85, 0,
      88, 0, 88, 87, 85, 0, 83, 80, 83, 85, 87, 88, 92, 0, 88, 0,
    ],
    bass: [
      37, 49, 37, 49, 40, 52, 40, 52, 47, 59, 47, 59, 44, 56, 44, 56,
      45, 57, 45, 57, 40, 52, 40, 52, 44, 56, 44, 56, 37, 44, 49, 37,
      49, 61, 49, 61, 47, 59, 47, 59, 45, 57, 45, 57, 44, 56, 44, 56,
      40, 52, 40, 52, 45, 57, 45, 57, 44, 56, 44, 56, 37, 49, 37, 0,
      45, 57, 45, 57, 45, 57, 45, 57, 47, 59, 47, 59, 47, 59, 47, 59,
      37, 49, 37, 49, 40, 52, 40, 52, 44, 56, 44, 56, 44, 51, 56, 44,
      37, 49, 37, 49, 40, 52, 40, 52, 47, 59, 47, 59, 44, 56, 44, 56,
      45, 57, 40, 52, 44, 56, 44, 56, 37, 44, 49, 37, 49, 0, 37, 0,
    ],
    arp: [
      ...buildArpBar([61, 64, 59, 56], [0, 3, 7, 12]),
      ...buildArpBar([57, 64, 56, 61], [0, 4, 7, 12]),
      ...buildArpBar([61, 59, 57, 56], [0, 3, 7, 12]),
      ...buildArpBar([64, 57, 56, 61], [0, 4, 7, 12]),
      ...buildArpBar([57, 57, 59, 59], [0, 4, 7, 12]),
      ...buildArpBar([61, 64, 56, 56], [0, 3, 7, 12]),
      ...buildArpBar([61, 64, 59, 56], [0, 3, 7, 12]),
      ...buildArpBar([57, 64, 56, 61], [0, 4, 7, 12]),
    ],
    pad: buildPadSection([
      [61, 64, 68],
      [59, 63, 66],
      [57, 61, 64],
      [56, 60, 63],
      [57, 61, 64],
      [59, 63, 66],
      [61, 64, 68],
      [56, 63, 68],
    ]),
    drums:
      'C.H.S.KHK.HKS.HO' +
      'K.H.S.KHK.HKS.TT' +
      'C.H.S.KHK.HKS.HO' +
      'K.H.S.KHKKHKSSHH',
  },

  // Stage 9: Crucible — Spear-of-Justice style Heroic D-minor Fanfare (158 BPM)
  9: {
    bpm: 158,
    leadType: 'square',
    harmonyType: 'sawtooth',
    bassType: 'sawtooth',
    lead: [
      69, 0, 69, 74, 0, 76, 77, 0, 76, 74, 72, 74, 69, 0, 0, 0,
      69, 0, 69, 77, 0, 79, 81, 0, 79, 77, 76, 74, 76, 0, 81, 0,
      86, 0, 84, 82, 81, 0, 79, 77, 79, 0, 77, 76, 74, 0, 72, 0,
      74, 76, 77, 0, 79, 77, 76, 74, 76, 0, 74, 72, 74, 0, 81, 0,
      // B: heroic brass fanfare Bb -> C -> Dm -> A7
      82, 0, 82, 84, 86, 0, 81, 0, 84, 0, 84, 86, 88, 0, 84, 0,
      86, 0, 84, 82, 81, 0, 79, 77, 76, 77, 79, 81, 85, 0, 81, 0,
      // C: blazing heroic chorus
      81, 0, 81, 86, 0, 88, 89, 0, 88, 86, 84, 86, 81, 0, 0, 0,
      82, 0, 84, 86, 89, 0, 88, 86, 85, 86, 88, 91, 93, 0, 86, 0,
    ],
    harmony: [
      62, 0, 62, 69, 0, 72, 74, 0, 72, 69, 67, 69, 62, 0, 0, 0,
      65, 0, 65, 72, 0, 74, 76, 0, 74, 72, 70, 69, 72, 0, 76, 0,
      81, 0, 79, 77, 76, 0, 74, 72, 74, 0, 72, 70, 69, 0, 67, 0,
      69, 72, 74, 0, 74, 72, 70, 69, 72, 0, 69, 67, 69, 0, 76, 0,
      77, 0, 77, 79, 81, 0, 77, 0, 79, 0, 79, 81, 84, 0, 79, 0,
      81, 0, 79, 77, 76, 0, 74, 72, 72, 74, 76, 77, 81, 0, 76, 0,
      74, 0, 74, 81, 0, 84, 86, 0, 84, 81, 79, 81, 74, 0, 0, 0,
      77, 0, 79, 82, 86, 0, 84, 82, 81, 82, 85, 86, 88, 0, 81, 0,
    ],
    bass: [
      38, 38, 50, 38, 41, 41, 53, 41, 43, 43, 55, 43, 45, 45, 57, 45,
      46, 46, 58, 46, 48, 48, 60, 48, 45, 45, 57, 45, 38, 45, 50, 38,
      46, 46, 58, 46, 45, 45, 57, 45, 43, 43, 55, 43, 41, 41, 53, 41,
      46, 46, 58, 46, 48, 48, 60, 48, 45, 45, 57, 45, 38, 45, 50, 38,
      46, 46, 58, 46, 46, 58, 46, 58, 48, 48, 60, 48, 48, 60, 48, 60,
      50, 50, 62, 50, 46, 46, 58, 46, 45, 45, 57, 45, 45, 49, 52, 57,
      38, 38, 50, 38, 41, 41, 53, 41, 43, 43, 55, 43, 45, 45, 57, 45,
      46, 46, 58, 46, 48, 48, 60, 48, 45, 52, 57, 45, 38, 45, 50, 38,
    ],
    arp: [
      ...buildArpBar([50, 53, 55, 57], [0, 3, 7, 12]),
      ...buildArpBar([58, 60, 57, 50], [0, 4, 7, 12]),
      ...buildArpBar([58, 57, 55, 53], [0, 3, 7, 12]),
      ...buildArpBar([58, 60, 57, 50], [0, 4, 7, 12]),
      ...buildArpBar([58, 58, 60, 60], [0, 4, 7, 12]),
      ...buildArpBar([62, 58, 57, 57], [0, 3, 7, 12]),
      ...buildArpBar([50, 53, 55, 57], [0, 3, 7, 12]),
      ...buildArpBar([58, 60, 57, 50], [0, 4, 7, 12]),
    ],
    pad: buildPadSection([
      [50, 53, 57],
      [58, 62, 65],
      [55, 58, 62],
      [57, 61, 64],
      [58, 62, 65],
      [60, 64, 67],
      [50, 53, 57],
      [57, 64, 69],
    ]),
    drums:
      'CHK.S.HKKHK.S.HO' +
      'KHK.S.HKKHK.S.TT' +
      'CHK.S.HOKHK.S.HO' +
      'KHK.S.HKKKHKTTSS',
  },

  // Stage 10: Sovereign Apex — Iconic 164 BPM Final Boss Opus (D minor -> F -> Gm -> A7)
  10: {
    bpm: 164,
    leadType: 'square',
    harmonyType: 'sawtooth',
    bassType: 'sawtooth',
    lead: [
      // Section A1: iconic chromatic final boss riff
      62, 62, 74, 0, 69, 0, 68, 67, 65, 62, 65, 67, 60, 60, 74, 0,
      59, 59, 74, 0, 69, 0, 68, 67, 65, 67, 69, 74, 76, 77, 79, 0,
      // Section A2: upper answer & chromatic cascade
      81, 0, 79, 77, 76, 74, 73, 74, 76, 0, 79, 77, 76, 74, 72, 0,
      74, 0, 77, 79, 81, 0, 82, 81, 79, 77, 76, 74, 73, 76, 81, 0,
      // Section B: dramatic Hopes-and-Dreams / Battle chorus modulation
      77, 0, 79, 81, 86, 0, 84, 81, 79, 0, 81, 82, 84, 0, 79, 0,
      77, 0, 79, 81, 84, 0, 82, 81, 79, 77, 76, 74, 76, 0, 81, 0,
      // Section C: full climax double-octave blitz
      74, 74, 86, 0, 81, 0, 80, 79, 77, 74, 77, 79, 72, 72, 86, 0,
      71, 71, 86, 0, 81, 0, 80, 79, 77, 79, 81, 85, 86, 0, 86, 0,
    ],
    harmony: [
      57, 57, 69, 0, 65, 0, 64, 62, 62, 57, 62, 64, 55, 55, 69, 0,
      55, 55, 69, 0, 65, 0, 64, 62, 61, 62, 64, 69, 72, 74, 76, 0,
      77, 0, 76, 74, 72, 70, 69, 70, 72, 0, 76, 74, 72, 70, 69, 0,
      69, 0, 74, 76, 77, 0, 79, 77, 76, 74, 72, 70, 69, 73, 76, 0,
      74, 0, 76, 77, 81, 0, 79, 77, 75, 0, 77, 79, 81, 0, 75, 0,
      74, 0, 76, 77, 81, 0, 79, 77, 76, 74, 73, 70, 73, 0, 76, 0,
      69, 69, 81, 0, 77, 0, 76, 74, 74, 69, 74, 76, 67, 67, 81, 0,
      67, 67, 81, 0, 77, 0, 76, 74, 73, 74, 77, 81, 81, 0, 81, 0,
    ],
    bass: [
      38, 38, 50, 38, 38, 50, 38, 50, 36, 36, 48, 36, 36, 48, 36, 48,
      35, 35, 47, 35, 35, 47, 35, 47, 34, 34, 46, 34, 36, 48, 40, 52,
      41, 41, 53, 41, 40, 40, 52, 40, 38, 38, 50, 38, 36, 36, 48, 36,
      34, 34, 46, 34, 31, 31, 43, 31, 33, 37, 45, 49, 57, 45, 49, 45,
      46, 46, 58, 46, 46, 58, 46, 58, 48, 48, 60, 48, 48, 60, 48, 60,
      41, 41, 53, 41, 43, 43, 55, 43, 45, 45, 57, 45, 33, 37, 45, 49,
      38, 38, 50, 38, 38, 50, 38, 50, 36, 36, 48, 36, 36, 48, 36, 48,
      35, 35, 47, 35, 34, 34, 46, 34, 33, 37, 45, 49, 38, 0, 50, 0,
    ],
    arp: [
      ...buildArpBar([62, 62, 60, 60], [0, 3, 7, 12]),
      ...buildArpBar([59, 59, 58, 60], [0, 3, 7, 12]),
      ...buildArpBar([53, 52, 50, 48], [0, 4, 7, 12]),
      ...buildArpBar([58, 55, 57, 57], [0, 3, 7, 12]),
      ...buildArpBar([58, 58, 60, 60], [0, 4, 7, 12]),
      ...buildArpBar([53, 55, 57, 57], [0, 3, 7, 12]),
      ...buildArpBar([62, 62, 60, 60], [0, 3, 7, 12]),
      ...buildArpBar([59, 58, 57, 62], [0, 4, 7, 12]),
    ],
    pad: buildPadSection([
      [50, 53, 57],
      [48, 52, 55],
      [53, 57, 60],
      [45, 49, 52],
      [46, 50, 53],
      [48, 52, 55],
      [50, 53, 57],
      [45, 52, 57],
    ]),
    drums:
      'CHHKSKHHKHHKSKHO' +
      'KHHKSKHHKHHKSKTT' +
      'CHHKSKHHKHHKSKHO' +
      'KHHKSKHHKKHKTTSS',
  },
};

// Suppress unused helper lint while keeping shiftNotes handy
void shiftNotes;

let bgmMuted = false;
let activeStage: number | null = null;
let stepIdx = 0;
let nextNoteTime = 0;
let schedulerTimer: number | null = null;
const muteListeners = new Set<(muted: boolean) => void>();

let masterBus: DynamicsCompressorNode | null = null;
let masterGain: GainNode | null = null;

function getMasterBus(ctx: AudioContext): AudioNode {
  if (masterBus && masterGain) {
    return masterBus;
  }
  const comp = ctx.createDynamicsCompressor();
  comp.threshold.setValueAtTime(-16, ctx.currentTime);
  comp.knee.setValueAtTime(18, ctx.currentTime);
  comp.ratio.setValueAtTime(4, ctx.currentTime);
  comp.attack.setValueAtTime(0.004, ctx.currentTime);
  comp.release.setValueAtTime(0.14, ctx.currentTime);

  const g = ctx.createGain();
  g.gain.setValueAtTime(0.88, ctx.currentTime);
  comp.connect(g);
  g.connect(ctx.destination);
  masterBus = comp;
  masterGain = g;
  return comp;
}

export function isBgmMuted(): boolean {
  return bgmMuted;
}

export function onBgmMuteChange(fn: (muted: boolean) => void): () => void {
  muteListeners.add(fn);
  return () => muteListeners.delete(fn);
}

export function toggleBgmMute(): boolean {
  bgmMuted = !bgmMuted;
  muteListeners.forEach((fn) => fn(bgmMuted));
  return bgmMuted;
}

function scheduleNote(
  ctx: AudioContext,
  freq: number,
  when: number,
  dur: number,
  type: OscillatorType,
  vol: number,
  filterFreq?: number,
  detuneCents = 0,
): void {
  const bus = getMasterBus(ctx);
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, when);
  if (detuneCents !== 0) {
    osc.detune.setValueAtTime(detuneCents, when);
  }
  gain.gain.setValueAtTime(0.0001, when);
  gain.gain.linearRampToValueAtTime(vol, when + 0.008);
  gain.gain.exponentialRampToValueAtTime(0.0007, when + dur);

  if (filterFreq) {
    const flt = ctx.createBiquadFilter();
    flt.type = 'lowpass';
    flt.frequency.setValueAtTime(filterFreq, when);
    osc.connect(flt);
    flt.connect(gain);
  } else {
    osc.connect(gain);
  }
  gain.connect(bus);
  osc.start(when);
  osc.stop(when + dur + 0.025);
}

function schedulePadChord(
  ctx: AudioContext,
  midis: number[],
  when: number,
  dur: number,
): void {
  const bus = getMasterBus(ctx);
  const flt = ctx.createBiquadFilter();
  flt.type = 'lowpass';
  flt.frequency.setValueAtTime(1450, when);
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, when);
  g.gain.linearRampToValueAtTime(0.015, when + Math.min(0.14, dur * 0.25));
  g.gain.exponentialRampToValueAtTime(0.0006, when + dur);
  flt.connect(g);
  g.connect(bus);

  for (let i = 0; i < midis.length; i++) {
    const osc = ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(mtof(midis[i]), when);
    osc.detune.setValueAtTime(i % 2 === 0 ? -5 : 5, when);
    osc.connect(flt);
    osc.start(when);
    osc.stop(when + dur + 0.03);
  }
}

function scheduleDrum(ctx: AudioContext, kind: string, when: number): void {
  const bus = getMasterBus(ctx);
  if (kind === 'K') {
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(150, when);
    osc.frequency.exponentialRampToValueAtTime(42, when + 0.085);
    g.gain.setValueAtTime(0.085, when);
    g.gain.exponentialRampToValueAtTime(0.001, when + 0.095);
    osc.connect(g);
    g.connect(bus);
    osc.start(when);
    osc.stop(when + 0.11);
  } else if (kind === 'T') {
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(210, when);
    osc.frequency.exponentialRampToValueAtTime(88, when + 0.11);
    g.gain.setValueAtTime(0.055, when);
    g.gain.exponentialRampToValueAtTime(0.001, when + 0.12);
    osc.connect(g);
    g.connect(bus);
    osc.start(when);
    osc.stop(when + 0.13);
  } else if (kind === 'S' || kind === 'H' || kind === 'O' || kind === 'C') {
    const src = ctx.createBufferSource();
    src.buffer = getNoiseBuffer(ctx);
    const filter = ctx.createBiquadFilter();
    filter.type = kind === 'S' ? 'bandpass' : 'highpass';
    filter.frequency.setValueAtTime(
      kind === 'S' ? 1950 : kind === 'C' ? 4200 : kind === 'O' ? 5400 : 6800,
      when,
    );
    const g = ctx.createGain();
    const dur = kind === 'C' ? 0.34 : kind === 'O' ? 0.16 : kind === 'S' ? 0.085 : 0.032;
    const peak = kind === 'C' ? 0.044 : kind === 'O' ? 0.028 : kind === 'S' ? 0.042 : 0.017;
    g.gain.setValueAtTime(peak, when);
    g.gain.exponentialRampToValueAtTime(0.0007, when + dur);
    src.connect(filter);
    filter.connect(g);
    g.connect(bus);
    src.start(when);
    src.stop(when + dur + 0.02);
  }
}

function pumpScheduler(): void {
  if (activeStage === null) return;
  const ctx = getAudioContext();
  if (!ctx) return;
  const track = TRACKS[activeStage] || TRACKS[1];
  const stepSec = 60 / track.bpm / 4; // 16th note duration
  const totalSteps = track.lead.length; // 128

  if (nextNoteTime < ctx.currentTime - 0.16) {
    nextNoteTime = ctx.currentTime + 0.02;
  }

  while (nextNoteTime < ctx.currentTime + 0.13) {
    if (!bgmMuted) {
      const i = stepIdx % totalSteps;

      const leadMidi = track.lead[i];
      if (leadMidi > 0) {
        scheduleNote(ctx, mtof(leadMidi), nextNoteTime, stepSec * 0.9, track.leadType, 0.034, 4800, 0);
      }

      const harmMidi = track.harmony[i];
      if (harmMidi > 0) {
        scheduleNote(
          ctx,
          mtof(harmMidi),
          nextNoteTime,
          stepSec * 0.85,
          track.harmonyType,
          0.02,
          2900,
          4,
        );
      }

      const bassMidi = track.bass[i];
      if (bassMidi > 0) {
        scheduleNote(
          ctx,
          mtof(bassMidi),
          nextNoteTime,
          stepSec * 0.88,
          track.bassType,
          0.044,
          1100,
        );
      }

      const arpMidi = track.arp[i];
      if (arpMidi > 0) {
        scheduleNote(ctx, mtof(arpMidi), nextNoteTime, stepSec * 0.66, 'triangle', 0.016, 3600);
      }

      const padChord = track.pad[i];
      if (padChord && padChord.length > 0) {
        schedulePadChord(ctx, padChord, nextNoteTime, stepSec * 15.2);
      }

      const drum = track.drums[stepIdx % track.drums.length];
      if (drum !== '.') {
        scheduleDrum(ctx, drum, nextNoteTime);
      }
    }
    nextNoteTime += stepSec;
    stepIdx = (stepIdx + 1) % totalSteps;
  }
}

export function startBgm(stageNumber: number): void {
  if (typeof window === 'undefined') return;
  const ctx = getAudioContext();
  if (activeStage === stageNumber && schedulerTimer !== null) return;
  activeStage = stageNumber;
  stepIdx = 0;
  nextNoteTime = (ctx?.currentTime ?? 0) + 0.03;
  if (schedulerTimer !== null) {
    window.clearInterval(schedulerTimer);
  }
  pumpScheduler();
  schedulerTimer = window.setInterval(pumpScheduler, 42);
}

export function stopBgm(): void {
  activeStage = null;
  if (schedulerTimer !== null && typeof window !== 'undefined') {
    window.clearInterval(schedulerTimer);
    schedulerTimer = null;
  }
}
