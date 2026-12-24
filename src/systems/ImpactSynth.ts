import type { BlastSize } from '../fx/Blasts';
import type { BlastTone } from '../fx/fireball';
import type { Material } from '../world/breakables';
import type { Placement } from './soundField';

interface BlastVoice {
  level: number;
  from: number;
  to: number;
  sub: number;
  body: number;
  bright: number;
  grains: number;
}

const BLASTS: Record<BlastSize, BlastVoice> = {
  s: { level: 0.3, from: 170, to: 58, sub: 0.2, body: 0.28, bright: 2600, grains: 3 },
  m: { level: 0.46, from: 138, to: 40, sub: 0.42, body: 0.6, bright: 2100, grains: 7 },
  l: { level: 0.66, from: 112, to: 31, sub: 0.75, body: 1.05, bright: 1750, grains: 13 },
  xl: { level: 0.8, from: 96, to: 26, sub: 1.15, body: 1.6, bright: 1500, grains: 20 },
};

export type BossVoice = 'rail' | 'vortex' | 'eruption' | 'slam';
export type FoeVoice =
  'wasp' | 'hornet' | 'sniper' | 'prowler' | 'stilt' | 'mortar' | 'coil' | 'nexus' | 'sentry' | 'tide';

interface ShotVoice {
  wave: OscillatorType;
  from: number;
  to: number;
  level: number;
  seconds: number;
  hiss: number;
  thump?: number;
  double?: number;
}

const FOE_SHOTS: Record<FoeVoice, ShotVoice> = {
  wasp: { wave: 'sawtooth', from: 2300, to: 780, level: 0.13, seconds: 0.09, hiss: 5200, double: 1.51 },
  hornet: { wave: 'square', from: 1250, to: 420, level: 0.1, seconds: 0.055, hiss: 3600 },
  sniper: { wave: 'sawtooth', from: 3400, to: 160, level: 0.24, seconds: 0.3, hiss: 6400, thump: 150 },
  prowler: { wave: 'square', from: 760, to: 210, level: 0.16, seconds: 0.085, hiss: 2300, thump: 190 },
  stilt: { wave: 'triangle', from: 980, to: 130, level: 0.24, seconds: 0.13, hiss: 1700, thump: 130 },
  mortar: { wave: 'sine', from: 240, to: 62, level: 0.5, seconds: 0.24, hiss: 700, thump: 95 },
  coil: { wave: 'sawtooth', from: 180, to: 1900, level: 0.2, seconds: 0.42, hiss: 4200, thump: 70, double: 1.007 },
  nexus: { wave: 'sawtooth', from: 640, to: 74, level: 0.3, seconds: 0.36, hiss: 1300, thump: 82, double: 0.502 },
  sentry: { wave: 'square', from: 1500, to: 620, level: 0.12, seconds: 0.1, hiss: 2900, double: 0.75 },
  tide: { wave: 'sine', from: 320, to: 1150, level: 0.32, seconds: 0.2, hiss: 900, double: 1.34 },
};

const PARTIALS: Record<Material, readonly number[]> = {
  metal: [410, 987, 1630, 2540],
  rock: [128, 214],
  ice: [2093, 3170, 4410, 6020],
};

export class ImpactSynth {
  private readonly noise: AudioBuffer;
  private readonly drive: WaveShaperNode;

  constructor(
    private readonly context: BaseAudioContext,
    private readonly output: AudioNode,
    private readonly room?: AudioNode,
  ) {
    const c = context;
    this.noise = c.createBuffer(1, c.sampleRate * 2, c.sampleRate);
    const data = this.noise.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    this.drive = c.createWaveShaper();
    const curve = new Float32Array(257);
    for (let i = 0; i < 257; i++) curve[i] = Math.tanh((i / 128 - 1) * 2.4) / Math.tanh(2.4);
    this.drive.curve = curve;
  }

  blast(size: BlastSize, tone: BlastTone, at: Placement): void {
    const v = BLASTS[size],
      now = this.context.currentTime;
    const out = this.voice(at, v.body + 0.9);
    this.tone(out, 'sine', v.from, v.to, v.level, v.sub, now, 0.004);
    this.tone(out, 'triangle', v.from * 2.1, v.to * 1.7, v.level * 0.35, v.sub * 0.4, now, 0.002);
    this.hiss(out, 'lowpass', v.bright, 90, v.level * 0.85, v.body, now);
    this.hiss(out, 'highpass', 3200, 5200, v.level * 0.5, 0.035, now);
    for (let i = 0; i < v.grains; i++) {
      const when = now + 0.09 + (i / v.grains) ** 1.3 * v.body + Math.random() * 0.05;
      const pitch = 700 + Math.random() * 3300;
      this.hiss(
        out,
        'bandpass',
        pitch,
        pitch * 0.7,
        v.level * 0.17 * Math.random(),
        0.035 + Math.random() * 0.05,
        when,
      );
    }
    if (tone !== 'ion') return;
    this.tone(out, 'sawtooth', 1500, 90, v.level * 0.16, v.body * 0.7, now, 0.004);
    this.tone(out, 'square', 2900, 420, v.level * 0.06, v.body * 0.35, now + 0.02, 0.002);
  }

  cannon(at: Placement): void {
    const now = this.context.currentTime,
      out = this.voice(at, 0.7);
    this.tone(out, 'sine', 185, 44, 0.42, 0.26, now, 0.002);
    this.hiss(out, 'lowpass', 3800, 260, 0.3, 0.17, now);
    this.hiss(out, 'highpass', 4200, 6000, 0.2, 0.02, now);
    this.tone(out, 'triangle', 512, 470, 0.07, 0.13, now + 0.09, 0.002);
    this.tone(out, 'triangle', 1190, 1120, 0.045, 0.1, now + 0.092, 0.002);
  }

  crack(material: Material, amount: number, at: Placement): void {
    const now = this.context.currentTime,
      out = this.voice(at, 0.8);
    const detune = 0.86 + Math.random() * 0.3;
    PARTIALS[material].forEach((f, i) => {
      const when = now + (material === 'ice' ? Math.random() * 0.09 * amount : i * 0.004);
      const long = material === 'metal' ? 0.24 : material === 'ice' ? 0.17 : 0.13;
      this.tone(
        out,
        material === 'metal' ? 'triangle' : 'sine',
        f * detune,
        f * detune * (material === 'rock' ? 0.5 : 0.97),
        ((material === 'rock' ? 0.3 : 0.1) * amount) / (1 + i * 0.4),
        long,
        when,
        0.002,
      );
    });
    const grains = Math.round(2 + amount * 6);
    const [lo, span] = { metal: [1300, 2600], rock: [260, 800], ice: [3600, 4200] }[material];
    for (let i = 0; i < grains; i++) {
      const pitch = lo + Math.random() * span;
      this.hiss(out, 'bandpass', pitch, pitch * 0.8, 0.22 * amount * (1 - i / grains), 0.06, now + i * 0.028);
    }
  }

  foe(id: FoeVoice, at: Placement): void {
    const v = FOE_SHOTS[id],
      now = this.context.currentTime,
      out = this.voice(at, v.seconds + 0.2);
    const bend = 0.94 + Math.random() * 0.12;
    this.tone(out, v.wave, v.from * bend, v.to * bend, v.level, v.seconds, now, 0.002);
    if (v.double)
      this.tone(
        out,
        v.wave,
        v.from * bend * v.double,
        v.to * bend * v.double,
        v.level * 0.6,
        v.seconds,
        now,
        0.004,
      );
    this.hiss(out, 'bandpass', v.hiss, v.hiss * 0.45, v.level * 0.9, v.seconds * 0.6, now);
    if (v.thump) this.tone(out, 'sine', v.thump * 1.7, v.thump * 0.6, v.level * 1.1, v.seconds + 0.06, now, 0.003);
  }

  boss(id: BossVoice, at: Placement): void {
    const now = this.context.currentTime;
    if (id === 'rail') {
      const out = this.voice(at, 1.3);
      this.tone(out, 'sawtooth', 3200, 58, 0.34, 0.7, now, 0.002);
      this.tone(out, 'square', 96, 41, 0.3, 0.8, now, 0.004);
      this.hiss(out, 'highpass', 5200, 1300, 0.4, 0.5, now);
      this.tone(out, 'sine', 120, 28, 0.6, 0.9, now, 0.004);
    } else if (id === 'vortex') {
      const out = this.voice(at, 3.7);
      this.tone(out, 'sawtooth', 42, 230, 0.2, 3.3, now, 0.6);
      this.tone(out, 'sawtooth', 42.7, 236, 0.2, 3.3, now, 0.6);
      this.tone(out, 'sine', 84, 690, 0.14, 3.3, now, 1.2);
      this.hiss(out, 'bandpass', 240, 2600, 0.24, 1.6, now + 0.2);
      this.hiss(out, 'bandpass', 900, 3900, 0.26, 1.6, now + 1.8);
    } else if (id === 'eruption') {
      const out = this.voice(at, 1.2);
      this.hiss(out, 'lowpass', 380, 2100, 0.55, 0.55, now);
      this.tone(out, 'sine', 74, 34, 0.6, 0.7, now, 0.01);
      for (let i = 0; i < 6; i++)
        this.hiss(out, 'bandpass', 900 + Math.random() * 1500, 500, 0.16, 0.06, now + 0.1 + i * 0.07);
    } else {
      const out = this.voice(at, 1.2);
      this.tone(out, 'sine', 130, 30, 0.6, 0.6, now, 0.003);
      this.hiss(out, 'lowpass', 1500, 140, 0.4, 0.35, now);
      this.crack('ice', 1, at);
    }
  }

  falling(at: Placement): void {
    const now = this.context.currentTime,
      out = this.voice(at, 1.6);
    this.tone(out, 'sawtooth', 760, 140, 0.05, 1.25, now, 0.05);
    this.tone(out, 'triangle', 1140, 190, 0.05, 1.25, now, 0.05);
    this.hiss(out, 'bandpass', 1500, 380, 0.09, 1.2, now);
  }

  confirm(kill: boolean): void {
    const now = this.context.currentTime,
      out = this.voice({ pan: 0, gain: 1 }, 0.4);
    if (!kill) {
      this.tone(out, 'triangle', 1850, 1500, 0.09, 0.035, now, 0.001);
      return;
    }
    this.tone(out, 'triangle', 620, 590, 0.09, 0.08, now, 0.002);
    this.tone(out, 'triangle', 1240, 1190, 0.08, 0.13, now + 0.055, 0.002);
  }

  private voice(at: Placement, seconds: number): AudioNode {
    const c = this.context;
    const gain = c.createGain();
    gain.gain.value = at.gain;
    const pan = c.createStereoPanner();
    pan.pan.value = at.pan;
    const shaper = c.createWaveShaper();
    shaper.curve = this.drive.curve;
    shaper.connect(gain).connect(pan);
    pan.connect(this.output);
    if (this.room) pan.connect(this.room);
    const end = c.createConstantSource();
    end.offset.value = 0;
    end.connect(gain);
    end.onended = () => pan.disconnect();
    end.start();
    end.stop(c.currentTime + seconds + 0.5);
    return shaper;
  }

  private envelope(level: number, start: number, attack: number, seconds: number): GainNode {
    const g = this.context.createGain();
    const peak = Math.max(0.0002, level);
    g.gain.setValueAtTime(0.0001, start);
    g.gain.exponentialRampToValueAtTime(peak, start + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, start + attack + seconds);
    return g;
  }

  private tone(
    out: AudioNode,
    type: OscillatorType,
    from: number,
    to: number,
    level: number,
    seconds: number,
    start: number,
    attack: number,
  ): void {
    const osc = this.context.createOscillator();
    osc.type = type;
    osc.frequency.setValueAtTime(from, start);
    osc.frequency.exponentialRampToValueAtTime(to, start + seconds * 0.8);
    osc.connect(this.envelope(level, start, attack, seconds)).connect(out);
    osc.start(start);
    osc.stop(start + attack + seconds + 0.02);
  }

  private hiss(
    out: AudioNode,
    type: BiquadFilterType,
    from: number,
    to: number,
    level: number,
    seconds: number,
    start: number,
  ): void {
    const src = this.context.createBufferSource();
    src.buffer = this.noise;
    const filter = this.context.createBiquadFilter();
    filter.type = type;
    filter.Q.value = type === 'bandpass' ? 1.6 : 0.6;
    filter.frequency.setValueAtTime(from, start);
    filter.frequency.exponentialRampToValueAtTime(to, start + seconds);
    src
      .connect(filter)
      .connect(this.envelope(level, start, 0.002, seconds))
      .connect(out);
    src.start(start, Math.random() * 0.3, seconds + 0.05);
  }
}
