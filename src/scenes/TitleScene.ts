import { shakeCamera } from '../systems/mix';
import { BUTTON, padInput } from '../systems/Controls';
import Phaser from 'phaser';
import { markDevReady } from '../dev/ready';
import { GAME_W, GAME_H } from '../constants';
import { HarrowRig } from '../rig/bodies/harrow';
import { RigView } from '../rig/view/RigView';
import { RigFx } from '../rig/view/RigFx';
import { DustField } from '../fx/DustField';
import { flightDeck, PAD_X as MECH_X, PAD_Y as GROUND_Y, PAD_SCALE as MECH_SCALE } from '../ui/screens/FlightDeck';
import { TRITON } from '../data/triton';
import { PALETTE_RGB, palCss, palIndex } from '../render/palette';
import { installPipeline, graphics, setGraphics, type CameraPipeline } from '../render/RenderPipeline';
import { nextPreset, saveGraphicsSettings } from '../render/GraphicsSettings';
import { saveMuted } from '../systems/audioPrefs';
import { sfxKey } from '../systems/audioAssets';
import { MusicSystem } from '../systems/MusicSystem';
import { SettingsPanel } from '../ui/screens/Settings';
import { label } from '../ui/kit/widgets';
import { buttonColumn, Layer } from '../ui/screens/overlays';
import { PilotGuide } from '../ui/screens/Guide';
import type { IconButton } from '../ui/kit/widgets';

const CELL = 16;

export class TitleScene extends Phaser.Scene {
  private music?: MusicSystem;
  private rig = new HarrowRig();
  private view!: RigView;
  private fx!: RigFx;
  private field!: DustField;
  private fieldTex!: Phaser.Textures.CanvasTexture;
  private pixels!: ImageData;
  private pipeline?: CameraPipeline;
  private menu?: Layer;
  private settings?: SettingsPanel;
  private buttons: IconButton[] = [];
  private guide?: PilotGuide;
  private t = 0;
  private powering = false;
  private get power() {
    const phase = Phaser.Math.Clamp((this.t - 0.18) / 1.32, 0, 1);
    return phase * phase * (3 - 2 * phase);
  }
  private acc = 0;
  private facing: 1 | -1 = 1;
  private launch = -1;
  private mechY = GROUND_Y;

  constructor() {
    super('Title');
  }

  create(): void {
    this.t = 0;
    this.launch = -1;
    this.mechY = GROUND_Y;
    this.facing = 1;
    this.rig = new HarrowRig();
    this.cameras.main.setBackgroundColor(palCss('void'));
    this.pipeline = installPipeline(this, this.cameras.main, 'world');

    flightDeck(this, 0);
    this.buildAtmosphere();
    this.view = new RigView(this, 'harrow', 4);
    this.fx = new RigFx(this, 3, 5);

    const link = document.getElementById('link')!;
    this.powering = !link.hidden;
    if (this.powering) {
      link.classList.add('starting');
      if (this.cache.audio.exists(sfxKey('mech-boot'))) this.sound.play(sfxKey('mech-boot'), { volume: 0.6 });
      this.time.delayedCall(530, () => {
        if (this.cache.audio.exists(sfxKey('servo', 1)))
          this.sound.play(sfxKey('servo', 1), { volume: 0.48, rate: 0.7 });
      });
    } else this.showMenu();
    markDevReady(this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.menu?.destroy();
      this.guide?.destroy();
      this.settings?.destroy();
      this.settings = undefined;
      this.music?.destroy();
      this.music = undefined;
    });
  }

  private showMenu() {
    this.powering = false;
    const link = document.getElementById('link')!;
    link.hidden = true;
    link.classList.remove('starting', 'linked');
    label(this, 1306, 204, 'DEPLOY', 'display', 'ink').setDepth(24);
    label(this, 1308, 282, 'SELECT OPERATION', 'small', 'inkDim').setDepth(24);
    label(this, GAME_W - 32, GAME_H - 36, `BUILD ${__APP_VERSION__}`, 'small', 'inkDim')
      .setOrigin(1)
      .setDepth(30);
    this.buildMenu();
    this.startMusic();
  }

  private buildAtmosphere(): void {
    const cols = Math.ceil(GAME_W / CELL) + 2,
      rows = Math.ceil(GAME_H / CELL) + 2;
    this.field = new DustField({ cols, rows, cell: CELL, sink: 4 });
    this.field.windX = -34;
    this.field.anchor(-CELL, -CELL);
    const key = 'title-dust';
    if (this.textures.exists(key)) this.textures.remove(key);
    this.fieldTex = this.textures.createCanvas(key, cols, rows)!;
    this.pixels = this.fieldTex.getContext().createImageData(cols, rows);
    this.add.image(-CELL, -CELL, key).setOrigin(0).setScale(CELL).setDepth(18);
  }

  private buildMenu(): void {
    this.menu?.destroy();
    const L = (this.menu = new Layer(this));
    const s = graphics();
    this.buttons = buttonColumn(
      L,
      1306,
      338,
      472,
      [
        { icon: 'play', text: 'BLACK TIDE', key: 'A', onClick: () => this.begin('Triton') },
        { icon: 'relay', text: 'CAMPAIGN', onClick: () => this.begin('Game') },
        { icon: 'map', text: 'MISSIONS', onClick: () => this.begin('Overworld') },
        { icon: 'controls', text: 'CONTROLS', onClick: () => this.openGuide() },
        { icon: 'graphics', text: s.preset.toUpperCase(), onClick: () => this.cyclePreset() },
        { icon: 'settings', text: 'SOUND + SHAKE', onClick: () => this.openSettings() },
      ],
      40,
      74,
    );
  }

  private cyclePreset(): void {
    const s = nextPreset(graphics());
    setGraphics(s);
    saveGraphicsSettings(s);
    this.pipeline?.apply(s);
    this.buttons[4]?.setText(s.preset.toUpperCase());
  }

  private toggleAudio(): void {
    this.sound.mute = !this.sound.mute;
    saveMuted(this.sound.mute);
  }

  private openSettings(): void {
    if (this.settings || this.launch >= 0) return;
    this.menu?.destroy();
    this.menu = undefined;
    const close = () => {
      this.settings?.destroy();
      this.settings = undefined;
      this.events.off('pad-back', close);
      this.time.delayedCall(0, () => this.buildMenu());
    };
    this.events.on('pad-back', close);
    this.settings = new SettingsPanel(this, 1306, 338, 472, 40, {
      muted: () => this.sound.mute,
      toggleMute: () => this.toggleAudio(),
      close,
    });
  }

  private openGuide(): void {
    if (this.guide || this.launch >= 0) return;
    this.menu?.destroy();
    this.menu = undefined;
    this.guide = new PilotGuide(this, true, () => {
      this.guide?.destroy();
      this.guide = undefined;
      this.time.delayedCall(0, () => this.buildMenu());
    });
  }

  private startMusic(): void {
    this.music?.destroy();
    this.music = MusicSystem.title(this.sound);
    this.music.start(0.55);
  }

  private begin(target: 'Game' | 'Overworld' | 'Triton'): void {
    if (this.launch >= 0) return;
    this.launch = 0;
    this.menu?.destroy();
    this.menu = undefined;
    this.field.blast(MECH_X, GROUND_Y, 220, 4);
    this.field.deposit(MECH_X, GROUND_Y - 8, 140, 3, 0, -40);
    shakeCamera(this.cameras.main, 500, 0.004);
    this.music?.destroy();
    this.music = undefined;
    this.time.delayedCall(900, () => {
      this.cameras.main.fadeOut(500, 0, 0, 0);
      this.cameras.main.once(Phaser.Cameras.Scene2D.Events.FADE_OUT_COMPLETE, () => {
        const totalScore = (this.registry.get('totalScore') as number) ?? 0;
        if (target !== 'Overworld') {
          this.scene.start('Game', { level: target === 'Triton' ? TRITON : 0, totalScore: 0, completedNodes: [] });
          this.scene.launch('UI');
        } else {
          this.scene.start('Overworld', {
            currentNode: 0,
            completedNodes: (this.registry.get('completedNodes') as number[]) ?? [],
            totalScore,
          });
        }
      });
    });
  }

  update(_time: number, delta: number): void {
    const dt = Math.min(delta, 50) / 1000;
    this.t += dt;
    if (this.powering && this.t > 1.74) this.showMenu();
    this.guide?.tick(delta);

    const p = { x: 1540 + Math.cos(this.t * 0.4) * 160, y: 250 + Math.sin(this.t * 0.7) * 90 };
    const hx = MECH_X,
      hy = this.mechY - 60 * MECH_SCALE;
    const wantFacing: 1 | -1 = p.x < hx - 24 ? -1 : p.x > hx + 24 ? 1 : this.facing;
    this.facing = wantFacing;
    let thrust = 0;
    if (this.launch >= 0) {
      this.launch += dt;
      thrust = 1;
      this.mechY -= Math.max(0, this.launch - 0.25) * 900 * dt;
    }
    this.rig.setGatlingSpin(padInput.down(BUTTON.secondary));
    this.rig.update({
      power: this.powering ? this.power : undefined,
      dt,
      dx: 0,
      vx: 0,
      vy: this.launch > 0.25 ? -300 : 0,
      grounded: this.launch < 0.25,
      facing: this.facing,
      aimDx: (p.x - hx) / 2,
      aimDy: (p.y - hy) / 2,
      moving: false,
      dashing: false,
      dashDir: 1,
      thrust,
      sputter: false,
      mode: 'normal',
      modeRemaining: 0,
      modeTime: this.t,
      hp: 100,
      time: this.t,
    });
    if (this.rig.spin > 0.2 && this.rig.spinning) this.rig.fireGatling();
    const my = Math.round(this.mechY / 2) * 2;
    this.view.sync(
      MECH_X,
      my,
      this.facing,
      this.rig,
      { dark: this.powering && this.power < 0.06 ? 1 : 0 },
      MECH_SCALE,
    );
    for (const j of this.rig.jets) {
      const x = MECH_X + j.x * MECH_SCALE * this.facing,
        y = my + j.y * MECH_SCALE;
      this.fx.jetFlame(x, y, Math.atan2(j.dy, j.dx * this.facing), j.power * 1.6, delta);
      if (y > GROUND_Y - 160) this.field.deposit(x, GROUND_Y - 8, 60, 0.4 * j.power, j.dx * this.facing * 80, -30);
    }

    if (Math.random() < 0.5)
      this.field.deposit(GAME_W - Math.random() * 400, GROUND_Y - 10 - Math.random() * 60, 40, 0.25, -40, -6);
    if (Math.random() < 0.05 && this.launch < 0)
      this.fx.kickDust(MECH_X + (Math.random() - 0.5) * 80, GROUND_Y, 1, 0.6);
    this.acc += dt;
    while (this.acc >= 1 / 30) {
      this.acc -= 1 / 30;
      this.field.step(1 / 30);
      this.paintDust();
    }
  }

  private paintDust(): void {
    const d = this.pixels.data,
      f = this.field.density;
    const [r, g, b] = PALETTE_RGB[palIndex('cyan2')];
    for (let i = 0; i < f.length; i++) {
      const o = i * 4;
      d[o] = r;
      d[o + 1] = g;
      d[o + 2] = b;
      d[o + 3] = Math.round(Math.min(0.75, f[i] * 0.5) * 255);
    }
    this.fieldTex.getContext().putImageData(this.pixels, 0, 0);
    this.fieldTex.refresh();
  }
}
