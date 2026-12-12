import Phaser from 'phaser';
import { markDevReady } from '../dev/ready';
import { GAME_W, GAME_H } from '../constants';
import { LEVEL_CONFIGS, NODE_GRAPH } from '../data/levelConfigs';
import { installPipeline } from '../render/RenderPipeline';
import { PALETTE_RGB, pal, palCss, palIndex, type PaletteName } from '../render/palette';
import { rampPick } from '../render/ditherMath';
import { tileableNoise } from '../fx/noise';
import type { IconName } from '../ui/icons';
import { tc, type Role } from '../ui/theme';
import { pad } from '../ui/kit/logic';
import { Keycap, icon, label, panel, setLabel, setPanelLook, type Label } from '../ui/kit/widgets';
import type { PanelLook } from '../ui/kit/uiTextures';
import { sfxKey } from '../systems/audioAssets';

interface NodeDef {
  x: number;
  y: number;
  label: string;
  glyph: IconName;
  nextNodes: number[];
  requiredNodes: number[];
}

const locations = [
  [245, 558, 'relay'],
  [690, 350, 'surge'],
  [690, 777, 'hazard'],
  [1190, 558, 'view'],
  [1650, 558, 'boss'],
] as const;
const NODES: NodeDef[] = locations.map(([x, y, glyph], i) => ({
  x,
  y,
  glyph,
  label: LEVEL_CONFIGS[i].label,
  ...NODE_GRAPH[i],
}));
const EDGES = NODE_GRAPH.flatMap(({ nextNodes }, i) => nextNodes.map((next) => [i, next]));
const RAMPS: PaletteName[][] = [
  ['void', 'hull1', 'hull3', 'hull4', 'hull5', 'hull6'],
  ['void', 'regolith0', 'hostile0', 'amber0', 'amber1', 'regolith2'],
  ['void', 'cold0', 'cold1', 'cold2', 'cyan1', 'cyan2'],
  ['void', 'hull1', 'regolith1', 'amber0', 'regolith2', 'hull6'],
  ['void', 'hostile0', 'regolith0', 'amber0', 'amber1', 'cyan3'],
];

type NodeState = 'done' | 'open' | 'locked';

export class OverworldScene extends Phaser.Scene {
  private currentNode = 0;
  private completedNodes: number[] = [];
  private totalScore = 0;
  private selectableNodes: number[] = [];
  private selectIdx = 0;
  private reticle!: Phaser.GameObjects.Graphics;
  private info!: { name: Label; glyph: Phaser.GameObjects.Image; num: Label };
  private plates: Phaser.GameObjects.NineSlice[] = [];
  private menuUnsubs: Array<() => void> = [];
  private launching = false;

  constructor() {
    super('Overworld');
  }

  init(data: { currentNode?: number; completedNodes?: number[]; totalScore?: number }): void {
    this.currentNode = data.currentNode ?? 0;
    this.completedNodes = data.completedNodes ?? [];
    this.totalScore = data.totalScore ?? (this.registry.get('totalScore') as number) ?? 0;

    this.registry.set('completedNodes', this.completedNodes);
    this.registry.set('totalScore', this.totalScore);
  }

  create(): void {
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, this.shutdown, this);
    this.menuUnsubs = [];
    this.plates = [];
    this.launching = false;
    this.cameras.main.setBackgroundColor(palCss('void'));
    installPipeline(this, this.cameras.main, 'ui');

    this.selectableNodes = this.getSelectableNodes();
    this.selectIdx = Math.max(0, this.selectableNodes.indexOf(this.currentNode));

    this.buildStarfield();
    NODES.forEach((node, i) => this.buildPlanet(node, i));
    this.buildPaths();
    this.buildNodes();
    this.buildHeader();
    this.buildInfo();
    this.reticle = this.add.graphics().setDepth(8);
    this.placeReticle(false);
    this.setupInput();
    this.cameras.main.fadeIn(700, 0, 0, 0);
    markDevReady(this);
  }

  private getAvailableNodes(): number[] {
    return NODES.map((_, i) => i).filter((i) => {
      const { requiredNodes } = NODES[i];
      return requiredNodes.length === 0 || requiredNodes.some((r) => this.completedNodes.includes(r));
    });
  }

  private getSelectableNodes(): number[] {
    const unfinished = this.getAvailableNodes().filter((i) => !this.completedNodes.includes(i));
    return unfinished.length ? unfinished : this.getAvailableNodes();
  }

  private stateOf(i: number): NodeState {
    if (this.completedNodes.includes(i)) return 'done';
    return this.getAvailableNodes().includes(i) ? 'open' : 'locked';
  }

  private buildStarfield(): void {
    const g = this.add.graphics().setDepth(0);
    const rng = new Phaser.Math.RandomDataGenerator(['overworld-stars']);
    for (let i = 0; i < 300; i++) {
      const x = rng.between(0, GAME_W / 2 - 1) * 2,
        y = rng.between(0, GAME_H / 2 - 1) * 2;

      const r = rng.frac();
      g.fillStyle(pal(r > 0.96 ? 'hull6' : r > 0.8 ? 'hull5' : r > 0.45 ? 'hull3' : 'hull2'), 1).fillRect(
        x,
        y,
        2,
        2,
      );
    }
    for (let i = 0; i < 24; i++) {
      const x = rng.between(0, GAME_W / 2 - 1) * 2,
        y = rng.between(0, GAME_H / 2 - 1) * 2;

      const s = this.add.rectangle(x, y, 2, 2, pal('hull6')).setOrigin(0).setDepth(1);
      this.tweens.add({
        targets: s,
        alpha: { from: 0, to: 1 },
        duration: rng.between(600, 2400),
        yoyo: true,
        repeat: -1,
        delay: rng.between(0, 2000),
      });
    }
  }

  private buildPlanet(node: NodeDef, index: number) {
    const R = [50, 52, 62, 78, 43][index],
      S = 2 * R + 4;
    const key = 'world-map-' + index;
    if (!this.textures.exists(key)) {
      const n = tileableNoise(128, 64, 31, 5, 5),
        cr = tileableNoise(128, 64, 47, 3, 10);
      const tex = this.textures.createCanvas(key, S, S)!;
      const ctx = tex.getContext();
      const img = ctx.createImageData(S, S);
      const L = [-0.7, -0.35, 0.62];
      for (let y = 0; y < S; y++)
        for (let x = 0; x < S; x++) {
          const dx = (x - S / 2 + 0.5) / R,
            dy = (y - S / 2 + 0.5) / R;
          const rr = dx * dx + dy * dy;
          if (rr > 1) continue;
          const nz = Math.sqrt(1 - rr);
          const d = Math.max(0, dx * L[0] + dy * L[1] + nz * L[2]);
          const u = Math.floor(((Math.atan2(dx, nz) / Math.PI) * 0.5 + 0.5) * 127);
          const v = Math.floor((Math.asin(Math.max(-1, Math.min(1, dy))) / Math.PI + 0.5) * 63);
          const streaks = index === 2 || index === 3;
          const rocky = n[v * 128 + u] - 0.5;
          const bands = Math.sin((v + rocky * 4) * 0.94);
          const albedo = 0.84 + rocky * 0.42 + (streaks ? bands * 0.15 : cr[v * 128 + u] > 0.68 ? -0.25 : 0);
          const c = rampPick(RAMPS[index], Math.min(1, d * albedo + 0.03), x, y);
          const [r, g, b] = PALETTE_RGB[palIndex(c)];
          const o = (y * S + x) * 4;
          img.data[o] = r;
          img.data[o + 1] = g;
          img.data[o + 2] = b;
          img.data[o + 3] = 255;
        }
      ctx.putImageData(img, 0, 0);
      tex.refresh();
    }
    this.add
      .image(node.x, node.y - R * 2 - 14, key)
      .setScale(2)
      .setDepth(4.5);
    this.add
      .graphics()
      .setDepth(4.6)
      .lineStyle(2, pal('cold1'))
      .strokeCircle(node.x, node.y - R * 2 - 14, R * 2 + 8);
  }

  private buildPaths(): void {
    const g = this.add.graphics().setDepth(4);
    const available = this.getAvailableNodes();
    for (const [a, b] of EDGES) {
      const A = NODES[a],
        B = NODES[b];
      const done = this.completedNodes.includes(a) && this.completedNodes.includes(b);
      const lit = available.includes(a) && available.includes(b);
      g.fillStyle(pal(done ? 'amber1' : lit ? 'cyan1' : 'hull2'), 1);
      const n = Math.ceil(Math.hypot(B.x - A.x, B.y - A.y) / 4);
      for (let i = 4; i < n - 4; i++) {
        if (i % 4 === 3) continue;
        const x = Math.round((A.x + ((B.x - A.x) * i) / n) / 2) * 2,
          y = Math.round((A.y + ((B.y - A.y) * i) / n) / 2) * 2;
        g.fillRect(x - 2, y - 2, 4, 4);
      }
    }
  }

  private buildNodes(): void {
    NODES.forEach((node, i) => {
      const state = this.stateOf(i);
      const look: PanelLook = state === 'done' ? 'warn' : state === 'open' ? 'panel-hot' : 'button-off';
      const role: Role = state === 'done' ? 'warn' : state === 'open' ? 'accent' : 'inkFaint';
      this.plates[i] = panel(this, node.x - 28, node.y - 28, 56, 56, look).setDepth(5);
      icon(
        this,
        node.x,
        node.y,
        state === 'locked' ? 'lock' : state === 'done' ? 'check' : node.glyph,
        2,
        role,
      ).setDepth(6);
      label(this, node.x, node.y + 60, node.label, 'small', state === 'locked' ? 'inkDim' : role)
        .setScale(1.3)
        .setOrigin(0.5)
        .setDepth(6);
    });
  }

  private buildHeader(): void {
    icon(this, 64, 60, 'map', 4, 'accent');
    label(this, 104, 60, 'STORM WORLDS', 'title', 'ink').setOrigin(0, 0.5);
    label(this, 104, 107, 'B  FLIGHT DECK', 'small', 'inkDim').setOrigin(0, 0.5);
    const done = this.completedNodes.length;
    const score = label(this, GAME_W - 48, 60, pad(this.totalScore, 7), 'body', 'ink').setOrigin(1, 0.5);
    icon(this, score.x - score.width - 24, 60, 'score', 2, 'warn');
    const prog = label(this, GAME_W - 48, 104, `${done}/${NODES.length}`, 'body', 'warn').setOrigin(1, 0.5);
    icon(this, prog.x - prog.width - 24, 104, 'check', 2, 'warn');

    const g = this.add.graphics().setDepth(10);
    g.fillStyle(tc('accentDim'), 1);
    const b = 24,
      s = 40;
    for (const [x, y, dx, dy] of [
      [b, b, 1, 1],
      [GAME_W - b, b, -1, 1],
      [b, GAME_H - b, 1, -1],
      [GAME_W - b, GAME_H - b, -1, -1],
    ] as const) {
      g.fillRect(dx > 0 ? x : x - s, dy > 0 ? y : y - 4, s, 4);
      g.fillRect(dx > 0 ? x : x - 4, dy > 0 ? y : y - s, 4, s);
    }
  }

  private buildInfo(): void {
    const y = GAME_H - 76;
    panel(this, GAME_W / 2 - 490, y - 32, 980, 64, 'panel').setDepth(9);
    const glyph = icon(this, GAME_W / 2 - 450, y, 'target', 2, 'accent').setDepth(10);
    const num = label(this, GAME_W / 2 - 408, y, '01', 'body', 'accentDim')
      .setOrigin(0, 0.5)
      .setDepth(10);
    const name = label(this, GAME_W / 2 - 336, y, '', 'title', 'ink')
      .setOrigin(0, 0.5)
      .setDepth(10);
    this.info = { name, glyph, num };
    const hasChoice = this.selectableNodes.length > 1;
    let x = GAME_W / 2 + 470;
    const cap = (k: string) => {
      const c = new Keycap(this, 0, y, k, 'inkDim').setDepth(10);
      x -= c.capW;
      c.setX(x + c.capW / 2);
      x -= 8;
      return c;
    };
    cap('A');
    icon(this, x - 12, y, 'play', 2, 'accent').setDepth(10);
    x -= 36;
    if (hasChoice) {
      cap('>');
      cap('<');
    }
    this.refreshInfo();
  }

  private refreshInfo(): void {
    const i = this.selectableNodes[this.selectIdx];
    if (i === undefined) {
      setLabel(this.info.name, 'ALL CLEAR', 'warn');
      this.info.glyph.setFrame('check');
      return;
    }
    setLabel(this.info.name, NODES[i].label);
    setLabel(this.info.num, pad(i + 1, 2));
    this.info.glyph.setFrame(NODES[i].glyph);
  }

  private placeReticle(animate: boolean): void {
    const i = this.selectableNodes[this.selectIdx];
    if (i === undefined) {
      this.reticle.setVisible(false);
      return;
    }
    const { x, y } = NODES[i];
    this.plates.forEach((p, k) => {
      if (this.stateOf(k) === 'open') setPanelLook(p, k === i ? 'button-hot' : 'panel-hot');
    });
    const draw = () => {
      const g = this.reticle.clear();
      g.fillStyle(tc('ink'), 1);
      const s = 40,
        l = 12;
      for (const [sx, sy] of [
        [-1, -1],
        [1, -1],
        [-1, 1],
        [1, 1],
      ] as const) {
        const cx = sx * s,
          cy = sy * s;
        g.fillRect(sx < 0 ? cx : cx - l, sy < 0 ? cy : cy - 4, l, 4);
        g.fillRect(sx < 0 ? cx : cx - 4, sy < 0 ? cy : cy - l, 4, l);
      }
    };
    draw();
    this.tweens.killTweensOf(this.reticle);
    if (animate) this.tweens.add({ targets: this.reticle, x, y, duration: 160, ease: 'Quad.easeOut' });
    else this.reticle.setPosition(x, y);
    this.tweens.add({
      targets: this.reticle,
      scale: { from: 1, to: 1.12 },
      duration: 520,
      yoyo: true,
      repeat: -1,
      delay: animate ? 160 : 0,
    });
    this.refreshInfo();
  }

  private setupInput(): void {
    const bind = (ev: string, fn: () => void) => {
      this.events.on(ev, fn);
      this.menuUnsubs.push(() => this.events.off(ev, fn));
    };
    bind('pad-accept', () => this.launchLevel());
    bind('pad-left', () => this.shiftCursor(-1));
    bind('pad-right', () => this.shiftCursor(1));
    bind('pad-back', () => {
      if (!this.launching) this.scene.start('Title');
    });
  }

  private shiftCursor(dir: -1 | 1): void {
    if (this.selectableNodes.length <= 1) return;
    this.selectIdx = (this.selectIdx + dir + this.selectableNodes.length) % this.selectableNodes.length;
    this.placeReticle(true);
    if (this.cache.audio.exists(sfxKey('ui-nav'))) this.sound.play(sfxKey('ui-nav'), { volume: 0.3 });
  }

  private launchLevel(): void {
    if (this.selectableNodes.length === 0 || this.launching) return;
    this.launching = true;
    const chosen = this.selectableNodes[this.selectIdx];
    this.registry.set('totalScore', this.totalScore);
    if (this.cache.audio.exists(sfxKey('ui-confirm'))) this.sound.play(sfxKey('ui-confirm'), { volume: 0.45 });
    this.cameras.main.fadeOut(600, 0, 0, 0);
    this.cameras.main.once('camerafadeoutcomplete', () => {
      this.scene.start('Game', {
        level: chosen,
        totalScore: this.totalScore,
        completedNodes: this.completedNodes,
      });
      this.scene.launch('UI');
    });
  }

  shutdown(): void {
    for (const unsub of this.menuUnsubs.splice(0)) unsub();
    this.tweens.killTweensOf(this.reticle);
  }
}
