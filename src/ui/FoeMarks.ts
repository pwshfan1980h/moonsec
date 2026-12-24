import type Phaser from 'phaser';
import type { GameScene } from '../scenes/GameScene';
import { padInput } from '../systems/Controls';
import { ELITES, type EliteKind } from '../entities/elite';
import { pal } from '../render/palette';
import { tc } from './theme';

const SHOWN_MS = 1900;
const BAR = 34;

interface Marked {
  hp?: number;
  maxHp?: number;
  hurtAt?: number;
  isBoss?: boolean;
  elite?: EliteKind;
}

export class FoeMarks {
  private readonly g: Phaser.GameObjects.Graphics;
  private snap = 0;
  private held?: unknown;

  constructor(private readonly scene: GameScene) {
    this.g = scene.add.graphics().setDepth(17);
  }

  update(): void {
    const s = this.scene,
      g = this.g.clear();
    if (s.player.isDead) return;
    for (const obj of [...s.drones.getChildren(), ...s.tanks.getChildren()]) {
      const foe = obj as unknown as Marked;
      const body = obj.body as Phaser.Physics.Arcade.Body;
      if (!obj.active || !body?.enable || foe.isBoss || !foe.maxHp || foe.hp === undefined) continue;
      if (!foe.elite && s.time.now - (foe.hurtAt ?? -Infinity) > SHOWN_MS) continue;
      const x = Math.round((body.center.x - BAR / 2) / 2) * 2,
        y = Math.round((body.top - 18) / 2) * 2;
      const ratio = Math.max(0, foe.hp / foe.maxHp);
      g.fillStyle(tc('well')).fillRect(x - 2, y - 2, BAR + 4, 8);
      g.fillStyle(tc(ratio > 0.5 ? 'warn' : 'danger')).fillRect(x, y, Math.round((BAR * ratio) / 2) * 2, 4);
      if (!foe.elite) continue;
      const top = y - 14 + Math.round(Math.sin(s.time.now / 160)) * 2;
      g.fillStyle(pal(ELITES[foe.elite].tint));
      for (const dx of [-8, 0, 8])
        g.fillTriangle(x + BAR / 2 + dx - 4, top, x + BAR / 2 + dx + 4, top, x + BAR / 2 + dx, top + 8);
    }
    const lock = padInput.lock;
    if (lock !== this.held) {
      this.held = lock;
      this.snap = 1;
    }
    if (!lock) return;
    this.snap *= 0.8;
    const out = 7 + this.snap * 26;
    const w = lock.halfW + out,
      h = lock.halfH + out,
      arm = 8;
    g.lineStyle(2, tc('accent'), 0.95);
    for (const dx of [-1, 1])
      for (const dy of [-1, 1]) {
        const x = lock.x + dx * w,
          y = lock.y + dy * h;
        g.lineBetween(x, y, x - dx * arm, y).lineBetween(x, y, x, y - dy * arm);
      }
  }
}
