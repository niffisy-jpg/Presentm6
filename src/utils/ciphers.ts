export const DTMF_FREQS: Record<string, [number, number]> = {
  '1': [697, 1209],
  '2': [697, 1336],
  '3': [697, 1477],
  '4': [770, 1209],
  '5': [770, 1336],
  '6': [770, 1477],
  '7': [852, 1209],
  '8': [852, 1336],
  '9': [852, 1477],
  '0': [941, 1336],
};

export function validateDigitsOnly(text: string): boolean {
  return /^[0-9]+$/.test(text.trim());
}

export function validateAlphaOnly(text: string): boolean {
  return /^[A-Z]+$/.test(text.trim().toUpperCase());
}

export function validateAsciiCode(text: string): boolean {
  return /^[A-Z0-9-]+$/.test(text.trim().toUpperCase());
}

export function encodeDtmfTones(digits: string): Array<[number, number]> {
  return Array.from(digits.trim())
    .map((d) => DTMF_FREQS[d])
    .filter(Boolean);
}

export function encodeBinaryRows(plain: string): string[] {
  return Array.from(plain.trim().toUpperCase()).map((ch) =>
    ch.charCodeAt(0).toString(2).padStart(8, '0'),
  );
}

export function rot13Encrypt(plain: string): string {
  return plain
    .trim()
    .toUpperCase()
    .replace(/[A-Z]/g, (c) =>
      String.fromCharCode(((c.charCodeAt(0) - 65 + 13) % 26) + 65),
    );
}

export class DtmfAudioPlayer {
  private ctx: AudioContext | null = null;
  private timeouts: number[] = [];
  private isPlaying = false;

  public play(
    tones: Array<[number, number]>,
    speedMultiplier: number,
    onStep: (activeIndex: number) => void,
    onComplete: () => void,
  ): void {
    this.stop();
    if (!tones.length) {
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

    const toneDur = 0.28 / speedMultiplier;
    const gapDur = 0.14 / speedMultiplier;
    let cursor = ctx.currentTime + 0.05;

    tones.forEach(([lowFreq, highFreq], idx) => {
      const osc1 = ctx.createOscillator();
      const osc2 = ctx.createOscillator();
      const gain = ctx.createGain();
      osc1.type = 'sine';
      osc2.type = 'sine';
      osc1.frequency.value = lowFreq;
      osc2.frequency.value = highFreq;

      gain.gain.setValueAtTime(0.0001, cursor);
      gain.gain.linearRampToValueAtTime(0.18, cursor + 0.01);
      gain.gain.setValueAtTime(0.18, cursor + toneDur - 0.01);
      gain.gain.linearRampToValueAtTime(0.0001, cursor + toneDur);

      osc1.connect(gain);
      osc2.connect(gain);
      gain.connect(ctx.destination);
      osc1.start(cursor);
      osc2.start(cursor);
      osc1.stop(cursor + toneDur + 0.01);
      osc2.stop(cursor + toneDur + 0.01);

      const startMs = Math.max(0, (cursor - ctx.currentTime) * 1000);
      this.timeouts.push(
        window.setTimeout(() => {
          if (this.isPlaying) onStep(idx);
        }, startMs),
      );
      cursor += toneDur + gapDur;
    });

    const endMs = Math.max(0, (cursor - ctx.currentTime) * 1000 + 60);
    this.timeouts.push(
      window.setTimeout(() => {
        this.stop();
        onStep(-1);
        onComplete();
      }, endMs),
    );
  }

  public stop(): void {
    this.isPlaying = false;
    this.timeouts.forEach((id) => window.clearTimeout(id));
    this.timeouts = [];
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
