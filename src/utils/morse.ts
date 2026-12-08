export const MORSE_MAP: Record<string, string> = {
  A: '.-',
  B: '-...',
  C: '-.-.',
  D: '-..',
  E: '.',
  F: '..-.',
  G: '--.',
  H: '....',
  I: '..',
  J: '.---',
  K: '-.-',
  L: '.-..',
  M: '--',
  N: '-.',
  O: '---',
  P: '.--.',
  Q: '--.-',
  R: '.-.',
  S: '...',
  T: '-',
  U: '..-',
  V: '...-',
  W: '.--',
  X: '-..-',
  Y: '-.--',
  Z: '--..',
  '0': '-----',
  '1': '.----',
  '2': '..---',
  '3': '...--',
  '4': '....-',
  '5': '.....',
  '6': '-....',
  '7': '--...',
  '8': '---..',
  '9': '----.',
};

export function validateMorseText(text: string): {
  valid: boolean;
  invalidChars: string[];
} {
  const clean = text.trim().toUpperCase();
  if (!clean) return { valid: false, invalidChars: [] };
  const invalidChars: string[] = [];
  for (const ch of clean) {
    if (ch !== ' ' && !MORSE_MAP[ch]) {
      if (!invalidChars.includes(ch)) invalidChars.push(ch);
    }
  }
  return { valid: invalidChars.length === 0, invalidChars };
}

/**
 * Converts text to integer timing units:
 * +1 = dot, +3 = dash, -1 = intra-char gap, -3 = inter-char gap, -7 = word gap
 */
export function encodeToMorseUnits(text: string): number[] {
  const units: number[] = [];
  const words = text.trim().toUpperCase().split(/\s+/).filter(Boolean);
  words.forEach((word, wi) => {
    for (let li = 0; li < word.length; li++) {
      const code = MORSE_MAP[word[li]];
      if (!code) continue;
      for (let si = 0; si < code.length; si++) {
        units.push(code[si] === '.' ? 1 : 3);
        if (si < code.length - 1) units.push(-1);
      }
      if (li < word.length - 1) units.push(-3);
    }
    if (wi < words.length - 1) units.push(-7);
  });
  return units;
}

/**
 * Decodes Morse timing units into visual dot/dash character groups for Hint 3
 * without ever storing the plaintext word in code.
 */
export function decodeUnitsToVisualGroups(units: number[]): string[] {
  const groups: string[] = [];
  let current = '';
  for (const u of units) {
    if (u > 0) {
      current += u === 1 ? '·' : '—';
    } else if (u <= -3) {
      if (current) {
        groups.push(current);
        current = '';
      }
      if (u === -7) {
        groups.push('/');
      }
    }
  }
  if (current) groups.push(current);
  return groups;
}

export class MorseAudioPlayer {
  private ctx: AudioContext | null = null;
  private timeouts: number[] = [];
  private osc: OscillatorNode | null = null;
  private gain: GainNode | null = null;
  private isPlaying = false;

  public play(
    units: number[],
    speedMultiplier: number,
    onProgress: (active: boolean, index: number, total: number) => void,
    onComplete: () => void,
  ): void {
    this.stop();
    if (!units.length) {
      onComplete();
      return;
    }

    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext })
        .webkitAudioContext;
    if (!AudioCtx) {
      onComplete();
      return;
    }

    const ctx = new AudioCtx();
    this.ctx = ctx;
    this.isPlaying = true;

    const unitSec = 0.095 / speedMultiplier; // ~12-13 WPM at 1.0x
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.value = 660;
    gain.gain.setValueAtTime(0, ctx.currentTime);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();

    this.osc = osc;
    this.gain = gain;

    let cursor = ctx.currentTime + 0.06;
    const ramp = 0.006;

    units.forEach((unit, idx) => {
      const duration = Math.abs(unit) * unitSec;
      const startMs = Math.max(0, (cursor - ctx.currentTime) * 1000);
      const isTone = unit > 0;

      if (isTone) {
        gain.gain.setValueAtTime(0.0001, cursor);
        gain.gain.linearRampToValueAtTime(0.26, cursor + ramp);
        gain.gain.setValueAtTime(0.26, Math.max(cursor + ramp, cursor + duration - ramp));
        gain.gain.linearRampToValueAtTime(0.0001, cursor + duration);
      }

      const tId = window.setTimeout(() => {
        if (this.isPlaying) {
          onProgress(isTone, idx + 1, units.length);
        }
      }, startMs);
      this.timeouts.push(tId);

      cursor += duration;
    });

    const endMs = Math.max(0, (cursor - ctx.currentTime) * 1000 + 80);
    const endTimeout = window.setTimeout(() => {
      this.stop();
      onProgress(false, 0, units.length);
      onComplete();
    }, endMs);
    this.timeouts.push(endTimeout);
  }

  public stop(): void {
    this.isPlaying = false;
    this.timeouts.forEach((id) => window.clearTimeout(id));
    this.timeouts = [];

    if (this.gain && this.ctx) {
      try {
        this.gain.gain.cancelScheduledValues(this.ctx.currentTime);
        this.gain.gain.setValueAtTime(0, this.ctx.currentTime);
      } catch {
        // Ignore cleanup errors
      }
    }
    if (this.osc) {
      try {
        this.osc.stop();
        this.osc.disconnect();
      } catch {
        // Ignore cleanup errors
      }
      this.osc = null;
    }
    if (this.ctx) {
      try {
        void this.ctx.close();
      } catch {
        // Ignore cleanup errors
      }
      this.ctx = null;
    }
  }
}
