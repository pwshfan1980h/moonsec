export interface DevParams {
  level?: number;
  seed?: number;

  freeze?: number;
  gfx?: string;
  boss: boolean;
  encounter?: number;
  rigtest?: string;
  perf: boolean;

  ui?: string;

  armor?: number;

  noGuide: boolean;
}

function int(v: string | null): number | undefined {
  if (v === null || v.trim() === '') return undefined;
  const n = Number(v);
  return Number.isFinite(n) ? Math.trunc(n) : undefined;
}

function str(v: string | null): string | undefined {
  return v === null || v === '' ? undefined : v;
}

function flag(q: URLSearchParams, key: string): boolean {
  const v = q.get(key);
  return v !== null && v !== '0' && v !== 'false';
}

export function parseDevParams(search: string): DevParams {
  const q = new URLSearchParams(search);
  return {
    level: int(q.get('level')),
    seed: int(q.get('seed')),
    freeze: int(q.get('freeze')),
    gfx: str(q.get('gfx')),
    boss: q.get('boss') === '1',
    encounter: int(q.get('encounter')),
    rigtest: str(q.get('rigtest')),
    perf: flag(q, 'perf'),
    ui: str(q.get('ui')),
    armor: int(q.get('armor')),
    noGuide: flag(q, 'noguide') || q.has('freeze') || q.has('perf'),
  };
}

const EMPTY: DevParams = { boss: false, perf: false, noGuide: false };

export function devParams(): DevParams {
  if (!import.meta.env.DEV || typeof window === 'undefined') return EMPTY;
  return parseDevParams(window.location.search);
}
