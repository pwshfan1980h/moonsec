import Phaser from 'phaser';
import type { GameScene } from '../scenes/GameScene';
import { pal, type PaletteName } from '../render/palette';
import { hash } from './shade';
import { placeProp, WORLD_ATLAS_KEY } from './worldTextures';
import type { PlannedBlock } from './structurePlan';

const T = 32;
const EMPTY = -1;
const HP = { cover: 14, wall: 14, container: 18, floor: 5 } as const;
const FLOOR_BLAST = 3;
const REFRESH_MS = 160;

interface Block {
  kind: keyof typeof HP;
  col: number;
  row: number;
  w: number;
  h: number;
  hp: number;
  image?: Phaser.GameObjects.Image;
  cracks: Phaser.GameObjects.Graphics;
  under?: Phaser.GameObjects.Graphics;
  flash: number;
  dead: boolean;
}

const SHOT: Record<string, number> = { 'bullet-turret': 3, 'bullet-rapid': 1, sidearm: 1, 'bullet-drone': 1 };
const CHIPS: Record<Block['kind'], readonly PaletteName[]> = {
  cover: ['hull3', 'hull4', 'amber0'],
  wall: ['hull2', 'hull3', 'hull5', 'cyan1'],
  container: ['hull3', 'hull4', 'cold1', 'amber0'],
  floor: ['hull2', 'hull3', 'hull4', 'amber0'],
};

export class Structures {
  private readonly blocks: Block[] = [];
  private readonly byCell = new Map<number, Block>();
  private staleAt = 0;

  constructor(
    private readonly scene: GameScene,
    private readonly tiles: number[][],
  ) {}

  get count(): number {
    return this.blocks.filter((b) => !b.dead).length;
  }

  add(plan: PlannedBlock): void {
    const x = (plan.col + plan.w / 2) * T,
      y = (plan.row + plan.h) * T;
    if (plan.kind !== 'floor') {
      for (let r = 0; r < plan.h; r++)
        for (let c = 0; c < plan.w; c++) {
          const tile = this.scene.groundLayer?.getTileAt(plan.col + c, plan.row + r);
          if (tile) tile.visible = false;
        }
      this.register(
        plan,
        plan.kind,
        placeProp(this.scene, plan.kind === 'wall' ? 'bulkhead' : 'barrier', x, y, 4.1),
      );
      return;
    }
    const block = this.register(plan, 'floor');
    if (this.scene.currentNode !== 1) {
      block.under = this.scene.add.graphics().setDepth(2);
      for (const side of [plan.col * T + 4, (plan.col + plan.w) * T - 12]) {
        block.under.fillStyle(pal('hull1')).fillRect(side, y, 8, 10);
        block.under.fillStyle(pal('amber1')).fillRect(side + 2, y + 2, 4, 5);
      }
    } else {
      block.under = this.scene.add.graphics().setDepth(2);
      const left = plan.col * T;
      block.under.fillStyle(pal('hull0')).fillRect(left, y, plan.w * T, 26);
      block.under.fillStyle(pal('hull2')).fillRect(left + 2, y, plan.w * T - 4, 20);
      block.under.fillStyle(pal('hull3')).fillRect(left + 2, y, plan.w * T - 4, 5);
      block.under.fillStyle(pal('hull0')).fillRect(left + 8, y + 9, plan.w * T - 16, 8);
      block.under.fillStyle(pal('cyan0')).fillRect(left + 8, y + 9, 3, 8);
    }
  }

  container(col: number, row: number, image: Phaser.GameObjects.Image): void {
    this.register({ col, row, w: 4, h: 2 }, 'container', image);
  }

  private register(
    p: { col: number; row: number; w: number; h: number },
    kind: Block['kind'],
    image?: Phaser.GameObjects.Image,
  ): Block {
    const block: Block = {
      kind,
      col: p.col,
      row: p.row,
      w: p.w,
      h: p.h,
      hp: HP[kind],
      image,
      cracks: this.scene.add.graphics().setDepth(4.2),
      flash: 0,
      dead: false,
    };
    this.blocks.push(block);
    for (let r = 0; r < p.h; r++)
      for (let c = 0; c < p.w; c++) this.byCell.set(this.cell(p.col + c, p.row + r), block);
    return block;
  }

  private cell(col: number, row: number): number {
    return row * 1000 + col;
  }

  shot(bullet: Phaser.Physics.Arcade.Image, col: number, row: number): void {
    const b = this.byCell.get(this.cell(col, row));
    if (!b || b.kind === 'floor') return;
    this.hurt(
      b,
      (SHOT[bullet.texture.key] ?? 1) *
        (bullet.getData('damage') && bullet.texture.key === 'bullet-turret' ? bullet.getData('damage') : 1),
      bullet.x,
    );
  }

  blast(x: number, y: number, radius: number, damage: number): void {
    for (const b of [...this.blocks]) {
      if (b.dead || (b.kind === 'floor' && damage < FLOOR_BLAST)) continue;
      const dx = x - Phaser.Math.Clamp(x, b.col * T, (b.col + b.w) * T),
        dy = y - Phaser.Math.Clamp(y, b.row * T, (b.row + b.h) * T);
      if (Math.hypot(dx, dy) > radius * 0.8) continue;
      this.hurt(b, b.kind === 'floor' ? damage * 0.75 : damage * 2, x);
    }
  }

  sweep(left: number, right: number, y: number): void {
    for (const b of [...this.blocks])
      if (
        !b.dead &&
        b.kind !== 'floor' &&
        (b.col + b.w) * T > left &&
        b.col * T < right &&
        b.row * T < y &&
        (b.row + b.h) * T > y
      )
        this.hurt(b, 99, b.col * T);
  }

  update(delta: number): void {
    const s = this.scene;
    for (const b of this.blocks) {
      if (b.flash <= 0) continue;
      b.flash -= delta;
      if (b.flash <= 0) b.image?.clearTint().setTintMode(Phaser.TintModes.MULTIPLY);
    }
    const p = s.player;
    if (p.surging && !p.onFoot) {
      const body = p.body as Phaser.Physics.Arcade.Body;
      const dir = body.blocked.right || body.touching.right ? 1 : body.blocked.left || body.touching.left ? -1 : 0;
      if (dir) {
        const col = Math.floor((dir > 0 ? body.right + 6 : body.left - 6) / T);
        for (let y = body.top; y < body.bottom; y += 16) {
          const b = this.byCell.get(this.cell(col, Math.floor(y / T)));
          if (b && b.kind !== 'floor') this.hurt(b, 99, p.x - dir * 40);
        }
      }
    }
    if (this.staleAt && s.time.now > this.staleAt) {
      this.staleAt = 0;
      s.terrainChanged();
    }
  }

  private guarded(b: Block): boolean {
    const dock = this.scene.player.pilot.dock;
    if (b.kind !== 'floor' || !dock) return false;
    return Math.abs(dock.x - (b.col + b.w / 2) * T) < b.w * 16 + 50 && Math.abs(dock.y - b.row * T) < 50;
  }

  private hurt(b: Block, amount: number, fromX: number): void {
    if (b.dead) return;
    b.hp -= amount;
    const s = this.scene,
      x = (b.col + b.w / 2) * T,
      y = (b.row + b.h / 2) * T;
    if (b.hp <= 0 && this.guarded(b)) b.hp = 1;
    if (b.hp > 0) {
      b.flash = 55;
      b.image?.setTint(pal('cyan3')).setTintMode(Phaser.TintModes.FILL);
      s.audio.crack(x, y, 'metal', 0.35);
      this.drawCracks(b);
      return;
    }
    this.collapse(b, fromX);
  }

  private drawCracks(b: Block): void {
    const worn = 1 - b.hp / HP[b.kind];
    const g = b.cracks.clear();
    const n = Math.ceil(worn * (b.kind === 'container' ? 9 : 5));
    for (let i = 0; i < n; i++) {
      let x = (b.col + hash(b.col, i, 3) * b.w) * T,
        y = (b.row + (b.kind === 'floor' ? 0 : hash(i, b.row, 4) * 0.6) * b.h) * T;
      g.lineStyle(2, pal(i % 3 === 0 ? 'amber1' : 'void'), 1);
      for (let k = 0; k < 4; k++) {
        const nx = Phaser.Math.Clamp(x + (hash(i, k, b.col) - 0.5) * 26, b.col * T + 2, (b.col + b.w) * T - 2),
          ny = Math.min((b.row + b.h) * T - 2, y + 4 + hash(k, i, b.row) * 12);
        g.lineBetween(x, y, nx, ny);
        x = nx;
        y = ny;
      }
    }
  }

  private collapse(b: Block, fromX: number): void {
    b.dead = true;
    const s = this.scene,
      left = b.col * T,
      right = (b.col + b.w) * T,
      top = b.row * T,
      bottom = (b.row + b.h) * T,
      x = (left + right) / 2,
      y = (top + bottom) / 2,
      push = Math.sign(x - fromX) || 1;
    const layer = s.groundLayer;
    for (let r = b.row; r < b.row + b.h; r++)
      for (let c = b.col; c < b.col + b.w; c++) {
        const tile = layer?.getTileAt(c, r);
        if (b.kind === 'floor' && tile) this.tilePieces(tile.index, c * T, r * T);
        layer?.removeTileAt(c, r);
        this.tiles[r][c] = EMPTY;
        this.byCell.delete(this.cell(c, r));
      }
    if (b.image) this.imagePieces(b.image, left, top, right, bottom, push);
    b.image?.destroy();
    b.cracks.destroy();
    b.under?.destroy();
    s.blasts.debris.burst(x, y, 8 + b.w * 3, CHIPS[b.kind], 330, -Math.PI / 2 + push * 0.4, 2.6);
    s.blasts.spray(x, y, 14, 520, -Math.PI / 2, 3);
    s.blasts.puff(x, bottom, 5, (right - left) / 2);
    s.blasts.shake(b.kind === 'container' ? 200 : 130, b.kind === 'container' ? 0.008 : 0.005, x, y);
    s.audio.crack(x, y, 'metal', 1);
    s.audio.playFrom('landing-heavy', x, y, { rate: 0.8, volume: 0.5 });
    if (b.kind === 'floor') s.destructibles.unsupport(left, right, top);
    if (b.kind === 'container') {
      s.destructibles.unsupport(left, right, top);
      const above = this.byCell.get(this.cell(b.col, b.row - 1));
      if (above?.kind === 'container') s.time.delayedCall(130, () => this.hurt(above, 99, fromX));
      if (Math.random() < 0.6) s.spawnPickup(x, y, Math.random() < 0.6 ? 'ammo' : 'health');
    }
    this.staleAt = s.time.now + REFRESH_MS;
  }

  private tilePieces(index: number, x: number, y: number): void {
    const layer = this.scene.groundLayer;
    const set = [layer?.tileset ?? []].flat()[0];
    const at = set?.getTileTextureCoordinates(index) as { x: number; y: number } | null;
    if (!set?.image || !at) return;
    for (const [dx, dy] of [
      [0, 0],
      [16, 0],
      [0, 16],
      [16, 16],
    ]) {
      const key = `bit#${index},${dx},${dy}`;
      if (!set.image.has(key)) set.image.add(key, 0, at.x + dx, at.y + dy, 16, 16);
      this.scene.blasts.debris.throw({
        key: set.image.key,
        frame: key,
        x: x + dx + 8,
        y: y + dy + 8,
        vx: (Math.random() - 0.5) * 190,
        vy: -40 - Math.random() * 130,
        scaleX: 1,
        scaleY: 1,
        spin: (Math.random() - 0.5) * 9,
        size: 7,
        depth: 5,
        life: 2.6 + Math.random() * 1.5,
      });
    }
  }

  private imagePieces(
    img: Phaser.GameObjects.Image,
    left: number,
    top: number,
    right: number,
    bottom: number,
    push: number,
  ): void {
    const f = img.frame;
    const cols = Math.max(2, Math.round((right - left) / 26)),
      rows = Math.max(2, Math.round((bottom - top) / 26));
    const cw = Math.floor(f.width / cols),
      ch = Math.floor(f.height / rows);
    for (let r = 0; r < rows; r++)
      for (let c = 0; c < cols; c++) {
        const key = `${f.name}#s${c},${r}`;
        if (!f.texture.has(key)) f.texture.add(key, 0, f.cutX + c * cw, f.cutY + r * ch, cw, ch);
        this.scene.blasts.debris.throw({
          key: WORLD_ATLAS_KEY,
          frame: key,
          x: left + ((c + 0.5) / cols) * (right - left),
          y: top + ((r + 0.5) / rows) * (bottom - top),
          vx: push * (60 + Math.random() * 230) + (c - cols / 2) * 16,
          vy: -90 - Math.random() * 280,
          spin: (Math.random() - 0.5) * 8,
          size: Math.min(cw, ch) * 0.8,
          depth: 5,
          hot: Math.random() < 0.2,
          life: 2.8 + Math.random() * 2,
        });
      }
  }
}
