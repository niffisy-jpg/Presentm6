let sharedAudioCtx: AudioContext | null = null;
let sharedNoiseBuf: AudioBuffer | null = null;

export function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const Ctor =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctor) return null;
  if (!sharedAudioCtx) {
    sharedAudioCtx = new Ctor();
  }
  if (sharedAudioCtx.state === 'suspended') {
    void sharedAudioCtx.resume();
  }
  return sharedAudioCtx;
}

export function getNoiseBuffer(ctx: AudioContext): AudioBuffer {
  if (sharedNoiseBuf && sharedNoiseBuf.sampleRate === ctx.sampleRate) {
    return sharedNoiseBuf;
  }
  const len = Math.floor(ctx.sampleRate * 0.25);
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < len; i++) {
    data[i] = Math.random() * 2 - 1;
  }
  sharedNoiseBuf = buf;
  return buf;
}

export function playTone(
  freq: number,
  duration = 0.08,
  type: OscillatorType = 'triangle',
  volume = 0.08,
  endFreq?: number,
  delaySec = 0,
): void {
  try {
    const ctx = getAudioContext();
    if (!ctx) return;
    const now = ctx.currentTime + delaySec;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (endFreq !== undefined) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), now + duration);
    }
    gain.gain.setValueAtTime(volume, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.015);
  } catch {
    // Ignore audio context restrictions
  }
}

export const sfx = {
  slash: () => playTone(260, 0.07, 'sawtooth', 0.06, 110),
  hit: () => playTone(165, 0.09, 'square', 0.08, 70),
  parry: () => {
    playTone(920, 0.09, 'triangle', 0.1, 1380);
    playTone(620, 0.14, 'sine', 0.07, 880);
  },
  dash: () => playTone(380, 0.09, 'sine', 0.05, 170),
  hurt: () => playTone(120, 0.18, 'sawtooth', 0.09, 55),
  breakStun: () => {
    playTone(540, 0.14, 'triangle', 0.1, 1080);
    playTone(220, 0.22, 'sawtooth', 0.08, 95);
  },
  shoot: () => playTone(640, 0.06, 'square', 0.04, 240),
  pickup: () => playTone(680, 0.09, 'sine', 0.07, 1020),

  // Distinct Enemy Attack Telegraph Warning Chimes
  warnAmber: () => {
    playTone(660, 0.08, 'triangle', 0.08, 880, 0);
    playTone(880, 0.1, 'triangle', 0.07, 1046, 0.06);
  },
  warnRed: () => {
    playTone(540, 0.11, 'sawtooth', 0.09, 220, 0);
    playTone(760, 0.12, 'square', 0.06, 300, 0.05);
  },
  warnShot: () => {
    playTone(740, 0.07, 'sine', 0.06, 1180, 0);
  },

  win: () => {
    playTone(523, 0.12, 'triangle', 0.08, undefined, 0);
    playTone(659, 0.12, 'triangle', 0.08, undefined, 0.09);
    playTone(784, 0.22, 'triangle', 0.09, undefined, 0.18);
  },
};
