import { flightDeck, debriefRig } from './FlightDeck';
import Phaser from 'phaser';
import { GAME_W, GAME_H } from '../../constants';
import type { IconName } from '../icons';
import { DEPTH, tc, type Role } from '../theme';
import { MenuFocus, pad } from '../kit/logic';
import { IconButton, Keycap, brackets, dim, icon, label, panel } from '../kit/widgets';
import type { PanelLook } from '../kit/uiTextures';

type Obj = Phaser.GameObjects.GameObject;

export class Layer {
  private objs: Obj[] = [];
  private keys: [string, () => void][] = [];
  constructor(readonly scene: Phaser.Scene) {}

  add<T extends Obj>(o: T): T {
    this.objs.push(o);
    return o;
  }

  key(ev: string, fn: () => void): void {
    this.scene.events.on(ev, fn);
    this.keys.push([ev, fn]);
  }

  destroy(): void {
    for (const [ev, fn] of this.keys.splice(0)) this.scene.events.off(ev, fn);
    for (const o of this.objs.splice(0)) {
      this.scene.tweens.killTweensOf(o);
      o.destroy();
    }
  }
}

export function buttonColumn(
  layer: Layer,
  x: number,
  y: number,
  w: number,
  items: { icon: IconName; text: string; key?: string; onClick: () => void; enabled?: boolean }[],
  depth: number,
  rowH = 64,
): IconButton[] {
  const buttons = items.map((it, i) =>
    layer.add(
      new IconButton(layer.scene, x, y + i * (rowH + 8), {
        icon: it.icon,
        text: it.text,
        key: it.key,
        w,
        h: rowH,
        iconScale: 2,
        onClick: it.onClick,
      })
        .setDepth(depth)
        .setEnabled(it.enabled ?? true),
    ),
  );
  const focus = new MenuFocus(() => buttons.map((b) => b.enabled));
  const show = () => buttons.forEach((b, i) => b.setFocused(i === focus.index));
  const move = (d: 1 | -1) => () => {
    focus.move(d);
    show();
  };
  layer.key('pad-up', move(-1));
  layer.key('pad-down', move(1));
  layer.key('pad-accept', () => buttons[focus.index]?.press());
  show();
  return buttons;
}

export interface PauseActions {
  resume: () => void;
  controls: () => void;
  cyclePreset: () => void;
  toggleView: () => void;
  settings: () => void;
  exitToMap: () => void;
  state: () => { preset: string; view: string };
}

export class PauseMenu {
  private layer: Layer;
  private buttons: IconButton[] = [];

  constructor(
    scene: Phaser.Scene,
    private readonly a: PauseActions,
  ) {
    this.layer = new Layer(scene);
    const L = this.layer;
    const { x, y, w } = pauseFrame(scene, L, 'pause', 'PAUSED');
    const s = a.state();
    this.buttons = buttonColumn(
      L,
      x + 32,
      y + 104,
      w - 64,
      [
        { icon: 'play', text: 'RESUME', key: 'B', onClick: a.resume },
        { icon: 'controls', text: 'CONTROLS', onClick: a.controls },
        {
          icon: 'graphics',
          text: s.preset,
          onClick: () => {
            a.cyclePreset();
            this.refresh();
          },
        },
        {
          icon: 'view',
          text: s.view,
          onClick: () => {
            a.toggleView();
            this.refresh();
          },
        },
        { icon: 'settings', text: 'SOUND + SHAKE', onClick: a.settings },
        { icon: 'map', text: 'MAP', onClick: a.exitToMap },
      ],
      DEPTH.pause + 1,
    );
  }

  refresh(): void {
    const s = this.a.state();
    this.buttons[2]?.setText(s.preset);
    this.buttons[3]?.setText(s.view);
  }

  destroy(): void {
    this.layer.destroy();
  }
}

export interface UpgradeCard {
  id: string;
  icon: IconName;
  title: string;
  role: Role;

  rows: { icon: IconName; text: string; up: boolean }[];
}

export class UpgradePicker {
  private layer: Layer;

  constructor(
    scene: Phaser.Scene,
    header: { icon: IconName; text: string },
    cards: UpgradeCard[],
    choose: (i: number) => void,
  ) {
    const L = (this.layer = new Layer(scene));
    const D = DEPTH.modal + 2;
    L.add(dim(scene, D));
    L.add(panel(scene, 258, 150, 1404, 718, 'panel').setDepth(D));
    L.add(
      label(scene, 960, 786, 'HARROW    /    SELECT ONE MODULE', 'small', 'accent')
        .setOrigin(0.5)
        .setDepth(D + 2),
    );
    const head = L.add(
      label(scene, GAME_W / 2 + 32, 236, header.text, 'title', 'ink')
        .setOrigin(0.5)
        .setDepth(D + 1),
    );
    L.add(icon(scene, head.x - head.width / 2 - 36, 236, header.icon, 4, 'repair').setDepth(D + 1));
    const cw = 368,
      ch = 400,
      gap = 40;
    const x0 = (GAME_W - (cards.length * cw + (cards.length - 1) * gap)) / 2;
    const y0 = 300;
    cards.forEach((c, i) => {
      const x = x0 + i * (cw + gap);
      const look: PanelLook = c.role === 'repair' ? 'repair' : c.role === 'warn' ? 'warn' : 'panel-hot';
      L.add(panel(scene, x, y0, cw, ch, look).setDepth(D + 1));
      L.add(icon(scene, x + cw / 2, y0 + 88, c.icon, 8, c.role).setDepth(D + 2));
      L.add(
        label(scene, x + cw / 2, y0 + 176, c.title, 'title', c.role)
          .setOrigin(0.5)
          .setDepth(D + 2),
      );
      c.rows.forEach((r, k) => {
        const ry = y0 + 232 + k * 44;
        L.add(
          icon(scene, x + 56, ry, 'arrowU', 2, r.up ? 'repair' : 'danger')
            .setFlipY(!r.up)
            .setDepth(D + 2),
        );
        L.add(icon(scene, x + 92, ry, r.icon, 2, 'inkDim').setDepth(D + 2));
        L.add(
          label(scene, x + 116, ry, r.text, 'small', 'ink')
            .setScale(1.5)
            .setOrigin(0, 0.5)
            .setDepth(D + 2),
        );
      });
    });
    const cursor = L.add(new Keycap(scene, 0, y0 + ch - 40, 'A', 'accent').setDepth(D + 3));
    const outline = L.add(scene.add.graphics().setDepth(D + 3));
    const focus = new MenuFocus(() => cards.map(() => true));
    const show = () => {
      const x = x0 + focus.index * (cw + gap);
      cursor.setX(x + cw / 2);
      brackets(outline.clear(), x - 6, y0 - 6, cw + 12, ch + 12, 'accent', 56, 6);
    };
    L.key('pad-left', () => {
      focus.move(-1);
      show();
    });
    L.key('pad-right', () => {
      focus.move(1);
      show();
    });
    L.key('pad-accept', () => choose(focus.index));
    show();
  }

  destroy(): void {
    this.layer.destroy();
  }
}

export interface ResultStats {
  score: number;
  wave: number;
  kills: number;
}

export class ResultScreen {
  private layer: Layer;

  constructor(
    scene: Phaser.Scene,
    kind: 'lost' | 'won',
    stats: ResultStats,
    actions: { icon: IconName; text: string; key?: string; onClick: () => void }[],
  ) {
    const L = (this.layer = new Layer(scene));
    const D = DEPTH.modal;
    const lost = kind === 'lost';
    const role: Role = lost ? 'danger' : 'repair';
    const before = new Set(scene.children.list);
    flightDeck(scene, D);
    debriefRig(scene, D + 4, lost);
    for (const obj of scene.children.list) if (!before.has(obj)) L.add(obj);
    L.add(label(scene, 1306, 205, lost ? 'OFFLINE' : 'SECURED', 'display', role).setDepth(D + 7));
    L.add(
      label(scene, 1308, 286, lost ? 'PILOT SIGNAL LOST' : 'OPERATION COMPLETE', 'small', 'inkDim').setDepth(
        D + 7,
      ),
    );
    const rows: [IconName, Role, string, string][] = [
      ['score', 'warn', 'SCORE', pad(stats.score, 7)],
      ['wave', 'accent', 'STAGE', pad(stats.wave, 2)],
      ['hostile', 'danger', 'KILLS', pad(stats.kills, 3)],
    ];
    rows.forEach(([ic, r, name, v], i) => {
      const y = 385 + i * 78;
      L.add(icon(scene, 1328, y, ic, 3, r).setDepth(D + 7));
      L.add(
        label(scene, 1364, y, name, 'small', 'inkDim')
          .setOrigin(0, 0.5)
          .setDepth(D + 7),
      );
      L.add(
        label(scene, 1778, y, v, 'body', 'ink')
          .setOrigin(1, 0.5)
          .setDepth(D + 7),
      );
    });
    const buttons = actions.map((a, i) =>
      L.add(
        new IconButton(scene, 1306, 676 + i * 82, {
          icon: a.icon,
          text: a.text,
          key: a.key,
          w: 472,
          h: 74,
          iconScale: 2,
          onClick: a.onClick,
        }).setDepth(D + 7),
      ),
    );
    const focus = new MenuFocus(() => buttons.map(() => true));
    const show = () => buttons.forEach((b, i) => b.setFocused(i === focus.index));
    L.key('pad-up', () => {
      focus.move(-1);
      show();
    });
    L.key('pad-down', () => {
      focus.move(1);
      show();
    });
    L.key('pad-accept', () => buttons[focus.index]?.press());
    show();
  }

  destroy(): void {
    this.layer.destroy();
  }
}

export function announce(scene: Phaser.Scene, ic: IconName, text: string, role: Role, holdMs = 1400): void {
  const t = label(scene, 0, 0, text, 'display', role).setOrigin(0, 0.5);
  const g = icon(scene, 0, 0, ic, 6, role);
  const total = 72 + 24 + t.width;
  const x0 = Math.round((GAME_W - total) / 2);
  g.setPosition(x0 + 36, GAME_H / 2 - 60);
  t.setPosition(x0 + 96, GAME_H / 2 - 60);
  const c = scene.add.container(0, 0, [g, t]).setDepth(DEPTH.announce);
  scene.tweens.add({ targets: c, alpha: 0, delay: holdMs, duration: 500, onComplete: () => c.destroy() });
}

export function callout(scene: Phaser.Scene, x: number, y: number, ic: IconName, text: string, role: Role): void {
  const t = label(scene, 16, 0, text, 'title', role).setOrigin(0, 0.5);
  const g = icon(scene, 0, 0, ic, 2, role);
  const c = scene.add.container(Math.round(x - (t.width + 16) / 2), y, [g, t]).setDepth(DEPTH.announce);
  scene.tweens.add({
    targets: c,
    y: y - 60,
    alpha: 0,
    duration: 1500,
    ease: 'Power2',
    onComplete: () => c.destroy(),
  });
}

export function warnCue(scene: Phaser.Scene, text: string): void {
  const t = label(scene, 0, 0, text, 'title', 'danger').setOrigin(0, 0.5);
  const w = t.width + 96;
  const bg = panel(scene, 0, 0, w, 56, 'alert');
  t.setPosition(68, 28);
  const g = icon(scene, 34, 28, 'hazard', 3, 'danger');
  const c = scene.add.container(Math.round((GAME_W - w) / 2), 318, [bg, g, t]).setDepth(DEPTH.telegraph);
  scene.tweens.add({ targets: g, alpha: { from: 0.25, to: 1 }, duration: 120, yoyo: true, repeat: 5 });
  scene.tweens.add({ targets: c, alpha: 0, delay: 1500, duration: 300, onComplete: () => c.destroy() });
}

export class Telegraph {
  private c: Phaser.GameObjects.Container;
  constructor(scene: Phaser.Scene, side: 'left' | 'right') {
    const cx = side === 'left' ? GAME_W * 0.25 : GAME_W * 0.75;
    const w = 240,
      h = 136;
    const box = panel(scene, -w / 2, -h / 2, w, h, 'alert');
    const hz = icon(scene, -40, 0, 'hazard', 6, 'danger');
    const arrow = icon(scene, 56, 0, side === 'left' ? 'arrowR' : 'arrowL', 4, 'warn');
    this.c = scene.add.container(Math.round(cx), GAME_H / 2, [box, hz, arrow]).setDepth(DEPTH.telegraph);
    scene.tweens.add({ targets: [hz, arrow], alpha: { from: 0.3, to: 1 }, duration: 200, yoyo: true, repeat: -1 });
  }
  destroy(): void {
    this.c.scene?.tweens.killTweensOf(this.c.list);
    this.c.destroy();
  }
}

export class RadioPanel {
  private c?: Phaser.GameObjects.Container;
  constructor(private readonly scene: Phaser.Scene) {}

  show(speaker: string, message: string, warning: boolean, voiceMs = 0): void {
    this.clear();
    const s = this.scene;
    const w = 760;
    const body = label(s, 60, 44, wrap(message, 46), 'small', 'ink').setLineSpacing(4);
    const full = body.text;
    const h = Math.max(88, body.height + 64);
    const role: Role = warning ? 'warn' : 'accent';
    const bg = panel(s, 0, 0, w, h, warning ? 'warn' : 'panel');
    const ic = icon(s, 32, 32, 'relay', 2, role);
    const tag = label(s, 60, 24, speaker, 'small', role);
    this.c = s.add
      .container(Math.round((GAME_W - w) / 2), 208, [bg, ic, tag, body])
      .setDepth(DEPTH.radio)
      .setAlpha(0);
    const c = this.c;
    if (voiceMs > 0) {
      body.setText('');
      s.tweens.addCounter({
        from: 0,
        to: full.length,
        duration: voiceMs * 0.85,
        onUpdate: (t) => {
          if (body.scene) body.setText(full.slice(0, Math.round(t.getValue() ?? 0)));
        },
      });
    }
    s.tweens.add({
      targets: c,
      alpha: 1,
      duration: 200,
      hold: Math.max(4600, voiceMs + 900),
      yoyo: true,
      onComplete: () => {
        if (this.c === c) this.c = undefined;
        c.destroy();
      },
    });
  }

  clear(): void {
    if (!this.c) return;
    this.scene.tweens.killTweensOf(this.c);
    this.c.destroy();
    this.c = undefined;
  }
}

export function damageFlash(scene: Phaser.Scene, amount: number, direction: -1 | 1, x: number, y: number): void {
  const edge = scene.add.graphics().setDepth(DEPTH.damage);
  const ex = direction < 0 ? 0 : GAME_W - 16;
  edge.fillStyle(tc('danger'), 1).fillRect(ex, 0, 16, GAME_H);
  edge.fillStyle(tc('dangerDim'), 1).fillRect(direction < 0 ? 16 : GAME_W - 32, 0, 16, GAME_H);
  scene.tweens.add({ targets: edge, alpha: 0, duration: 260, onComplete: () => edge.destroy() });
  const n = label(scene, x, y, `-${Math.round(amount)}`, 'body', 'danger')
    .setOrigin(0.5)
    .setDepth(DEPTH.damage + 1);
  scene.tweens.add({
    targets: n,
    x: x + direction * 38,
    y: y - 28,
    alpha: 0,
    duration: 620,
    ease: 'Cubic.Out',
    onComplete: () => n.destroy(),
  });
}

function wrap(text: string, cols: number): string {
  const out: string[] = [];
  let line = '';
  for (const word of text.split(/\s+/)) {
    if (!word) continue;
    if (line && line.length + 1 + word.length > cols) {
      out.push(line);
      line = word;
    } else line = line ? `${line} ${word}` : word;
  }
  if (line) out.push(line);
  return out.join('\n');
}

export function pauseFrame(scene: Phaser.Scene, layer: Layer, glyph: IconName, title: string) {
  const w = 520,
    h = 560,
    x = (GAME_W - w) / 2,
    y = (GAME_H - h) / 2;
  layer.add(dim(scene, DEPTH.pause));
  layer.add(panel(scene, x, y, w, h, 'panel-hot').setDepth(DEPTH.pause));
  layer.add(icon(scene, x + 48, y + 52, glyph, 4, 'accent').setDepth(DEPTH.pause + 1));
  layer.add(
    label(scene, x + 88, y + 52, title, 'title', 'ink')
      .setOrigin(0, 0.5)
      .setDepth(DEPTH.pause + 1),
  );
  return { x, y, w, h };
}
