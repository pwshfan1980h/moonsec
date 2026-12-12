export function segmentRects(
  w: number,
  segments: number,
  t: number,
  gap = 2,
  unit = 2,
): { x: number; w: number }[] {
  const n = Math.max(1, Math.floor(segments));
  const cell = (w - gap * (n - 1)) / n;
  const lit = Math.max(0, Math.min(1, t)) * n;
  const out: { x: number; w: number }[] = [];
  for (let i = 0; i < n && i < lit; i++) {
    const x0 = Math.round((i * (cell + gap)) / unit) * unit;
    const full = Math.round(((i + 1) * (cell + gap) - gap) / unit) * unit - x0;
    const part = Math.min(1, lit - i);
    const fw = part >= 1 ? full : Math.floor((full * part) / unit) * unit;
    if (fw > 0) out.push({ x: x0, w: fw });
  }
  return out;
}

export function litTicks(progress: number, n: number): number {
  if (progress >= 1) return n;
  return Math.max(0, Math.min(n - 1, Math.floor(progress * n)));
}

export function ringTicks(n: number, radius: number, unit = 2): { x: number; y: number }[] {
  const out: { x: number; y: number }[] = [];
  for (let i = 0; i < n; i++) {
    const a = -Math.PI / 2 + (i / n) * Math.PI * 2;
    out.push({
      x: Math.round((Math.cos(a) * radius) / unit) * unit,
      y: Math.round((Math.sin(a) * radius) / unit) * unit,
    });
  }
  return out;
}

export type ButtonState = 'idle' | 'hover' | 'down' | 'disabled';

export interface ButtonVisual {
  panel: 'button' | 'button-hot' | 'button-down' | 'button-off';
  ink: 'ink' | 'accent' | 'inkFaint' | 'well';

  dy: number;
}

export function buttonVisual(state: ButtonState, focused: boolean): ButtonVisual {
  if (state === 'disabled') return { panel: 'button-off', ink: 'inkFaint', dy: 0 };
  if (state === 'down') return { panel: 'button-down', ink: 'ink', dy: 2 };
  if (state === 'hover' || focused) return { panel: 'button-hot', ink: 'ink', dy: 0 };
  return { panel: 'button', ink: 'accent', dy: 0 };
}

export class MenuFocus {
  index = 0;
  constructor(private readonly enabled: () => readonly boolean[]) {
    this.index = this.first();
  }

  private first(): number {
    const e = this.enabled();
    const i = e.indexOf(true);
    return i < 0 ? 0 : i;
  }

  move(dir: 1 | -1): number {
    const e = this.enabled();
    if (!e.some(Boolean)) return this.index;
    let i = this.index;
    for (let k = 0; k < e.length; k++) {
      i = (i + dir + e.length) % e.length;
      if (e[i]) break;
    }
    this.index = i;
    return i;
  }

  set(i: number): void {
    if (this.enabled()[i]) this.index = i;
  }
}

export function pad(n: number, width: number): string {
  return String(Math.max(0, Math.floor(n))).padStart(width, '0');
}
