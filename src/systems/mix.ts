const KEY = 'moonsec.mix';
export const MIX_STEPS = 10;

export type MixChannel = 'music' | 'effects' | 'voice' | 'shake';
export type Mix = Record<MixChannel, number>;

const FULL: Mix = { music: MIX_STEPS, effects: MIX_STEPS, voice: MIX_STEPS, shake: MIX_STEPS };

export function parseMix(json: string | null | undefined): Mix {
  const mix = { ...FULL };
  if (!json) return mix;
  try {
    const raw = JSON.parse(json) as Partial<Mix>;
    for (const k of Object.keys(FULL) as MixChannel[]) {
      const v = raw?.[k];
      if (typeof v === 'number' && Number.isFinite(v)) mix[k] = Math.max(0, Math.min(MIX_STEPS, Math.round(v)));
    }
  } catch {}
  return mix;
}

let current: Mix | undefined;
const listeners = new Set<() => void>();

function mix(): Mix {
  if (current) return current;
  let json: string | null = null;
  try {
    json = globalThis.localStorage?.getItem(KEY) ?? null;
  } catch {}
  current = parseMix(json);
  return current;
}

export const mixStep = (channel: MixChannel): number => mix()[channel];

export function mixLevel(channel: MixChannel): number {
  const t = mixStep(channel) / MIX_STEPS;
  return channel === 'shake' ? t : t ** 1.6;
}

export function nudgeMix(channel: MixChannel, by: number): boolean {
  const before = mixStep(channel);
  const next = Math.max(0, Math.min(MIX_STEPS, before + by));
  if (next === before) return false;
  current = { ...mix(), [channel]: next };
  try {
    globalThis.localStorage?.setItem(KEY, JSON.stringify(current));
  } catch {}
  for (const fn of listeners) fn();
  return true;
}

export function onMixChange(fn: () => void): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

export function shakeCamera(
  camera: { shake(ms: number, power: number, force?: boolean): unknown },
  ms: number,
  power: number,
  force = false,
): void {
  const scale = mixLevel('shake');
  if (scale > 0) camera.shake(ms, power * scale, force);
}
