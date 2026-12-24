import type Phaser from 'phaser';
import type { MusicTheme } from '../data/levelConfigs';
import { mixLevel } from './mix';
import { MUSIC_TRACKS, TITLE_TRACK } from './audioAssets';

export type MusicLayer = 'explore' | 'combat' | 'boss';
export type MusicSting = 'victory' | 'defeat';

export function musicIntensityForWave(wave: number, waveCount: number): number {
  if (waveCount <= 1) return 0.78;
  const progress = Math.max(0, Math.min(1, (wave - 1) / (waveCount - 1)));
  return 0.22 + progress * 0.56;
}
export const COMBAT_THRESHOLD = 0.2;

const TICK_MS = 50;
const CROSSFADE_S = 2.5;
const DUCK_LEVEL = 0.38;

let ext: 'ogg' | 'm4a' | undefined;
function trackUrl(file: string): string {
  ext ??= typeof Audio !== 'undefined' && new Audio().canPlayType('audio/ogg; codecs="vorbis"') ? 'ogg' : 'm4a';
  return `audio/music/${file}.${ext}`;
}

class Stream {
  readonly el: HTMLAudioElement;
  level = 0;
  target = 0;
  constructor(file: string, loop: boolean) {
    this.el = new Audio(trackUrl(file));
    this.el.loop = loop;
    this.el.preload = 'auto';
    this.el.volume = 0;
  }
  restart(): void {
    try {
      this.el.currentTime = 0;
    } catch {}
    void this.el.play()?.catch(() => undefined);
  }
  release(): void {
    this.el.pause();
    this.el.removeAttribute('src');
    this.el.load();
  }
}

export class MusicSystem {
  private readonly layers = new Map<MusicLayer, Stream>();
  private sting?: Stream;
  private active: MusicLayer = 'explore';
  private volume = 0.5;
  private duck = 1;
  private duckTarget = 1;
  private running = false;
  private closed = false;
  private timerId = 0;
  private intensity = 0;
  private readonly retry = () => {
    if (!this.running) return;
    for (const s of this.layers.values())
      if (s.target > 0 && s.el.paused) void s.el.play()?.catch(() => undefined);
  };

  constructor(
    private readonly sound: Phaser.Sound.BaseSoundManager,
    tracks: Partial<Record<MusicLayer, string>>,
  ) {
    for (const [layer, file] of Object.entries(tracks) as [MusicLayer, string][])
      this.layers.set(layer, new Stream(file, true));
  }

  static forTheme(sound: Phaser.Sound.BaseSoundManager, theme: MusicTheme): MusicSystem {
    return new MusicSystem(sound, MUSIC_TRACKS[theme]);
  }

  static title(sound: Phaser.Sound.BaseSoundManager): MusicSystem {
    return new MusicSystem(sound, { explore: TITLE_TRACK });
  }

  get layer(): MusicLayer {
    return this.active;
  }

  start(volume = 0.5): void {
    if (this.running || this.closed) return;
    this.running = true;
    this.volume = volume;
    this.switchTo(this.active, true);
    this.sound.on?.('unlocked', this.retry);
    this.timerId = window.setInterval(() => this.tick(), TICK_MS);
  }

  setIntensity(value: number): void {
    this.intensity = Math.max(0, Math.min(1, value));
    if (this.active === 'boss') return;
    this.switchTo(this.intensity >= COMBAT_THRESHOLD && this.layers.has('combat') ? 'combat' : 'explore');
  }

  setBossMode(): void {
    if (this.layers.has('boss')) this.switchTo('boss');
  }

  dip(level: number): void {
    this.duck = Math.min(this.duck, level);
  }

  setDucked(ducked: boolean): void {
    this.duckTarget = ducked ? DUCK_LEVEL : 1;
  }

  playSting(sting: MusicSting): void {
    if (this.closed) return;
    for (const s of this.layers.values()) s.target = 0;
    this.sting?.release();
    this.sting = new Stream(sting, false);
    this.sting.level = this.sting.target = 1;
    this.sting.restart();
  }

  stop(): void {
    if (this.closed) return;
    this.closed = true;
    this.sound.off?.('unlocked', this.retry);
    for (const s of this.layers.values()) s.target = 0;
    if (this.sting) this.sting.target = 0;
    if (!this.running) {
      this.release();
      return;
    }

    window.setTimeout(() => this.release(), 900);
  }

  destroy(): void {
    this.stop();
  }

  private release(): void {
    this.running = false;
    window.clearInterval(this.timerId);
    for (const s of this.layers.values()) s.release();
    this.sting?.release();
  }

  private switchTo(layer: MusicLayer, force = false): void {
    if (!force && layer === this.active) return;
    this.active = layer;
    if (!this.running || this.closed) return;
    for (const [id, s] of this.layers) {
      s.target = id === layer ? 1 : 0;
      if (id === layer && (s.el.paused || s.level <= 0.01)) s.restart();
    }
  }

  private tick(): void {
    const dt = TICK_MS / 1000;
    const step = (from: number, to: number, perSecond: number) =>
      from < to ? Math.min(to, from + perSecond * dt) : Math.max(to, from - perSecond * dt);
    const fade = this.closed ? 1 / 0.8 : 1 / CROSSFADE_S;
    this.duck = step(this.duck, this.duckTarget, 2.5);
    const muted = this.sound.mute;
    for (const s of [...this.layers.values(), ...(this.sting ? [this.sting] : [])]) {
      s.level = step(s.level, s.target, s === this.sting ? 1 / 0.8 : fade);
      s.el.muted = muted;
      s.el.volume = Math.max(0, Math.min(1, s.level * this.volume * this.duck * mixLevel('music')));
      if (s.level === 0 && s.target === 0 && !s.el.paused) s.el.pause();
    }
  }
}
