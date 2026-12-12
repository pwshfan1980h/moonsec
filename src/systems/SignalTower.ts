import type { GameScene } from '../scenes/GameScene';
import type { Route } from './Breach';
import { TideFoe } from '../entities/foes/tide';
import { placeProp } from '../world/worldTextures';

const signals: Record<number, [string, string]> = {
  1: ['DIVERT FREIGHT', 'RELEASE BRAKES'],
  3: ['GROUND THE SPIRE', 'VENT THE VORTEX'],
  4: ['COOL THE PYLON', 'EXPOSE THE NEXUS'],
};
export class SignalTower {
  route?: Route;
  private initialized = false;
  private cleared = false;
  private guards = new Set<TideFoe>();
  private x: number;
  private y: number;
  constructor(
    private game: GameScene,
    private stage: number,
  ) {
    const node = game.currentNode;
    const platform = game.levelTemplate.fixedPlatforms[stage];
    this.x = node === 4 ? (stage === 1 ? 1264 : 2560) : (platform.col + platform.width / 2) * 32;
    this.y = game.relief?.height(this.x) ?? (node === 4 ? 960 : platform.row * 32);
    placeProp(game, 'relay', this.x, this.y, 5.9);
  }
  update() {
    const s = this.game,
      p = s.player;
    const dock = p.pilot.dock;
    if (p.pilot.rescue) {
      s.sequence.state = undefined;
      return false;
    }
    if (this.cleared) {
      if (!dock) return true;
      this.route = { x: dock.x, y: dock.y - 64, text: p.pilot.canBoard ? 'X  BOARD HARROW' : 'RETURN TO HARROW' };
      return false;
    }
    const distance = Math.hypot(this.x - p.x, this.y - p.y);
    const objective = signals[s.currentNode][this.stage - 1];
    this.route = {
      x: this.x,
      y: this.y - 110,
      text:
        distance > 400
          ? objective
          : !dock
            ? 'X  DEPLOY PILOT'
            : distance < 112
              ? 'A  ' + objective
              : 'JET TO THE SIGNAL TOWER',
    };
    if (dock && distance < 510 && !this.initialized) {
      this.initialized = true;
      const spawn = (offset: number, kind: 'eye' | 'guard') => {
        const foe = new TideFoe(s, this.x + offset, this.y - (kind === 'guard' ? 20 : 178), kind, (f) => {
          this.guards.delete(f);
          s.events.emit('hostileKilled');
        });
        this.guards.add(foe);
      };
      spawn(95, this.stage === 1 ? 'guard' : 'eye');
      if (s.currentNode >= 3) spawn(-90, 'eye');
    }
    const guard = this.guards.values().next().value;
    if (guard) {
      this.route = { x: guard.x, y: guard.y, text: 'DESTROY THE TOWER GUARD' };
      return false;
    }
    if (s.sequence.tick(!!dock && distance < 112, this.stage - 1)) {
      this.cleared = true;
      s.audio.play('relay-online');
      p.heal(20);
      p.refillRapidAmmo(60);
    }
    return false;
  }
}
