import type Phaser from 'phaser';
import type { IconName } from '../icons';
import type { Role } from '../theme';
import { MenuFocus } from '../kit/logic';
import { IconButton, SegBar, icon, label, setLabel, type Label } from '../kit/widgets';
import { MIX_STEPS, mixStep, nudgeMix, shakeCamera, type MixChannel } from '../../systems/mix';
import { sfxKey } from '../../systems/audioAssets';
import { toVoiceBus } from '../../systems/SoundStage';
import { Layer } from './overlays';

const ROWS: { channel: MixChannel; text: string; glyph: IconName; role: Role }[] = [
  { channel: 'music', text: 'MUSIC', glyph: 'audio', role: 'accent' },
  { channel: 'effects', text: 'EFFECTS', glyph: 'turret', role: 'warn' },
  { channel: 'voice', text: 'RADIO', glyph: 'relay', role: 'repair' },
  { channel: 'shake', text: 'SHAKE', glyph: 'hazard', role: 'danger' },
];
const ROW_H = 72;

export interface SettingsActions {
  muted: () => boolean;
  toggleMute: () => void;
  close: () => void;
}

export class SettingsPanel {
  private readonly layer: Layer;
  private readonly bars: SegBar[] = [];
  private readonly values: Label[] = [];
  private readonly names: Label[] = [];
  private readonly glyphs: Phaser.GameObjects.Image[] = [];
  private readonly buttons: IconButton[];
  private readonly focus: MenuFocus;

  constructor(
    private readonly scene: Phaser.Scene,
    x: number,
    y: number,
    w: number,
    depth: number,
    private readonly actions: SettingsActions,
  ) {
    const L = (this.layer = new Layer(scene));
    ROWS.forEach((row, i) => {
      const cy = y + i * ROW_H + 30;
      this.glyphs.push(L.add(icon(scene, x + 20, cy, row.glyph, 2, 'accent').setDepth(depth)));
      this.names.push(
        L.add(
          label(scene, x + 48, cy, row.text, 'small', 'ink')
            .setOrigin(0, 0.5)
            .setDepth(depth),
        ),
      );
      const bar = new SegBar(scene, x + 158, cy - 13, w - 238, 26, MIX_STEPS);
      L.add(bar.g.setDepth(depth));
      this.bars.push(bar);
      this.values.push(
        L.add(
          label(scene, x + w - 8, cy, '', 'small', 'ink')
            .setOrigin(1, 0.5)
            .setDepth(depth),
        ),
      );
    });
    const top = y + ROWS.length * ROW_H + 10;
    this.buttons = [
      L.add(
        new IconButton(scene, x, top, {
          icon: 'audio',
          text: 'SOUND',
          w,
          h: 64,
          iconScale: 2,
          onClick: () => this.mute(),
        }),
      ),
      L.add(
        new IconButton(scene, x, top + 72, {
          icon: 'check',
          text: 'DONE',
          key: 'B',
          w,
          h: 64,
          iconScale: 2,
          onClick: actions.close,
        }),
      ),
    ];
    for (const b of this.buttons) b.setDepth(depth);
    this.focus = new MenuFocus(() => Array<boolean>(ROWS.length + this.buttons.length).fill(true));
    L.key('pad-up', () => this.move(-1));
    L.key('pad-down', () => this.move(1));
    L.key('pad-left', () => this.nudge(-1));
    L.key('pad-right', () => this.nudge(1));
    L.key('pad-accept', () => this.buttons[this.focus.index - ROWS.length]?.press());
    this.draw();
  }

  private move(dir: 1 | -1): void {
    this.focus.move(dir);
    this.draw();
  }

  private mute(): void {
    this.actions.toggleMute();
    this.draw();
  }

  private nudge(by: number): void {
    const row = ROWS[this.focus.index];
    if (!row || !nudgeMix(row.channel, by)) return;
    this.draw();
    if (row.channel === 'shake') shakeCamera(this.scene.cameras.main, 220, 0.012, true);
    else if (row.channel !== 'music') this.sample(row.channel);
  }

  private sample(channel: 'effects' | 'voice'): void {
    const key = channel === 'effects' ? sfxKey('explosion', 1) : sfxKey('radio-on');
    if (!this.scene.cache.audio.exists(key)) return;
    this.scene.sound.stopByKey(key);
    const s = this.scene.sound.add(key, { volume: channel === 'effects' ? 0.42 : 0.7 });
    if (channel === 'voice') toVoiceBus(s);
    s.once('complete', () => s.destroy());
    s.once('stop', () => s.destroy());
    s.play();
  }

  private draw(): void {
    ROWS.forEach((row, i) => {
      const on = i === this.focus.index,
        step = mixStep(row.channel);
      this.bars[i].set(step / MIX_STEPS, on ? row.role : 'accentDim');
      setLabel(this.values[i], step === 0 ? 'OFF' : `${step * 10}%`, on ? 'ink' : 'inkDim');
      setLabel(this.names[i], row.text, on ? 'ink' : 'inkDim');
      this.glyphs[i].setAlpha(on ? 1 : 0.6);
    });
    this.buttons.forEach((b, i) => b.setFocused(this.focus.index === ROWS.length + i));
    const muted = this.actions.muted();
    this.buttons[0].setIcon(muted ? 'mute' : 'audio').setText(muted ? 'MUTED' : 'SOUND ON');
  }

  destroy(): void {
    this.layer.destroy();
  }
}
