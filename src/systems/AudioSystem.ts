import { MechanismAudio } from './MechanismAudio';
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

export class AudioSystem {
  private readonly sound: Phaser.Sound.BaseSoundManager;
  private lastPlay: Partial<Record<SoundId, number>> = {};
  private readonly minInterval: Partial<Record<SoundId, number>> = {
    rapid: 55,
    'nanite-tick': 550,
    eject: 80,
    hit: 70,
    servo: 180,
  };
  private lastTake: Partial<Record<SoundId, number>> = {};
  private loops = new Map<LoopId, Phaser.Sound.BaseSound>();
  private ambience?: Phaser.Sound.BaseSound;
  private stepSide = 0;
  readonly mechanism?: MechanismAudio;
  private readonly silence = () => {
    this.mechanism?.spin(0);
  };

  constructor(private readonly scene: Phaser.Scene) {
    this.sound = scene.sound;
    const manager = scene.sound as Phaser.Sound.WebAudioSoundManager;
    if (manager?.context && manager.destination) {
      this.mechanism = new MechanismAudio(manager);
      scene.events.on('pause', this.silence);
      scene.game.events.on('pause', this.silence);
    }
  }

  destroy(): void {
    if (this.mechanism) {
      this.scene.events.off('pause', this.silence);
      this.scene.game.events.off('pause', this.silence);
      this.mechanism.destroy();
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
      this.sound.play(this.pickTake(id), {
        volume: opts.volume ?? VOLUMES[id],
        rate: opts.rate ?? 1,
        detune: (opts.detune ?? 0) + (Math.random() * 2 - 1) * jitter,
      });
    } catch {}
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
