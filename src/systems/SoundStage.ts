import type Phaser from 'phaser';
import type { MusicTheme } from '../data/levelConfigs';
import { mixLevel, onMixChange } from './mix';
import { ROOMS } from './soundField';

interface Buses {
  effects: GainNode;
  voice: GainNode;
}

const stages = new WeakMap<Phaser.Sound.BaseSoundManager, Buses>();

export function setStage(sound: Phaser.Sound.BaseSoundManager): Buses | undefined {
  const known = stages.get(sound);
  if (known) return known;
  const manager = sound as Phaser.Sound.WebAudioSoundManager;
  if (!manager?.context || !manager.masterMuteNode || !manager.masterVolumeNode) return undefined;
  const c = manager.context;
  const limiter = c.createDynamicsCompressor();
  limiter.threshold.value = -9;
  limiter.knee.value = 8;
  limiter.ratio.value = 9;
  limiter.attack.value = 0.002;
  limiter.release.value = 0.16;
  manager.masterVolumeNode.disconnect();
  manager.masterVolumeNode.connect(limiter);
  limiter.connect(c.destination);
  const buses: Buses = { effects: c.createGain(), voice: c.createGain() };
  buses.effects.connect(manager.masterMuteNode);
  buses.voice.connect(manager.masterMuteNode);
  manager.destination = buses.effects;
  const apply = () => {
    buses.effects.gain.setTargetAtTime(mixLevel('effects'), c.currentTime, 0.02);
    buses.voice.gain.setTargetAtTime(mixLevel('voice'), c.currentTime, 0.02);
  };
  buses.effects.gain.value = mixLevel('effects');
  buses.voice.gain.value = mixLevel('voice');
  onMixChange(apply);
  stages.set(sound, buses);
  return buses;
}

export function toVoiceBus(sound: Phaser.Sound.BaseSound): void {
  const voice = sound.manager && stages.get(sound.manager)?.voice;
  const out = (sound as Phaser.Sound.WebAudioSound).pannerNode;
  if (!voice || !out) return;
  out.disconnect();
  out.connect(voice);
}

export function createRoom(context: BaseAudioContext, output: AudioNode, theme: MusicTheme): GainNode {
  const { seconds, wet, tone } = ROOMS[theme];
  const length = Math.ceil(context.sampleRate * seconds);
  const impulse = context.createBuffer(2, length, context.sampleRate);
  for (let ch = 0; ch < 2; ch++) {
    const data = impulse.getChannelData(ch);
    for (let i = 0; i < length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / length) ** 3.2;
  }
  const input = context.createGain();
  input.gain.value = wet;
  const filter = context.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.value = tone;
  const reverb = context.createConvolver();
  reverb.buffer = impulse;
  input.connect(filter).connect(reverb).connect(output);
  return input;
}
