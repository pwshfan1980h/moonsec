import { BUTTON, padInput } from './Controls';
import type { GameScene } from '../scenes/GameScene';

export type Step = 12 | 13 | 14 | 15;
const codes: Step[][] = [
  [12, 15, 13],
  [14, 12, 15],
  [13, 14, 12, 15],
  [15, 13, 15, 12],
  [12, 14, 13, 15, 12],
  [14, 13, 15, 12, 14],
  [13, 12, 14, 15, 13, 14],
  [15, 13, 12, 15, 14, 12],
];

export function sequenceFor(world: number, station: number) {
  const first = Math.min(6, world + station);
  return codes.slice(first, first + (world >= 3 || (world === 2 && station > 0) ? 2 : 1));
}

export function enterStep(rows: Step[][], row: number, index: number, button: Step) {
  const error = rows[row][index] !== button;
  const advance = !error && index + 1 === rows[row].length;
  return { row: advance ? row + 1 : row, index: error || advance ? 0 : index + 1, error };
}

export class Sequence {
  state?: { rows: Step[][]; row: number; index: number; failUntil: number };
  constructor(private game: GameScene) {}
  tick(near: boolean, station: number) {
    if (!near) {
      this.state = undefined;
      return false;
    }
    if (!this.state) {
      if (padInput.pressed(BUTTON.confirm)) {
        this.state = { rows: sequenceFor(this.game.currentNode, station), row: 0, index: 0, failUntil: 0 };
        this.game.audio.play('ui-confirm');
      }
      return false;
    }
    const { rows, row, index } = this.state;
    const button = padInput.direction;
    if (!button) return false;
    const next = enterStep(rows, row, index, button);
    if (next.error) padInput.rumble(0.25, 95);
    this.game.audio.playAt(next.error ? 'eject' : 'ui-nav', {
      volume: 0.55,
      rate: next.error ? 0.68 : 1 + index * 0.12,
    });
    if (next.row === rows.length) {
      this.state = undefined;
      return true;
    }
    this.state = { rows, row: next.row, index: next.index, failUntil: next.error ? this.game.time.now + 330 : 0 };
    return false;
  }
}
