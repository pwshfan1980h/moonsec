import { beforeEach, describe, expect, it, vi } from 'vitest';
import { MIX_STEPS, mixLevel, mixStep, nudgeMix, onMixChange, parseMix, shakeCamera } from '../systems/mix';

const store = new Map<string, string>();
vi.stubGlobal('localStorage', {
  getItem: (k: string) => store.get(k) ?? null,
  setItem: (k: string, v: string) => void store.set(k, v),
});

const fill = (channel: 'music' | 'shake', step: number) => nudgeMix(channel, step - mixStep(channel));

describe('sound and shake settings', () => {
  beforeEach(() => {
    fill('music', MIX_STEPS);
    fill('shake', MIX_STEPS);
  });

  it('starts at full and survives damaged or out-of-range saves', () => {
    expect(parseMix(null).music).toBe(MIX_STEPS);
    expect(parseMix('{nope').shake).toBe(MIX_STEPS);
    expect(parseMix('null').voice).toBe(MIX_STEPS);
    expect(parseMix('{"music":-4,"effects":99,"voice":"loud","shake":3.4}')).toEqual({
      music: 0,
      effects: MIX_STEPS,
      voice: MIX_STEPS,
      shake: 3,
    });
  });

  it('saves each step, tells listeners, and stops at both ends', () => {
    const heard = vi.fn();
    const off = onMixChange(heard);
    expect(nudgeMix('music', 1)).toBe(false);
    expect(nudgeMix('music', -1)).toBe(true);
    expect(heard).toHaveBeenCalledTimes(1);
    expect(parseMix(store.get('moonsec.mix')).music).toBe(MIX_STEPS - 1);
    fill('music', 0);
    expect(mixLevel('music')).toBe(0);
    off();
  });

  it('scales screen shake and leaves the camera alone at zero', () => {
    const camera = { shake: vi.fn() };
    fill('shake', 5);
    shakeCamera(camera, 100, 0.02);
    expect(camera.shake).toHaveBeenLastCalledWith(100, 0.01, false);
    fill('shake', 0);
    shakeCamera(camera, 100, 0.02);
    expect(camera.shake).toHaveBeenCalledTimes(1);
  });
});
