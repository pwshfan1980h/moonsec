import { reticlePixels } from '../reticle';
import { pal } from '../../render/palette';
import { padInput } from '../../systems/Controls';
import Phaser from 'phaser';
import { IconButton, label, panel, setLabel, brackets } from '../kit/widgets';
import { tc, DEPTH } from '../theme';
import type { GameScene } from '../../scenes/GameScene';
import type { CombatHud } from './Hud';
import { SUIT } from '../../entities/Pilot';

export class Boarding {
  private reticle;
  private marked = { at: -Infinity, kill: false };
  private button: IconButton;
  private status;
  private prompt;
  private back;
  private suit;
  private ink;
  constructor(
    s: Phaser.Scene,
    private game: GameScene,
  ) {
    const d = DEPTH.beacon;
    this.reticle = s.add.graphics().setDepth(d + 3);
    reticlePixels().forEach((row, y) =>
      row.forEach((color, x) => {
        if (color) this.reticle.fillStyle(pal(color)).fillRect((x - 7) * 4, (y - 7) * 4, 4, 4);
      }),
    );
    const mark = (kill: boolean) => () => {
      this.marked = { at: s.time.now, kill };
    };
    const hit = mark(false),
      killed = mark(true);
    game.events.on('shotHit', hit).on('droneKilled', killed);
    s.events.once('shutdown', () => game.events.off('shotHit', hit).off('droneKilled', killed));
    this.button = new IconButton(s, 1504, 982, {
      icon: 'exit',
      iconScale: 2,
      key: 'X',
      w: 384,
      h: 72,
      text: 'EXIT MECH',
    }).setDepth(d);
    this.status = label(s, 1880, 954, '', 'small', 'ink').setOrigin(1, 0.5).setDepth(d);
    this.back = panel(s, 540, 974, 840, 74, 'panel').setDepth(d);
    this.prompt = label(s, 960, 1010, '', 'title', 'ink')
      .setOrigin(0.5)
      .setDepth(d + 1);
    this.ink = s.add.graphics().setDepth(d + 2);
    this.suit = s.add
      .container(32, 950, [
        panel(s, 0, 0, 476, 104, 'panel'),
        label(s, 16, 14, 'PILOT MODE', 'title', 'warn'),
        label(s, 16, 54, 'RT SIDEARM   LT FOCUS', 'small', 'ink'),
        label(s, 16, 80, 'LB BOOST      Y PULSE', 'small', 'accent'),
      ])
      .setDepth(d);
    this.suit.setVisible(false);
  }

  private drawHit(g: Phaser.GameObjects.Graphics, x: number, y: number) {
    const age = this.game.time.now - this.marked.at;
    const life = this.marked.kill ? 260 : 110;
    if (age > life) return;
    const k = age / life;
    const near = this.marked.kill ? 22 + k * 20 : 16,
      far = near + (this.marked.kill ? 18 : 11);
    g.lineStyle(6, tc(this.marked.kill ? 'danger' : 'ink'), 1 - k * 0.6);
    for (const [dx, dy] of [
      [-1, -1],
      [1, -1],
      [-1, 1],
      [1, 1],
    ])
      g.lineBetween(x + dx * near, y + dy * near, x + dx * far, y + dy * far);
  }

  tick(hud: CombatHud) {
    const game = this.game,
      p = game.player,
      suit = p.pilot,
      dock = suit.dock,
      g = this.ink.clear();
    const cam = game.cameras.main,
      t = game.time.now;
    const xAim = Phaser.Math.Clamp(padInput.cursor.x, 24, 1896);
    const yAim = Phaser.Math.Clamp(padInput.cursor.y, 24, 1056);
    this.reticle.setPosition(xAim, yAim);
    this.drawHit(g, xAim, yAim);
    const cards = [hud.turret, hud.gatling, hud.missile, hud.repair, hud.surge];
    for (const c of cards)
      for (const part of c.parts) {
        if (part !== c.bg || dock || !c.glyph.visible) part.setVisible(!dock);
      }
    this.suit.setVisible(!!dock);
    let route = game.route;
    const state = game.sequence.state;
    if (state) {
      const { rows, row, index, failUntil } = state;
      const code = rows[row];
      route = {
        text: 'SEQUENCE INIT   /   D-PAD   ' + (row + 1) + ' OF ' + rows.length,
        x: p.x,
        y: p.y - 52,
        progress: (row + index / code.length) / rows.length,
      };
      const y = 923;
      g.fillStyle(tc('well'), 0.95).fillRect(946 - code.length * 40, y - 42, 28 + code.length * 80, 84);
      code.forEach((button, i) => {
        const x = 960 + (i - (code.length - 1) * 0.5) * 80;
        const angle = [-Math.PI / 2, Math.PI / 2, Math.PI, 0][button - 12];
        const u = Math.cos(angle),
          v = Math.sin(angle);
        const color = tc(t < failUntil ? 'danger' : i < index ? 'repair' : i === index ? 'warn' : 'inkDim');
        g.lineStyle(i === index ? 5 : 2, color).strokeRect(x - 31, y - 31, 62, 62);
        g.lineStyle(7, color).lineBetween(x - u * 17, y - v * 17, x + u * 12, y + v * 12);
        g.fillStyle(color).fillTriangle(x + u * 20, y + v * 20, x + v * 17, y - u * 17, x - v * 17, y + u * 17);
      });
    }
    if (dock) {
      const close = suit.canBoard;
      const dx = dock.x - p.x;
      const m = Math.round(Math.hypot(dx, dock.y - p.y) / 32);
      const name = suit.rescue ? 'DARK RIG' : 'HARROW';
      this.button
        .setText(close ? 'BOARD MECH' : dx < 0 ? '< ' + name + ' ' + m + 'M' : name + ' ' + m + 'M >')
        .setIcon(close ? 'play' : 'target');
      this.button.setFocused(close);
      setLabel(
        this.status,
        suit.rescue ? 'EJECTED  /  FIND A DARK RIG' : 'PILOT MODE   /   ' + Math.ceil(suit.hp) + ' ARMOR',
        'warn',
      );
      if (suit.rescue || !route)
        route = {
          text: close ? 'X  BOARD MECH' : suit.rescue ? 'EVADE OR DESTROY INTERCEPTORS' : 'RETURN TO HARROW',
          x: dock.x,
          y: dock.y - 60,
        };
      brackets(g, 12, 12, 1896, 1056, 'accentDim', 68, 4);
      for (const [y, v] of [
        [968, 1 - (suit.dashReady - t) / SUIT.cycle],
        [990, 1 - (suit.pulseReady - t) / 5200],
      ]) {
        g.fillStyle(tc('edge')).fillRect(324, y, 156, 10);
        g.fillStyle(tc(v >= 1 ? 'accent' : 'warn')).fillRect(324, y, 156 * Phaser.Math.Clamp(v, 0, 1), 10);
      }
    } else {
      this.button.setText('EXIT MECH').setIcon('exit').setFocused(false);
      setLabel(this.status, 'HARROW   /   MECH MODE', 'accent');
      if (p.rig.spin > 0 || p.rig.heat > 0.05) {
        g.fillStyle(tc('edge')).fillRect(124, 948, 84, 6);
        g.fillStyle(tc(p.rig.heat > 0.52 ? 'danger' : 'warn')).fillRect(124, 948, p.rig.heat * 84, 6);
      }
    }
    this.back.setVisible(!!route);
    this.prompt.setVisible(!!route);
    if (!route) return;
    setLabel(this.prompt, route.text);
    const color = tc(suit.rescue ? 'warn' : 'accent');
    g.fillStyle(color).fillRect(540, 974, 6, 74);
    if (route.progress) g.fillRect(540, 1042, 840 * route.progress, 6);
    const sx = (route.x - cam.worldView.x) * cam.zoom,
      sy = (route.y - cam.worldView.y) * cam.zoom;
    const x = Phaser.Math.Clamp(sx, 66, 1854),
      y = Phaser.Math.Clamp(sy - 74, 184, 888);
    if (Math.abs(sx - x) > 5 || sy < 110 || sy > 1010) {
      const a = Math.atan2(sy - y, sx - x);
      const dx = Math.cos(a),
        dy = Math.sin(a);
      g.fillStyle(color).fillTriangle(
        x + dx * 20,
        y + dy * 20,
        x - dx * 12 + dy * 14,
        y - dy * 12 - dx * 14,
        x - dx * 12 - dy * 14,
        y - dy * 12 + dx * 14,
      );
    } else {
      const top = y + Math.sin(t / 170) * 5;
      g.lineStyle(9, tc('well'))
        .beginPath()
        .moveTo(x - 14, top)
        .lineTo(x, top + 12)
        .lineTo(x + 14, top)
        .strokePath();
      g.lineStyle(5, color)
        .beginPath()
        .moveTo(x - 14, top)
        .lineTo(x, top + 12)
        .lineTo(x + 14, top)
        .strokePath();
    }
  }
}
