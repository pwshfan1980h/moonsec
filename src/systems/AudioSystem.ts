import { MechanismAudio } from './MechanismAudio';
import { ImpactSynth, type BossVoice, type FoeVoice } from './ImpactSynth';
import { createRoom, setStage, toVoiceBus } from './SoundStage';
import { placeSound } from './soundField';
import type { BlastSize } from '../fx/Blasts';
import type { BlastTone } from '../fx/fireball';
import type { Material } from '../world/breakables';
import type Phaser from 'phaser';
import { AMBIENCE, SFX_TAKES, sfxKey, type LoopId, type SfxId } from './audioAssets';
import type { MusicTheme } from '../data/levelConfigs';

export type SoundId = SfxId;
export type { LoopId };

const VOLUMES: Record<SoundId, number> = {
  rapid: 0.3,
  turret: 0.6,
  'missile-launch': 0.5,
  'missile-impact': 0.75,
  'missile-ready': 0.35,
  'dry-fire': 0.4,
  hit: 0.35,
  eject: 0.2,
  explosion: 0.6,
  hurt: 0.65,
  emp: 0.75,
  death: 0.85,
  footstep: 0.45,
  servo: 0.22,
  jump: 0.5,
  surge: 0.55,
  'landing-soft': 0.4,
  'landing-heavy': 0.6,
  'landing-slam': 0.85,
  'mech-boot': 0.55,
  'nanite-heal': 0.5,
  'nanite-tick': 0.25,
  'drone-shoot': 0.3,
  'enemy-charge': 0.55,
  'warden-charge': 0.6,
  'warden-shield': 0.5,
  pickup: 0.45,
  'relay-online': 0.6,
  'ui-nav': 0.3,
  'ui-confirm': 0.45,
  'wave-alert': 0.45,
  'boss-alarm': 0.55,
  streak: 0.4,
  'radio-on': 0.35,
  'radio-off': 0.3,
};

const LOOP_VOLUMES: Record<LoopId, number> = {
  jetpack: 0.4,
  missile: 0.25,
  'missile-reload': 0.22,
  uplink: 0.3,
  'radio-static': 0.06,
};

const JITTER: Partial<Record<SoundId, number>> = {
  rapid: 60,
  hit: 120,
  eject: 150,
  explosion: 90,
  footstep: 70,
  servo: 120,
  'drone-shoot': 80,
  'nanite-tick': 100,
  pickup: 40,
};

const AMBIENCE_VOLUME = 0.32;
const MAX_BLASTS = 4;
const RADIO_IDS = new Set<string>(['radio-on', 'radio-off', 'radio-static']);

export class AudioSystem {
  private readonly sound: Phaser.Sound.BaseSoundManager;
  private lastPlay: Partial<Record<SoundId, number>> = {};
  private readonly minInterval: Partial<Record<SoundId, number>> = {
    rapid: 55,
    'nanite-tick': 550,
    eject: 80,
    hit: 70,
    servo: 180,
    explosion: 90,
    'drone-shoot': 45,
  };
  private lastTake: Partial<Record<SoundId, number>> = {};
  private loops = new Map<LoopId, Phaser.Sound.BaseSound>();
  private ambience?: Phaser.Sound.BaseSound;
  private stepSide = 0;
  readonly mechanism?: MechanismAudio;
  private readonly impacts?: ImpactSynth;
  private readonly room?: GainNode;
  private recentBlasts: number[] = [];
  private lastCrack = 0;
  private readonly lastFoeShot: Partial<Record<FoeVoice, number>> = {};
  private readonly silence = () => {
    this.mechanism?.spin(0);
  };

  constructor(
    private readonly scene: Phaser.Scene,
    theme: MusicTheme,
  ) {
    this.sound = scene.sound;
    const manager = scene.sound as Phaser.Sound.WebAudioSoundManager;
    if (manager?.context && manager.destination) {
      setStage(manager);
      this.mechanism = new MechanismAudio(manager);
      this.room = createRoom(manager.context, manager.destination, theme);
      this.impacts = new ImpactSynth(manager.context, manager.destination, this.room);
      scene.events.on('pause', this.silence);
      scene.game.events.on('pause', this.silence);
    }
  }

  destroy(): void {
    if (this.mechanism) {
      this.scene.events.off('pause', this.silence);
      this.scene.game.events.off('pause', this.silence);
      this.mechanism.destroy();
      this.room?.disconnect();
    }
    for (const s of this.loops.values()) {
      this.scene.tweens?.killTweensOf(s);
      s.destroy();
    }
    this.loops.clear();
    if (this.ambience) {
      this.scene.tweens?.killTweensOf(this.ambience);
      this.ambience.destroy();
      this.ambience = undefined;
    }
  }

  play(id: SoundId): void {
    const now = performance.now();
    const min = this.minInterval[id] ?? 0;
    if (min > 0 && this.lastPlay[id] !== undefined && now - this.lastPlay[id]! < min) return;
    this.lastPlay[id] = now;
    this.playAt(id, {});
  }

  playAt(id: SoundId, opts: { rate?: number; detune?: number; volume?: number }): void {
    const jitter = JITTER[id] ?? 0;
    try {
      const sound = this.sound.add(this.pickTake(id));
      sound.once('complete', () => sound.destroy());
      if (RADIO_IDS.has(id)) toVoiceBus(sound);
      sound.play({
        volume: opts.volume ?? VOLUMES[id],
        rate: opts.rate ?? 1,
        detune: (opts.detune ?? 0) + (Math.random() * 2 - 1) * jitter,
      });
    } catch {}
  }

  playFrom(
    id: SoundId,
    x: number,
    y: number,
    opts: { rate?: number; detune?: number; volume?: number } = {},
  ): void {
    const { pan, gain } = this.locate(x, y);
    if (gain < 0.05) return;
    const now = performance.now();
    const min = this.minInterval[id] ?? 0;
    if (now - (this.lastPlay[id] ?? -Infinity) < min) return;
    this.lastPlay[id] = now;
    const jitter = JITTER[id] ?? 0;
    try {
      const sound = this.sound.add(this.pickTake(id)) as Phaser.Sound.WebAudioSound;
      sound.once('complete', () => sound.destroy());
      if (this.room) sound.pannerNode?.connect(this.room);
      sound.play({
        volume: (opts.volume ?? VOLUMES[id]) * gain,
        rate: opts.rate ?? 1,
        detune: (opts.detune ?? 0) + (Math.random() * 2 - 1) * jitter,
        pan,
      });
    } catch {}
  }

  private locate(x: number, y: number) {
    return placeSound(this.scene.cameras.main.worldView, x, y);
  }

  blast(x: number, y: number, size: BlastSize, tone: BlastTone): void {
    const now = performance.now();
    this.recentBlasts = this.recentBlasts.filter((t) => now - t < 160);
    if (this.recentBlasts.length >= MAX_BLASTS && size !== 'xl') return;
    this.recentBlasts.push(now);
    const crowd = 1 / Math.sqrt(this.recentBlasts.length);
    const at = this.locate(x, y);
    this.impacts?.blast(size, tone, { pan: at.pan, gain: at.gain * crowd });
    this.lastPlay.explosion = -Infinity;
    const [rate, volume] = { s: [1.45, 0.24], m: [1.08, 0.42], l: [0.84, 0.58], xl: [0.62, 0.72] }[size];
    this.playFrom('explosion', x, y, { rate, volume: volume * crowd, detune: tone === 'ion' ? 260 : 0 });
  }

  cannon(): void {
    this.play('turret');
    this.impacts?.cannon({ pan: 0, gain: 0.85 });
  }

  crack(x: number, y: number, material: Material, amount: number): void {
    const now = performance.now();
    if (now - this.lastCrack < 35) return;
    this.lastCrack = now;
    this.impacts?.crack(material, amount, this.locate(x, y));
  }

  bossVoice(id: BossVoice, x?: number, y?: number): void {
    const at = x === undefined || y === undefined ? { pan: 0, gain: 1 } : this.locate(x, y);
    this.impacts?.boss(id, at);
  }

  foeShot(id: FoeVoice, x: number, y: number): void {
    const now = performance.now();
    if (now - (this.lastFoeShot[id] ?? -Infinity) < 55) return;
    this.lastFoeShot[id] = now;
    const at = this.locate(x, y);
    if (at.gain <= 0.05) return;
    this.impacts?.foe(id, at);
    if (id !== 'tide') this.playFrom('drone-shoot', x, y, { volume: 0.1 });
  }

  falling(x: number, y: number): void {
    this.impacts?.falling(this.locate(x, y));
  }

  confirm(kill: boolean): void {
    this.impacts?.confirm(kill);
  }

  private pickTake(id: SoundId): string {
    const takes = SFX_TAKES[id];
    if (takes === 1) return sfxKey(id);
    let n = 1 + Math.floor(Math.random() * takes);
    if (n === this.lastTake[id]) n = (n % takes) + 1;
    this.lastTake[id] = n;
    return sfxKey(id, n);
  }

  startLoop(id: LoopId): void {
    if (this.loops.has(id)) return;
    try {
      const s = this.sound.add(sfxKey(id), { loop: true, volume: 0 });
      if (RADIO_IDS.has(id)) toVoiceBus(s);
      s.play();
      this.loops.set(id, s);
      this.scene.tweens.add({ targets: s, volume: LOOP_VOLUMES[id], duration: 60 });
    } catch {}
  }

  stopLoop(id: LoopId): void {
    const s = this.loops.get(id);
    if (!s) return;
    this.loops.delete(id);
    this.scene.tweens.killTweensOf(s);
    this.scene.tweens.add({ targets: s, volume: 0, duration: 90, onComplete: () => s.destroy() });
  }

  startAmbience(theme: MusicTheme): void {
    if (this.ambience) return;
    try {
      const s = this.sound.add(sfxKey(AMBIENCE[theme]), { loop: true, volume: 0 });
      s.play();
      this.ambience = s;
      this.scene.tweens.add({ targets: s, volume: AMBIENCE_VOLUME, duration: 3000 });
    } catch {}
  }

  setAmbienceLevel(level: number, ms = 400): void {
    if (!this.ambience) return;
    this.scene.tweens.killTweensOf(this.ambience);
    this.scene.tweens.add({ targets: this.ambience, volume: AMBIENCE_VOLUME * level, duration: ms });
  }

  startDeathAmbient(): void {
    this.setAmbienceLevel(0.25, 2500);
  }
  stopDeathAmbient(): void {
    this.setAmbienceLevel(1, 500);
  }

  playMissileReady(): void {
    this.play('missile-ready');
  }

  playWaveStinger(): void {
    this.play('wave-alert');
  }

  playStreakChime(milestone: number): void {
    const detune: Record<number, number> = { 3: 0, 5: 300, 10: 700, 20: 1200 };
    this.playAt('streak', { detune: detune[milestone] ?? 0 });
  }

  footstep(weight: number, deck = true): void {
    this.stepSide ^= 1;
    const w = Math.max(0.2, Math.min(1, weight));
    this.playAt('footstep', { volume: VOLUMES.footstep * (0.55 + 0.45 * w), detune: this.stepSide ? 0 : -60 });
    this.mechanism?.step(w, deck);
    if (this.stepSide) this.playAt('servo', { rate: 0.86 + w * 0.26, volume: 0.09 + 0.08 * w });
  }
}
