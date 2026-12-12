import type Phaser from 'phaser';

export class MechanismAudio {
  private motor: OscillatorNode;
  private rotor: GainNode;
  private noise: AudioBuffer;
  private context: AudioContext;
  private output: AudioNode;
  private speed = 0;
  constructor(manager: Phaser.Sound.WebAudioSoundManager) {
    const context = (this.context = manager.context);
    this.output = manager.destination;
    this.motor = context.createOscillator();
    this.motor.type = 'triangle';
    this.rotor = context.createGain();
    this.rotor.gain.value = 0;
    this.motor.connect(this.rotor).connect(this.output);
    this.motor.start();
    this.noise = context.createBuffer(1, Math.ceil(context.sampleRate * 0.17), context.sampleRate);
    const data = this.noise.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  }
  spin(speed: number) {
    if (this.speed === speed) return;
    const now = this.context.currentTime;
    this.speed = speed;
    this.motor.frequency.setTargetAtTime(48 + speed * 218, now, 0.042);
    this.rotor.gain.setTargetAtTime(0.055 * speed, now, 0.03);
  }
  private transient(frequency: number, end: number, level: number, duration: number, delay = 0) {
    const c = this.context,
      start = c.currentTime + delay;
    const gain = c.createGain();
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.exponentialRampToValueAtTime(level, start + 0.004);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
    gain.connect(this.output);
    if (end === 0) {
      const noise = c.createBufferSource(),
        filter = c.createBiquadFilter();
      noise.buffer = this.noise;
      filter.type = 'bandpass';
      filter.frequency.value = frequency;
      filter.Q.value = 0.8;
      noise.connect(filter).connect(gain);
      noise.start(start, 0, duration);
    } else {
      const tone = c.createOscillator();
      tone.frequency.setValueAtTime(frequency, start);
      tone.frequency.exponentialRampToValueAtTime(end, start + duration * 0.75);
      tone.connect(gain);
      tone.start(start);
      tone.stop(start + duration);
    }
  }
  step(weight: number, deck: boolean) {
    this.transient(110 + weight * 36, 39, 0.24 * weight, 0.29);
    this.transient(deck ? 1900 : 850, 0, 0.25 * weight, 0.14);
    this.transient(deck ? 765 : 345, deck ? 540 : 174, 0.068 * weight, 0.14, 0.046);
    this.transient(3300, 0, 0.09 * weight, 0.12, 0.105);
  }
  round(spin: number) {
    this.transient(176 + 40 * spin, 62, 0.14, 0.091);
    this.transient(2100 + spin * 1200, 0, 0.17, 0.063);
  }
  destroy() {
    this.motor.stop();
    this.rotor.disconnect();
  }
}
