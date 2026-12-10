let sharedAudioCtx: AudioContext | null = null;
let sharedNoiseBuf: AudioBuffer | null = null;
let mobileUnlockInstalled = false;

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

export function enableMobileAudioUnlock(): void {
  if (typeof window === 'undefined' || mobileUnlockInstalled) return;
  mobileUnlockInstalled = true;
  const unlock = () => {
    try {
      const ctx = getAudioContext();
      if (!ctx) return;
      if (ctx.state === 'suspended') {
        void ctx.resume();
      }
      const buf = ctx.createBuffer(1, 1, ctx.sampleRate);
      const src = ctx.createBufferSource();
      src.buffer = buf;
      src.connect(ctx.destination);
      src.start(0);
    } catch {
      // Ignore audio context restrictions
    }
  };
  window.addEventListener('pointerdown', unlock, { passive: true, once: true });
  window.addEventListener('touchstart', unlock, { passive: true, once: true });
}

if (typeof window !== 'undefined') {
  enableMobileAudioUnlock();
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
  switchFreq: () => {
    playTone(520, 0.06, 'triangle', 0.07, 780, 0);
    playTone(880, 0.07, 'sine', 0.05, 1046, 0.04);
  },
  overdrive: () => {
    playTone(587, 0.09, 'triangle', 0.09, 880, 0);
    playTone(880, 0.11, 'triangle', 0.09, 1175, 0.06);
    playTone(1175, 0.15, 'sine', 0.08, 1568, 0.12);
  },
  technical: () => {
    playTone(440, 0.08, 'sawtooth', 0.09, 880, 0);
    playTone(988, 0.14, 'triangle', 0.1, 1480, 0.05);
    playTone(220, 0.2, 'square', 0.07, 110, 0.08);
  },
  ambush: () => {
    playTone(190, 0.1, 'sawtooth', 0.09, 95, 0);
    playTone(760, 0.14, 'triangle', 0.1, 1320, 0.04);
  },
  allOut: () => {
    playTone(523, 0.09, 'triangle', 0.1, 784, 0);
    playTone(659, 0.09, 'triangle', 0.1, 1046, 0.07);
    playTone(784, 0.12, 'sawtooth', 0.09, 1318, 0.14);
    playTone(1046, 0.24, 'triangle', 0.11, 1568, 0.21);
  },
  negGood: () => {
    playTone(587, 0.08, 'sine', 0.08, undefined, 0);
    playTone(784, 0.12, 'triangle', 0.08, undefined, 0.06);
  },
  negBad: () => {
    playTone(300, 0.12, 'sawtooth', 0.08, 180, 0);
    playTone(210, 0.16, 'sawtooth', 0.08, 130, 0.07);
  },
  alertWarn: () => {
    playTone(820, 0.08, 'square', 0.07, 620, 0);
    playTone(620, 0.09, 'square', 0.07, 460, 0.08);
  },
  finalShot: () => {
    playTone(150, 0.16, 'sawtooth', 0.11, 55, 0);
    playTone(880, 0.18, 'triangle', 0.11, 1760, 0.03);
    playTone(1318, 0.28, 'sine', 0.09, 2093, 0.11);
  },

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
