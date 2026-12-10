import { getAudioContext, getNoiseBuffer } from './sfx';

/** Convert MIDI note number (e.g. 69 = A4) to Hz */
function mtof(midi: number): number {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

interface BgmTrack {
  bpm: number;
  leadType: OscillatorType | 'rhodes';
  harmonyType: OscillatorType | 'rhodes';
  bassType: OscillatorType;
  /** 128-step (8 bars of 16th notes: A1-A2-B-C) catchy lead melody; 0 = rest */
  lead: number[];
  /** 128-step counter-melody / 7th-9th jazz stab / brass accent; 0 = rest */
  harmony: number[];
  /** 128-step walking / funk sub-bassline; 0 = rest */
  bass: number[];
  /** 128-step fast synth-jazz arpeggio; 0 = rest */
  arp: number[];
  /** 128-step warm 4-5 note jazz chord-pad trigger notes */
  pad: number[][];
  /** 64-step percussion pattern: K=kick, S=snare, H=closed hat, O=open hat, T=tom, C=crash, .=rest */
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

function buildPadSection(chords: number[][], stepsPerChord = 16): number[][] {
  const out: number[][] = [];
  for (const ch of chords) {
    out.push(ch);
    for (let k = 1; k < stepsPerChord; k++) out.push([]);
  }
  return out;
}

// 11 multi-instrument 128-step (8-bar A1-A2-B-C) Synth-Jazz / Acid-Jazz & Symphonic Synth-Rock suites
const TRACKS: Record<number, BgmTrack> = {
  // Stage 1: Iron Bastion — Acid-Jazz Funk-Rock Opener in A minor9 (134 BPM)
  1: {
    bpm: 134,
    leadType: 'rhodes',
    harmonyType: 'triangle',
    bassType: 'sawtooth',
    lead: [
      69, 0, 72, 0, 76, 0, 74, 72, 71, 0, 72, 74, 76, 0, 69, 0,
      79, 0, 76, 0, 74, 72, 71, 0, 72, 74, 76, 79, 81, 0, 76, 0,
      81, 0, 79, 76, 77, 0, 76, 74, 72, 0, 74, 72, 71, 0, 69, 0,
      69, 72, 76, 0, 79, 0, 76, 74, 76, 0, 74, 72, 71, 72, 76, 0,
      77, 0, 77, 79, 81, 0, 77, 0, 79, 0, 79, 81, 83, 0, 79, 0,
      76, 0, 74, 72, 71, 0, 72, 74, 76, 79, 81, 0, 83, 0, 79, 0,
      81, 0, 81, 83, 84, 0, 81, 79, 77, 0, 79, 77, 76, 0, 72, 0,
      74, 76, 77, 79, 81, 0, 83, 0, 84, 0, 83, 81, 79, 0, 76, 0,
    ],
    harmony: [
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
      45, 0, 45, 57, 52, 0, 45, 48, 43, 0, 43, 55, 50, 0, 43, 47,
      41, 0, 41, 53, 48, 0, 41, 45, 40, 0, 47, 52, 56, 0, 40, 44,
      45, 48, 57, 45, 41, 45, 53, 41, 43, 47, 55, 43, 40, 44, 52, 40,
      45, 48, 57, 45, 43, 47, 55, 43, 41, 45, 53, 41, 40, 47, 52, 40,
      41, 45, 53, 41, 41, 53, 48, 53, 43, 47, 55, 43, 43, 55, 50, 55,
      40, 43, 52, 40, 40, 52, 47, 52, 45, 48, 57, 45, 43, 47, 55, 43,
      41, 45, 53, 41, 41, 53, 48, 53, 43, 47, 55, 43, 45, 48, 57, 45,
      50, 53, 62, 50, 43, 47, 55, 43, 45, 0, 52, 0, 40, 47, 52, 0,
    ],
    arp: [
      ...buildArpBar([57, 57, 55, 55], [0, 3, 7, 10, 14]),
      ...buildArpBar([53, 53, 52, 52], [0, 4, 7, 11]),
      ...buildArpBar([57, 53, 55, 52], [0, 3, 7, 10]),
      ...buildArpBar([57, 55, 53, 52], [0, 4, 7, 11]),
      ...buildArpBar([53, 53, 55, 55], [0, 4, 7, 11]),
      ...buildArpBar([52, 52, 57, 55], [0, 3, 7, 10]),
      ...buildArpBar([53, 53, 55, 57], [0, 4, 7, 11]),
      ...buildArpBar([50, 55, 57, 52], [0, 3, 7, 10]),
    ],
    pad: buildPadSection([
      [57, 60, 64, 67, 71],
      [55, 59, 62, 65, 69],
      [53, 57, 60, 64],
      [52, 56, 59, 62],
      [53, 57, 60, 64, 67],
      [55, 59, 62, 65],
      [53, 57, 60, 64],
      [52, 59, 62, 68],
    ]),
    drums:
      'C.H.S.HOK.KHS.HO' +
      'K.H.S.H.K.KHS.TT' +
      'C.H.S.HOK.KHS.HO' +
      'K.H.S.HOKKSKTTSS',
  },

  // Stage 2: Elemental Skyway — Soaring Synth-Jazz Aerial Chase in D minor9 (142 BPM)
  2: {
    bpm: 142,
    leadType: 'triangle',
    harmonyType: 'rhodes',
    bassType: 'sawtooth',
    lead: [
      62, 0, 69, 72, 74, 0, 76, 77, 76, 0, 74, 72, 69, 0, 72, 0,
      74, 0, 77, 81, 79, 0, 77, 76, 74, 76, 77, 79, 81, 0, 76, 0,
      86, 0, 84, 81, 79, 0, 77, 76, 74, 0, 72, 74, 76, 0, 69, 0,
      70, 72, 74, 76, 77, 0, 79, 77, 76, 0, 74, 72, 74, 0, 81, 0,
      // B: syncopated Funk-Jazz sky bridge Bbmaj7 -> C9 -> Am7 -> Dm9
      77, 0, 81, 84, 0, 81, 79, 77, 79, 0, 81, 83, 84, 0, 79, 0,
      76, 0, 79, 81, 84, 0, 83, 81, 79, 77, 76, 74, 76, 0, 81, 0,
      // C: octave takeoff
      74, 0, 81, 84, 86, 0, 88, 89, 88, 0, 86, 84, 81, 0, 84, 0,
      86, 0, 84, 81, 79, 0, 77, 76, 74, 76, 79, 81, 86, 0, 81, 0,
    ],
    harmony: [
      57, 0, 64, 67, 69, 0, 72, 72, 71, 0, 69, 67, 64, 0, 67, 0,
      69, 0, 72, 76, 74, 0, 72, 71, 69, 71, 72, 74, 76, 0, 71, 0,
      81, 0, 79, 76, 74, 0, 72, 71, 69, 0, 67, 69, 71, 0, 64, 0,
      65, 67, 69, 71, 72, 0, 74, 72, 71, 0, 69, 67, 69, 0, 76, 0,
      72, 0, 76, 79, 0, 76, 74, 72, 74, 0, 76, 79, 79, 0, 74, 0,
      71, 0, 74, 76, 79, 0, 79, 76, 74, 72, 71, 69, 71, 0, 76, 0,
      69, 0, 76, 79, 81, 0, 83, 84, 83, 0, 81, 79, 76, 0, 79, 0,
      81, 0, 79, 76, 74, 0, 72, 71, 69, 71, 74, 76, 81, 0, 76, 0,
    ],
    bass: [
      38, 0, 50, 41, 38, 45, 50, 38, 36, 0, 48, 40, 36, 43, 48, 36,
      34, 0, 46, 38, 34, 41, 46, 34, 33, 0, 45, 37, 33, 40, 45, 37,
      38, 41, 50, 38, 36, 40, 48, 36, 34, 38, 46, 34, 33, 37, 45, 33,
      34, 38, 46, 34, 36, 40, 48, 36, 33, 37, 45, 33, 38, 45, 50, 38,
      34, 38, 46, 34, 34, 46, 41, 46, 36, 40, 48, 36, 36, 48, 43, 48,
      33, 36, 45, 33, 33, 45, 40, 45, 38, 41, 50, 38, 33, 40, 45, 33,
      38, 41, 50, 38, 38, 45, 50, 38, 36, 40, 48, 36, 36, 43, 48, 36,
      34, 38, 46, 34, 36, 40, 48, 36, 33, 37, 45, 49, 38, 0, 50, 0,
    ],
    arp: [
      ...buildArpBar([50, 50, 48, 48], [0, 3, 7, 10, 14]),
      ...buildArpBar([46, 46, 45, 49], [0, 4, 7, 11]),
      ...buildArpBar([50, 48, 46, 45], [0, 3, 7, 10]),
      ...buildArpBar([46, 48, 45, 50], [0, 4, 7, 11]),
      ...buildArpBar([46, 46, 48, 48], [0, 4, 7, 11]),
      ...buildArpBar([45, 45, 50, 45], [0, 3, 7, 10]),
      ...buildArpBar([50, 50, 48, 48], [0, 3, 7, 10]),
      ...buildArpBar([46, 48, 45, 50], [0, 4, 7, 11]),
    ],
    pad: buildPadSection([
      [50, 53, 57, 60, 64],
      [48, 52, 55, 59],
      [46, 50, 53, 57, 60],
      [45, 49, 52, 55],
      [46, 50, 53, 57],
      [48, 52, 55, 58, 62],
      [50, 53, 57, 60],
      [45, 52, 55, 61],
    ]),
    drums:
      'C.HKS.HOK.KHS.HO' +
      'K.HKS.H.K.KHS.TT' +
      'C.HKS.HOKHHKS.HO' +
      'K.HKS.HOKKHKTTSS',
  },

  // Stage 3: Twin Surge — Fast E-minor9 Acid-Jazz Dual Funk (148 BPM)
  3: {
    bpm: 148,
    leadType: 'square',
    harmonyType: 'rhodes',
    bassType: 'sawtooth',
    lead: [
      64, 67, 71, 76, 0, 74, 71, 0, 72, 71, 69, 67, 66, 67, 71, 0,
      64, 67, 71, 79, 0, 78, 76, 0, 74, 72, 71, 69, 71, 0, 76, 0,
      79, 0, 78, 76, 74, 0, 72, 71, 69, 71, 72, 74, 76, 0, 71, 0,
      72, 74, 76, 79, 0, 78, 76, 74, 72, 71, 69, 67, 66, 0, 64, 0,
      72, 0, 76, 79, 78, 0, 74, 71, 72, 0, 74, 76, 79, 0, 76, 0,
      81, 0, 79, 78, 76, 0, 74, 72, 71, 74, 76, 78, 83, 0, 79, 0,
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
      40, 43, 52, 40, 40, 52, 47, 52, 48, 52, 60, 48, 47, 50, 59, 47,
      40, 43, 52, 40, 43, 47, 55, 43, 45, 48, 57, 45, 47, 51, 54, 47,
      43, 47, 55, 43, 42, 45, 54, 42, 40, 43, 52, 40, 47, 51, 59, 47,
      48, 52, 60, 48, 50, 54, 62, 50, 45, 48, 57, 45, 47, 54, 59, 47,
      48, 52, 60, 48, 50, 54, 62, 50, 40, 43, 52, 40, 43, 47, 55, 43,
      45, 48, 57, 45, 50, 54, 62, 50, 47, 51, 59, 47, 47, 54, 59, 47,
      40, 43, 52, 40, 40, 52, 47, 52, 48, 52, 60, 48, 47, 51, 59, 47,
      40, 43, 52, 40, 45, 48, 57, 45, 47, 54, 59, 47, 40, 47, 52, 40,
    ],
    arp: [
      ...buildArpBar([52, 52, 48, 47], [0, 3, 7, 10, 14]),
      ...buildArpBar([52, 55, 57, 59], [0, 4, 7, 11]),
      ...buildArpBar([55, 54, 52, 59], [0, 3, 7, 10]),
      ...buildArpBar([48, 50, 57, 59], [0, 4, 7, 11]),
      ...buildArpBar([48, 50, 52, 55], [0, 4, 7, 11]),
      ...buildArpBar([57, 50, 59, 59], [0, 3, 7, 10]),
      ...buildArpBar([52, 52, 48, 47], [0, 3, 7, 10]),
      ...buildArpBar([52, 57, 59, 52], [0, 4, 7, 11]),
    ],
    pad: buildPadSection([
      [52, 55, 59, 62, 66],
      [48, 52, 55, 59],
      [55, 59, 62, 66],
      [47, 51, 54, 57],
      [48, 52, 55, 59, 62],
      [50, 54, 57, 60],
      [52, 55, 59, 62],
      [47, 54, 57, 63],
    ]),
    drums:
      'CHHKS.HKK.HKS.HO' +
      'KHHKS.HKK.HKS.TT' +
      'CHHKS.HKKHHKS.HO' +
      'KHHKSKHHKKSSTTSS',
  },

  // Stage 4: Stealth Ambush — Cool 116 BPM Acid-Jazz Rhodes Stealth Groove (C minor11)
  4: {
    bpm: 116,
    leadType: 'rhodes',
    harmonyType: 'triangle',
    bassType: 'triangle',
    lead: [
      72, 0, 0, 75, 79, 0, 77, 75, 74, 0, 70, 0, 72, 0, 67, 0,
      68, 0, 72, 75, 79, 0, 77, 74, 75, 0, 72, 70, 67, 0, 0, 0,
      72, 0, 75, 79, 82, 0, 80, 79, 77, 0, 75, 74, 72, 0, 70, 0,
      68, 0, 72, 74, 75, 0, 74, 72, 71, 0, 74, 79, 77, 0, 75, 0,
      // B: slick Rhodes jazz bridge Abmaj9 -> G7#9 -> Cm9
      75, 0, 79, 82, 0, 80, 79, 75, 74, 0, 77, 80, 0, 79, 77, 74,
      72, 0, 75, 79, 0, 77, 75, 72, 74, 0, 71, 74, 77, 0, 75, 0,
      // C: confident sneak turnaround
      79, 0, 75, 72, 74, 0, 77, 75, 72, 0, 70, 67, 68, 0, 70, 0,
      72, 0, 75, 79, 82, 0, 80, 79, 77, 0, 74, 71, 72, 0, 0, 0,
    ],
    harmony: [
      63, 0, 0, 67, 70, 0, 68, 67, 67, 0, 63, 0, 67, 0, 62, 0,
      63, 0, 67, 70, 74, 0, 70, 67, 68, 0, 67, 63, 62, 0, 0, 0,
      67, 0, 70, 74, 75, 0, 74, 72, 70, 0, 68, 67, 67, 0, 63, 0,
      63, 0, 67, 68, 70, 0, 68, 67, 65, 0, 68, 71, 71, 0, 67, 0,
      68, 0, 72, 75, 0, 74, 72, 68, 67, 0, 71, 74, 0, 71, 70, 67,
      67, 0, 70, 74, 0, 72, 70, 67, 67, 0, 65, 68, 71, 0, 67, 0,
      72, 0, 70, 67, 68, 0, 71, 70, 67, 0, 63, 62, 63, 0, 65, 0,
      67, 0, 70, 74, 75, 0, 74, 72, 71, 0, 68, 65, 67, 0, 0, 0,
    ],
    bass: [
      36, 0, 0, 48, 36, 0, 43, 46, 39, 0, 0, 51, 39, 0, 46, 48,
      44, 0, 0, 56, 44, 0, 51, 48, 43, 0, 47, 50, 43, 0, 46, 43,
      36, 0, 48, 39, 36, 43, 46, 48, 41, 0, 53, 44, 41, 48, 51, 53,
      44, 0, 56, 48, 44, 0, 51, 48, 43, 0, 47, 50, 43, 50, 55, 43,
      44, 0, 56, 48, 44, 51, 56, 44, 43, 0, 55, 47, 43, 50, 55, 43,
      36, 0, 48, 43, 36, 46, 48, 36, 41, 0, 53, 44, 43, 47, 50, 43,
      36, 0, 48, 39, 41, 0, 53, 44, 43, 0, 55, 47, 44, 0, 46, 0,
      36, 0, 48, 43, 39, 0, 51, 46, 43, 0, 50, 47, 36, 0, 48, 0,
    ],
    arp: [
      ...buildArpBar([60, 60, 63, 63], [0, 3, 7, 10, 14]),
      ...buildArpBar([56, 56, 55, 55], [0, 4, 7, 11]),
      ...buildArpBar([60, 60, 53, 53], [0, 3, 7, 10]),
      ...buildArpBar([56, 56, 55, 55], [0, 4, 7, 11]),
      ...buildArpBar([56, 56, 55, 55], [0, 4, 7, 11]),
      ...buildArpBar([60, 60, 53, 55], [0, 3, 7, 10]),
      ...buildArpBar([60, 53, 55, 56], [0, 3, 7, 10]),
      ...buildArpBar([60, 63, 55, 60], [0, 4, 7, 11]),
    ],
    pad: buildPadSection([
      [60, 63, 67, 70, 74],
      [56, 60, 63, 67],
      [53, 56, 60, 63, 67],
      [55, 59, 62, 65, 70],
      [56, 60, 63, 67],
      [60, 63, 67, 70],
      [53, 56, 60, 65],
      [55, 59, 62, 65, 68],
    ]),
    drums:
      'K..HS.HO.K.HS.H.' +
      'K..HS.H..KKHS.HO' +
      'K..HS.HO.K.HS.H.' +
      'K..HS.HO.K.HS.TT',
  },

  // Stage 5: Prism Tempest — Jazzy F#m9 Electro-Swing Bullet Dance (154 BPM)
  5: {
    bpm: 154,
    leadType: 'square',
    harmonyType: 'rhodes',
    bassType: 'triangle',
    lead: [
      66, 69, 73, 0, 72, 73, 76, 0, 74, 73, 71, 69, 68, 69, 73, 0,
      66, 73, 78, 0, 77, 78, 81, 0, 79, 78, 76, 74, 73, 71, 69, 0,
      78, 76, 74, 73, 71, 73, 74, 0, 76, 74, 73, 71, 69, 71, 73, 0,
      66, 68, 69, 71, 73, 74, 76, 78, 81, 0, 78, 0, 73, 0, 69, 0,
      74, 0, 78, 81, 0, 78, 76, 74, 73, 0, 76, 80, 0, 78, 76, 73,
      71, 0, 74, 78, 0, 76, 74, 71, 73, 74, 76, 78, 80, 0, 73, 0,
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
      42, 45, 54, 42, 42, 49, 54, 42, 38, 42, 50, 38, 40, 44, 52, 40,
      42, 45, 54, 42, 45, 49, 57, 45, 47, 50, 59, 47, 49, 53, 61, 49,
      38, 50, 45, 50, 40, 52, 47, 52, 45, 57, 52, 57, 49, 61, 56, 61,
      42, 54, 49, 54, 47, 59, 54, 59, 49, 61, 56, 61, 42, 49, 54, 42,
      38, 50, 45, 50, 38, 50, 45, 50, 49, 61, 56, 61, 49, 61, 56, 61,
      47, 59, 54, 59, 47, 59, 54, 59, 49, 61, 56, 61, 49, 53, 56, 61,
      42, 54, 49, 54, 42, 54, 49, 54, 38, 50, 45, 50, 40, 52, 47, 52,
      42, 54, 49, 54, 47, 59, 54, 59, 49, 56, 61, 49, 42, 0, 54, 0,
    ],
    arp: [
      ...buildArpBar([54, 54, 50, 52], [0, 3, 7, 10, 14]),
      ...buildArpBar([54, 57, 59, 61], [0, 4, 7, 11]),
      ...buildArpBar([50, 52, 57, 61], [0, 4, 7, 11]),
      ...buildArpBar([54, 59, 61, 54], [0, 3, 7, 10]),
      ...buildArpBar([50, 50, 61, 61], [0, 4, 7, 11]),
      ...buildArpBar([59, 59, 61, 61], [0, 3, 7, 10]),
      ...buildArpBar([54, 54, 50, 52], [0, 3, 7, 10]),
      ...buildArpBar([54, 59, 61, 54], [0, 4, 7, 11]),
    ],
    pad: buildPadSection([
      [54, 57, 61, 64, 68],
      [50, 54, 57, 61],
      [50, 54, 57, 61, 64],
      [49, 53, 56, 59],
      [50, 54, 57, 61],
      [59, 62, 66, 69],
      [54, 57, 61, 64],
      [49, 56, 59, 64],
    ]),
    drums:
      'CHSHKHSHKHSHKHSO' +
      'KHSHKHSHKHSHKHTT' +
      'CHSHKHSHKHSHKHSO' +
      'KHSHKHSHKKSHKSSS',
  },

  // Stage 6: Cyber Negotiation Terminal — Chill 106 BPM Rhodes Lounge & Walking Jazz (G minor9)
  6: {
    bpm: 106,
    leadType: 'rhodes',
    harmonyType: 'rhodes',
    bassType: 'triangle',
    lead: [
      70, 0, 74, 0, 77, 0, 75, 74, 72, 0, 69, 0, 70, 0, 67, 0,
      63, 0, 67, 70, 74, 0, 72, 70, 69, 0, 66, 0, 67, 0, 0, 0,
      74, 0, 77, 81, 79, 0, 77, 75, 74, 0, 72, 70, 69, 0, 67, 0,
      67, 70, 74, 0, 75, 0, 74, 72, 70, 0, 69, 66, 67, 0, 0, 0,
      // B: warm Ebmaj9 -> F13 -> Dm9 -> G7alt lounge improvisation
      75, 0, 79, 82, 0, 81, 79, 77, 75, 0, 77, 79, 81, 0, 77, 0,
      74, 0, 77, 81, 0, 79, 77, 74, 72, 0, 75, 74, 70, 0, 69, 0,
      // C: relaxed terminal resolution
      70, 0, 74, 0, 77, 0, 75, 74, 72, 0, 70, 69, 67, 0, 70, 0,
      75, 0, 74, 72, 70, 0, 69, 67, 66, 0, 69, 72, 74, 0, 70, 0,
    ],
    harmony: [
      62, 0, 67, 0, 70, 0, 69, 67, 65, 0, 63, 0, 65, 0, 62, 0,
      58, 0, 62, 65, 69, 0, 67, 65, 63, 0, 60, 0, 62, 0, 0, 0,
      67, 0, 70, 74, 72, 0, 70, 69, 67, 0, 65, 63, 63, 0, 62, 0,
      62, 65, 69, 0, 70, 0, 69, 67, 65, 0, 63, 60, 62, 0, 0, 0,
      67, 0, 70, 74, 0, 74, 72, 70, 69, 0, 70, 72, 74, 0, 70, 0,
      67, 0, 70, 74, 0, 72, 70, 67, 65, 0, 69, 67, 63, 0, 62, 0,
      63, 0, 67, 0, 70, 0, 69, 67, 65, 0, 63, 62, 62, 0, 63, 0,
      67, 0, 67, 65, 63, 0, 62, 60, 60, 0, 63, 66, 69, 0, 62, 0,
    ],
    bass: [
      43, 0, 0, 46, 50, 0, 46, 43, 39, 0, 0, 43, 46, 0, 43, 39,
      36, 0, 0, 43, 48, 0, 43, 39, 38, 0, 0, 42, 45, 0, 42, 38,
      43, 0, 46, 50, 48, 0, 46, 43, 39, 0, 43, 46, 41, 0, 45, 48,
      43, 0, 46, 50, 39, 0, 43, 46, 38, 0, 45, 42, 43, 0, 46, 0,
      39, 0, 43, 46, 51, 0, 46, 43, 41, 0, 45, 48, 53, 0, 48, 45,
      38, 0, 41, 45, 50, 0, 45, 41, 43, 0, 46, 50, 38, 0, 45, 42,
      43, 0, 46, 50, 39, 0, 43, 46, 41, 0, 45, 48, 43, 0, 46, 43,
      39, 0, 43, 46, 38, 0, 42, 45, 50, 0, 45, 42, 43, 0, 31, 0,
    ],
    arp: [
      ...buildArpBar([55, 55, 51, 51], [0, 3, 7, 10, 14]),
      ...buildArpBar([48, 48, 50, 50], [0, 3, 7, 10]),
      ...buildArpBar([55, 51, 53, 55], [0, 3, 7, 10]),
      ...buildArpBar([55, 51, 50, 55], [0, 4, 7, 11]),
      ...buildArpBar([51, 51, 53, 53], [0, 4, 7, 11]),
      ...buildArpBar([50, 50, 55, 50], [0, 3, 7, 10]),
      ...buildArpBar([55, 51, 53, 55], [0, 3, 7, 10]),
      ...buildArpBar([51, 50, 50, 55], [0, 4, 7, 11]),
    ],
    pad: buildPadSection([
      [55, 58, 62, 65, 69],
      [48, 51, 55, 58, 62],
      [51, 55, 58, 62, 65],
      [50, 54, 57, 60, 64],
      [51, 55, 58, 62],
      [53, 57, 60, 64, 67],
      [50, 53, 57, 60],
      [55, 58, 62, 65],
    ]),
    drums:
      'K..H.HS..K.H.H..' +
      'K..H.HSO.K.H.HT.' +
      'K..H.HS..K.H.H..' +
      'K..H.HSO.KKH.HS.',
  },

  // Stage 7: Baton Relay — B-minor9 Snappy Dual-Voice Acid-Jazz (148 BPM)
  7: {
    bpm: 148,
    leadType: 'square',
    harmonyType: 'rhodes',
    bassType: 'triangle',
    lead: [
      71, 0, 74, 78, 0, 76, 74, 73, 71, 0, 67, 69, 71, 0, 74, 0,
      79, 0, 78, 76, 74, 0, 73, 71, 73, 74, 76, 78, 83, 0, 78, 0,
      83, 0, 81, 79, 78, 0, 76, 74, 73, 74, 76, 78, 79, 0, 78, 0,
      74, 76, 78, 79, 81, 0, 78, 76, 74, 0, 73, 71, 73, 0, 78, 0,
      79, 0, 79, 81, 83, 0, 79, 0, 81, 0, 81, 83, 85, 0, 81, 0,
      78, 0, 76, 74, 73, 0, 74, 76, 78, 81, 83, 0, 85, 0, 81, 0,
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
      47, 50, 59, 47, 43, 47, 55, 43, 45, 49, 57, 45, 47, 50, 59, 47,
      43, 47, 55, 43, 42, 46, 54, 42, 45, 49, 57, 47, 42, 49, 54, 42,
      47, 50, 59, 47, 45, 49, 57, 45, 43, 47, 55, 43, 42, 46, 54, 42,
      43, 47, 55, 43, 45, 49, 57, 45, 47, 50, 59, 42, 47, 54, 59, 47,
      43, 47, 55, 43, 43, 55, 50, 55, 45, 49, 57, 45, 45, 57, 52, 57,
      42, 46, 54, 42, 42, 54, 49, 54, 47, 50, 59, 45, 42, 49, 54, 42,
      47, 50, 59, 47, 43, 47, 55, 43, 45, 49, 57, 45, 47, 50, 59, 47,
      43, 47, 55, 42, 45, 49, 57, 45, 42, 49, 54, 42, 47, 0, 59, 0,
    ],
    arp: [
      ...buildArpBar([59, 55, 57, 59], [0, 3, 7, 10, 14]),
      ...buildArpBar([55, 54, 57, 54], [0, 4, 7, 11]),
      ...buildArpBar([59, 57, 55, 54], [0, 3, 7, 10]),
      ...buildArpBar([55, 57, 59, 59], [0, 4, 7, 11]),
      ...buildArpBar([55, 55, 57, 57], [0, 4, 7, 11]),
      ...buildArpBar([54, 54, 59, 54], [0, 3, 7, 10]),
      ...buildArpBar([59, 55, 57, 59], [0, 3, 7, 10]),
      ...buildArpBar([55, 54, 57, 59], [0, 4, 7, 11]),
    ],
    pad: buildPadSection([
      [59, 62, 66, 69, 73],
      [55, 59, 62, 66],
      [57, 61, 64, 68],
      [54, 58, 61, 64],
      [55, 59, 62, 66],
      [57, 61, 64, 67],
      [59, 62, 66, 69],
      [54, 61, 64, 70],
    ]),
    drums:
      'C.HKS.H.KHHKS.HO' +
      'K.HKS.H.KHHKS.TT' +
      'C.HKS.HOKHHKS.HO' +
      'K.HKS.H.KKHKTTSS',
  },

  // Stage 8: Security Lock Wire — C#m9 High-Speed Funk Fusion (152 BPM)
  8: {
    bpm: 152,
    leadType: 'square',
    harmonyType: 'rhodes',
    bassType: 'triangle',
    lead: [
      73, 76, 80, 0, 78, 76, 75, 73, 71, 73, 76, 0, 80, 0, 76, 0,
      81, 0, 80, 78, 76, 0, 75, 73, 75, 76, 78, 80, 85, 0, 80, 0,
      85, 0, 83, 81, 80, 0, 78, 76, 75, 76, 78, 80, 81, 0, 78, 0,
      76, 75, 73, 71, 73, 75, 76, 78, 80, 0, 78, 0, 75, 0, 73, 0,
      81, 0, 85, 88, 0, 85, 83, 81, 83, 0, 85, 87, 88, 0, 83, 0,
      85, 0, 83, 81, 80, 0, 78, 76, 75, 78, 80, 83, 87, 0, 83, 0,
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
      37, 49, 40, 49, 40, 52, 44, 52, 47, 59, 51, 59, 44, 56, 48, 56,
      45, 57, 49, 57, 40, 52, 44, 52, 44, 56, 48, 56, 37, 44, 49, 37,
      49, 61, 52, 61, 47, 59, 51, 59, 45, 57, 49, 57, 44, 56, 48, 56,
      40, 52, 44, 52, 45, 57, 49, 57, 44, 56, 48, 56, 37, 49, 37, 0,
      45, 57, 49, 57, 45, 57, 49, 57, 47, 59, 51, 59, 47, 59, 51, 59,
      37, 49, 40, 49, 40, 52, 44, 52, 44, 56, 48, 56, 44, 51, 56, 44,
      37, 49, 40, 49, 40, 52, 44, 52, 47, 59, 51, 59, 44, 56, 48, 56,
      45, 57, 40, 52, 44, 56, 48, 56, 37, 44, 49, 37, 49, 0, 37, 0,
    ],
    arp: [
      ...buildArpBar([61, 64, 59, 56], [0, 3, 7, 10, 14]),
      ...buildArpBar([57, 64, 56, 61], [0, 4, 7, 11]),
      ...buildArpBar([61, 59, 57, 56], [0, 3, 7, 10]),
      ...buildArpBar([64, 57, 56, 61], [0, 4, 7, 11]),
      ...buildArpBar([57, 57, 59, 59], [0, 4, 7, 11]),
      ...buildArpBar([61, 64, 56, 56], [0, 3, 7, 10]),
      ...buildArpBar([61, 64, 59, 56], [0, 3, 7, 10]),
      ...buildArpBar([57, 64, 56, 61], [0, 4, 7, 11]),
    ],
    pad: buildPadSection([
      [61, 64, 68, 71, 75],
      [59, 63, 66, 70],
      [57, 61, 64, 68],
      [56, 60, 63, 66],
      [57, 61, 64, 68, 71],
      [59, 63, 66, 70],
      [61, 64, 68, 71],
      [56, 63, 66, 72],
    ]),
    drums:
      'C.H.S.KHK.HKS.HO' +
      'K.H.S.KHK.HKS.TT' +
      'C.H.S.KHK.HKS.HO' +
      'K.H.S.KHKKHKSSHH',
  },

  // Stage 9: Crucible — Heroic D-minor9 Symphonic Synth-Rock Fanfare (158 BPM)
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
      82, 0, 82, 84, 86, 0, 81, 0, 84, 0, 84, 86, 88, 0, 84, 0,
      86, 0, 84, 82, 81, 0, 79, 77, 76, 77, 79, 81, 85, 0, 81, 0,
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
      ...buildArpBar([50, 53, 55, 57], [0, 3, 7, 10, 14]),
      ...buildArpBar([58, 60, 57, 50], [0, 4, 7, 11]),
      ...buildArpBar([58, 57, 55, 53], [0, 3, 7, 10]),
      ...buildArpBar([58, 60, 57, 50], [0, 4, 7, 11]),
      ...buildArpBar([58, 58, 60, 60], [0, 4, 7, 11]),
      ...buildArpBar([62, 58, 57, 57], [0, 3, 7, 10]),
      ...buildArpBar([50, 53, 55, 57], [0, 3, 7, 10]),
      ...buildArpBar([58, 60, 57, 50], [0, 4, 7, 11]),
    ],
    pad: buildPadSection([
      [50, 53, 57, 60, 64],
      [58, 62, 65, 69],
      [55, 58, 62, 65],
      [57, 61, 64, 67],
      [58, 62, 65, 69],
      [60, 64, 67, 70],
      [50, 53, 57, 60],
      [57, 64, 67, 73],
    ]),
    drums:
      'CHK.S.HKKHK.S.HO' +
      'KHK.S.HKKHK.S.TT' +
      'CHK.S.HOKHK.S.HO' +
      'KHK.S.HKKKHKTTSS',
  },

  // Stage 10: Sovereign Apex — 164 BPM Symphonic Synth-Rock Final Boss Opus
  10: {
    bpm: 164,
    leadType: 'square',
    harmonyType: 'sawtooth',
    bassType: 'sawtooth',
    lead: [
      62, 62, 74, 0, 69, 0, 68, 67, 65, 62, 65, 67, 60, 60, 74, 0,
      59, 59, 74, 0, 69, 0, 68, 67, 65, 67, 69, 74, 76, 77, 79, 0,
      81, 0, 79, 77, 76, 74, 73, 74, 76, 0, 79, 77, 76, 74, 72, 0,
      74, 0, 77, 79, 81, 0, 82, 81, 79, 77, 76, 74, 73, 76, 81, 0,
      77, 0, 79, 81, 86, 0, 84, 81, 79, 0, 81, 82, 84, 0, 79, 0,
      77, 0, 79, 81, 84, 0, 82, 81, 79, 77, 76, 74, 76, 0, 81, 0,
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
      ...buildArpBar([62, 62, 60, 60], [0, 3, 7, 10, 14]),
      ...buildArpBar([59, 59, 58, 60], [0, 3, 7, 10]),
      ...buildArpBar([53, 52, 50, 48], [0, 4, 7, 11]),
      ...buildArpBar([58, 55, 57, 57], [0, 3, 7, 10]),
      ...buildArpBar([58, 58, 60, 60], [0, 4, 7, 11]),
      ...buildArpBar([53, 55, 57, 57], [0, 3, 7, 10]),
      ...buildArpBar([62, 62, 60, 60], [0, 3, 7, 10]),
      ...buildArpBar([59, 58, 57, 62], [0, 4, 7, 11]),
    ],
    pad: buildPadSection([
      [50, 53, 57, 60, 64],
      [48, 52, 55, 59],
      [53, 57, 60, 64],
      [45, 49, 52, 55],
      [46, 50, 53, 57, 60],
      [48, 52, 55, 58],
      [50, 53, 57, 60],
      [45, 52, 55, 61],
    ]),
    drums:
      'CHHKSKHHKHHKSKHO' +
      'KHHKSKHHKHHKSKTT' +
      'CHHKSKHHKHHKSKHO' +
      'KHHKSKHHKKHKTTSS',
  },

  // Track 11: Victory Epilogue — Uplifting 112 BPM Acid-Jazz Celebration (Fmaj9 -> G13 -> Em7 -> Am9)
  11: {
    bpm: 112,
    leadType: 'rhodes',
    harmonyType: 'triangle',
    bassType: 'triangle',
    lead: [
      72, 0, 76, 79, 81, 0, 79, 76, 74, 0, 71, 74, 76, 0, 72, 0,
      72, 0, 76, 81, 84, 0, 83, 81, 79, 0, 76, 74, 76, 0, 0, 0,
      77, 0, 81, 84, 83, 0, 79, 76, 74, 0, 76, 79, 81, 0, 76, 0,
      74, 76, 79, 0, 81, 0, 83, 81, 79, 0, 76, 74, 72, 0, 0, 0,
      77, 0, 79, 81, 84, 0, 83, 81, 79, 0, 81, 83, 84, 0, 79, 0,
      76, 0, 79, 83, 84, 0, 81, 79, 76, 0, 74, 76, 79, 0, 74, 0,
      72, 0, 76, 79, 81, 0, 79, 76, 74, 0, 76, 79, 84, 0, 81, 0,
      79, 0, 81, 83, 84, 0, 88, 0, 84, 0, 83, 81, 79, 0, 76, 0,
    ],
    harmony: [
      64, 0, 69, 72, 74, 0, 72, 69, 67, 0, 64, 67, 69, 0, 64, 0,
      64, 0, 69, 74, 76, 0, 74, 72, 71, 0, 69, 67, 69, 0, 0, 0,
      69, 0, 72, 76, 74, 0, 72, 69, 67, 0, 69, 72, 74, 0, 69, 0,
      67, 69, 72, 0, 74, 0, 76, 74, 71, 0, 69, 67, 64, 0, 0, 0,
      69, 0, 72, 74, 76, 0, 74, 72, 71, 0, 72, 74, 76, 0, 71, 0,
      69, 0, 72, 74, 76, 0, 74, 71, 69, 0, 67, 69, 71, 0, 67, 0,
      64, 0, 69, 72, 74, 0, 72, 69, 67, 0, 69, 72, 76, 0, 74, 0,
      71, 0, 72, 74, 76, 0, 81, 0, 76, 0, 74, 72, 71, 0, 69, 0,
    ],
    bass: [
      41, 0, 48, 41, 43, 0, 50, 43, 40, 0, 47, 40, 45, 0, 52, 45,
      41, 0, 48, 41, 43, 0, 50, 43, 48, 0, 55, 48, 48, 0, 43, 47,
      41, 0, 48, 41, 43, 0, 50, 43, 40, 0, 47, 40, 45, 0, 52, 45,
      38, 0, 45, 38, 43, 0, 50, 43, 48, 0, 55, 48, 48, 0, 43, 0,
      41, 0, 48, 41, 43, 0, 50, 43, 40, 0, 47, 40, 45, 0, 52, 45,
      41, 0, 48, 41, 43, 0, 50, 43, 48, 0, 55, 48, 43, 0, 50, 43,
      41, 0, 48, 41, 43, 0, 50, 43, 40, 0, 47, 40, 45, 0, 52, 45,
      38, 0, 45, 38, 43, 0, 50, 43, 48, 0, 55, 48, 48, 0, 0, 0,
    ],
    arp: [
      ...buildArpBar([53, 55, 52, 57], [0, 4, 7, 11]),
      ...buildArpBar([53, 55, 60, 60], [0, 4, 7, 11]),
      ...buildArpBar([53, 55, 52, 57], [0, 4, 7, 11]),
      ...buildArpBar([50, 55, 60, 60], [0, 4, 7, 11]),
      ...buildArpBar([53, 55, 52, 57], [0, 4, 7, 11]),
      ...buildArpBar([53, 55, 60, 55], [0, 4, 7, 11]),
      ...buildArpBar([53, 55, 52, 57], [0, 4, 7, 11]),
      ...buildArpBar([50, 55, 60, 60], [0, 4, 7, 11]),
    ],
    pad: buildPadSection([
      [53, 57, 60, 64, 67],
      [55, 59, 62, 65, 69],
      [52, 55, 59, 62],
      [57, 60, 64, 67, 71],
      [53, 57, 60, 64],
      [55, 59, 62, 67],
      [52, 55, 59, 62],
      [48, 52, 55, 59, 62],
    ]),
    drums:
      'K..HS.H..K.HS.HO' +
      'K..HS.H..KKHS.TT' +
      'K..HS.H..K.HS.HO' +
      'K..HS.HO.K.HSSHH',
  },
};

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

function scheduleRhodesNote(
  ctx: AudioContext,
  freq: number,
  when: number,
  dur: number,
  vol: number,
): void {
  const bus = getMasterBus(ctx);
  const flt = ctx.createBiquadFilter();
  flt.type = 'lowpass';
  flt.frequency.setValueAtTime(1420, when);

  const gain = ctx.createGain();
  gain.gain.setValueAtTime(0.0001, when);
  gain.gain.linearRampToValueAtTime(vol, when + 0.008);
  gain.gain.exponentialRampToValueAtTime(vol * 0.42, when + Math.min(0.12, dur * 0.45));
  gain.gain.exponentialRampToValueAtTime(0.0006, when + dur + 0.06);

  const body = ctx.createOscillator();
  body.type = 'sine';
  body.frequency.setValueAtTime(freq, when);

  const tine = ctx.createOscillator();
  tine.type = 'triangle';
  tine.frequency.setValueAtTime(freq * 2, when);
  const tineGain = ctx.createGain();
  tineGain.gain.setValueAtTime(0.28, when);
  tineGain.gain.exponentialRampToValueAtTime(0.03, when + Math.min(0.09, dur * 0.4));

  body.connect(flt);
  tine.connect(tineGain);
  tineGain.connect(flt);
  flt.connect(gain);
  gain.connect(bus);

  body.start(when);
  tine.start(when);
  body.stop(when + dur + 0.08);
  tine.stop(when + dur + 0.08);
}

function scheduleNote(
  ctx: AudioContext,
  freq: number,
  when: number,
  dur: number,
  type: OscillatorType | 'rhodes',
  vol: number,
  filterFreq?: number,
  detuneCents = 0,
): void {
  if (type === 'rhodes') {
    scheduleRhodesNote(ctx, freq, when, dur, vol);
    return;
  }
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
  flt.frequency.setValueAtTime(1320, when);
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, when);
  g.gain.linearRampToValueAtTime(0.013, when + Math.min(0.14, dur * 0.25));
  g.gain.exponentialRampToValueAtTime(0.0006, when + dur);
  flt.connect(g);
  g.connect(bus);

  for (let i = 0; i < midis.length; i++) {
    const osc = ctx.createOscillator();
    osc.type = i % 2 === 0 ? 'triangle' : 'sawtooth';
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
      kind === 'S' ? 1950 : kind === 'C' ? 4000 : kind === 'O' ? 5200 : 6600,
      when,
    );
    const g = ctx.createGain();
    const dur = kind === 'C' ? 0.34 : kind === 'O' ? 0.16 : kind === 'S' ? 0.085 : 0.032;
    const peak = kind === 'C' ? 0.042 : kind === 'O' ? 0.026 : kind === 'S' ? 0.042 : 0.016;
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
        const leadVol = track.leadType === 'rhodes' ? 0.048 : 0.032;
        scheduleNote(ctx, mtof(leadMidi), nextNoteTime, stepSec * 0.92, track.leadType, leadVol, 2700, 0);
      }

      const harmMidi = track.harmony[i];
      if (harmMidi > 0) {
        const harmVol = track.harmonyType === 'rhodes' ? 0.03 : 0.019;
        scheduleNote(
          ctx,
          mtof(harmMidi),
          nextNoteTime,
          stepSec * 0.88,
          track.harmonyType,
          harmVol,
          2400,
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
          1050,
        );
      }

      const arpMidi = track.arp[i];
      if (arpMidi > 0) {
        scheduleNote(ctx, mtof(arpMidi), nextNoteTime, stepSec * 0.66, 'triangle', 0.015, 2800);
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
