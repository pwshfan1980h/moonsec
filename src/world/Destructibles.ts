import Phaser from 'phaser';
import type { GameScene } from '../scenes/GameScene';
import { BLAST } from '../fx/Blasts';
import { DAMAGE } from '../balance/armor';
import { pal } from '../render/palette';
import { BREAKABLES, sweptHit, type Breakable } from './breakables';
import { WORLD_PROPS } from './props';
import { WORLD_ATLAS_KEY, placeProp } from './worldTextures';
import type { PropName } from './scatter';

interface Prop {
  name: string;
  image: Phaser.GameObjects.Image;
  box: { left: number; right: number; top: number; bottom: number };
  kind: Breakable;
  hp: number;
  flash: number;
  touching: Set<Phaser.GameObjects.GameObject>;
  dead: boolean;
}

const SHOT_DAMAGE: Record<string, number> = {
  'bullet-turret': 3,
  'bullet-rapid': 1,
  sidearm: 1,
  'bullet-drone': 1,
};
const FRAME_STEP = 1 / 60;

export class Destructibles {
  private props: Prop[] = [];

  constructor(private readonly scene: GameScene) {}

  place(name: PropName, x: number, y: number, flip = false): void {
    this.adopt(name, placeProp(this.scene, name, x, y, 3.8).setFlipX(flip));
  }

  adopt(name: PropName, image: Phaser.GameObjects.Image): void {
    const kind = BREAKABLES[name];
    if (!kind) return;
    const { w, h } = WORLD_PROPS[name];
    this.props.push({
      name: String(name),
      image,
      box: { left: image.x - w, right: image.x + w, top: image.y - h * 2, bottom: image.y },
      kind,
      hp: kind.hp,
      flash: 0,
      touching: new Set(),
      dead: false,
    });
  }

  get count(): number {
    return this.props.length;
  }

  update(delta: number): void {
    const s = this.scene;
    for (const p of this.props) {
      if (p.flash <= 0) continue;
      p.flash -= delta;
      if (p.flash <= 0) p.image.clearTint().setTintMode(Phaser.TintModes.MULTIPLY);
    }
    for (const group of [s.playerBullets, s.droneBullets])
      for (const obj of group.getChildren()) if (obj.active) this.shoot(obj as Phaser.Physics.Arcade.Image);
    this.trample();
    if (this.props.some((p) => p.dead)) this.props = this.props.filter((p) => !p.dead);
  }

  blast(x: number, y: number, radius: number, damage: number): void {
    this.scene.structures.blast(x, y, radius, damage);
    for (const p of [...this.props]) {
      if (p.dead) continue;
      const dx = x - Phaser.Math.Clamp(x, p.box.left, p.box.right),
        dy = y - Phaser.Math.Clamp(y, p.box.top, p.box.bottom);
      const d = Math.hypot(dx, dy);
      if (d > radius) continue;
      if (p.kind.splash)
        this.scene.time.delayedCall(70 + d * 0.7 + Math.random() * 60, () => this.hurt(p, damage, x, y));
      else this.hurt(p, damage, x, y);
    }
  }

  sweep(left: number, right: number, y: number, damage: number): void {
    this.scene.structures.sweep(left, right, y);
    for (const p of [...this.props])
      if (!p.dead && p.box.right > left && p.box.left < right && p.box.top < y && p.box.bottom > y)
        this.hurt(p, damage, p.image.x - 40, y);
  }

  unsupport(left: number, right: number, floor: number): void {
    for (const p of [...this.props])
      if (!p.dead && Math.abs(p.box.bottom - floor) < 8 && p.image.x > left - 8 && p.image.x < right + 8)
        this.hurt(p, 99, p.image.x - 40, floor + 60);
  }

  private shoot(b: Phaser.Physics.Arcade.Image): void {
    const v = b.body?.velocity;
    if (!v) return;
    const foe = b.texture.key === 'bullet-drone';
    for (const p of this.props) {
      if (p.dead || (foe && !p.kind.stops)) continue;
      if (!sweptHit(p.box, b.x, b.y, v.x * FRAME_STEP, v.y * FRAME_STEP)) {
        p.touching.delete(b);
        continue;
      }
      if (p.touching.has(b)) continue;
      p.touching.add(b);
      this.scene.blasts.impact(b.x, b.y, 'geometry');
      this.hurt(
        p,
        (SHOT_DAMAGE[b.texture.key] ?? 1) * (foe ? 1 : (b.getData('damage') ?? 1)),
        b.x - v.x,
        b.y - v.y,
      );
      if (!p.kind.stops) continue;
      b.disableBody(true, true);
      return;
    }
  }

  private trample(): void {
    const player = this.scene.player;
    if (player.onFoot || player.isDead) return;
    const fast = player.surging;
    if (!fast && Math.abs(player.velocity.x) < 70) return;
    const reach = fast ? 46 : 26;
    for (const p of this.props) {
      if (p.dead || (!fast && !p.kind.crush) || (!fast && p.name === 'lamp')) continue;
      if (player.x + reach < p.box.left || player.x - reach > p.box.right) continue;
      if (player.y < p.box.top || player.y - 104 > p.box.bottom) continue;
      this.hurt(p, 99, player.x - player.velocity.x, player.y - 40);
    }
  }

  private hurt(p: Prop, amount: number, fromX: number, fromY: number): void {
    if (p.dead || !this.scene.sys.isActive()) return;
    p.hp -= amount;
    if (p.hp > 0) {
      p.flash = 60;
      p.image.setTint(pal('cyan3')).setTintMode(Phaser.TintModes.FILL);
      this.scene.audio.crack(p.image.x, p.image.y, p.kind.material, 0.4);
      return;
    }
    this.shatter(p, fromX, fromY);
  }

  private shatter(p: Prop, fromX: number, fromY: number): void {
    p.dead = true;
    const s = this.scene,
      { left, right, top, bottom } = p.box;
    const x = (left + right) / 2,
      y = (top + bottom) / 2;
    const push = Math.sign(x - fromX) || 1;
    const force = p.kind.blast ? 330 : 190;
    const frame = p.image.frame;
    const cols = Math.max(2, Math.min(5, Math.round(frame.width / 11))),
      rows = Math.max(2, Math.min(5, Math.round(frame.height / 13)));
    const cw = Math.floor(frame.width / cols),
      ch = Math.floor(frame.height / rows);
    for (let r = 0; r < rows; r++)
      for (let c = 0; c < cols; c++) {
        const key = `${frame.name}#${c},${r}`;
        if (!frame.texture.has(key)) frame.texture.add(key, 0, frame.cutX + c * cw, frame.cutY + r * ch, cw, ch);
        const px = left + (((p.image.flipX ? cols - 1 - c : c) + 0.5) / cols) * (right - left),
          py = top + ((r + 0.5) / rows) * (bottom - top);
        s.blasts.debris.throw({
          key: WORLD_ATLAS_KEY,
          frame: key,
          x: px,
          y: py,
          vx: (px - x) * 3.4 + push * force * (0.2 + Math.random() * 0.5),
          vy: -force * (0.35 + Math.random() * 0.75) - (bottom - py) * 0.8,
          spin: (Math.random() - 0.5) * 11,
          life: 2.4 + Math.random() * 2.2,
          hot: !!p.kind.blast && Math.random() < 0.35,
          size: Math.min(cw, ch) * 0.8,
          depth: 5,
        });
      }
    s.blasts.debris.burst(x, y, 6 + rows, p.kind.chips, force * 1.3, Math.atan2(y - fromY, x - fromX) - 0.5, 2.4);
    s.blasts.puff(x, bottom - 8, 4, (right - left) / 2);
    s.audio.crack(x, y, p.kind.material, 1);
    p.image.destroy();
    if (p.kind.blast) {
      s.spawnExplosion(x, y, p.kind.blast);
      if (p.kind.splash) this.splash(x, y, BLAST[p.kind.blast].radius * 1.15, p.kind.splash);
    }
    if (p.kind.burns) s.blasts.ignite(x, bottom - 3, (right - left) * 0.7, p.kind.burns);
    if (p.kind.loot && Math.random() < p.kind.loot)
      s.spawnPickup(x, y - 10, Math.random() < 0.55 ? 'ammo' : 'fuel');
  }

  private splash(x: number, y: number, radius: number, damage: number): void {
    const s = this.scene;
    s.splash(x, y, radius, damage);
    this.blast(x, y, radius, damage);
    const p = s.player.getAimPoint();
    if (Math.hypot(p.x - x, p.y - y) < radius * 0.8) s.player.takeDamage(DAMAGE.scenery, x);
  }
}
