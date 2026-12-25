import type { Band, Heard } from './band.ts';
import { Desk } from './desk.ts';
import { North } from './north.ts';
import { South } from './south.ts';

/** The harbour as sound: water on stone, wind, rain, a small motor, and the band of the place. Everything is made in the page. */
export class Voice {
  private readonly desk: Desk;
  private readonly levels: Record<'wash' | 'rain' | 'wind' | 'motor', GainNode>;
  private readonly motor: { readonly tones: readonly [OscillatorNode, number][]; readonly tone: BiquadFilterNode; readonly beat: OscillatorNode };
  private readonly north: Band;
  private south: Band | null = null;
  private band: Band;
  private on = false;

  constructor(context: AudioContext) {
    this.desk = new Desk(context);
    this.water(330, 0.9, 0.085, [0.11, 0.17]);
    this.water(820, 1.4, 0.03, [0.19, 0.31]);
    this.levels = {
      wash: this.bed('bandpass', 620, 0.6),
      rain: this.bed('highpass', 1900, 0.3),
      wind: this.bed('lowpass', 210, 0.5),
      motor: this.desk.level(),
    };
    this.motor = this.engine();
    this.north = new North(this.desk);
    this.band = this.north;
    setInterval(() => context.state === 'running' && this.band.compose(context.currentTime), 500);
    document.addEventListener('visibilitychange', () => this.rest());
  }

  fade(on: boolean): void {
    this.on = on;
    this.rest();
    this.desk.out.gain.setTargetAtTime(on ? 0.9 : 0, this.desk.context.currentTime, on ? 0.9 : 0.25);
  }

  follow(heard: Heard): void {
    const { aboard, knots, power, rain, look } = heard;
    const { currentTime: now } = this.desk.context;
    const ease = (param: AudioParam, value: number, seconds = 0.5) => param.setTargetAtTime(value, now, seconds);
    const way = Math.min(1, knots / 27);
    const pitch = 31 + power * 15 + way * 21;
    for (const [oscillator, share] of this.motor.tones) ease(oscillator.frequency, pitch * share, 0.35);
    ease(this.motor.beat.frequency, pitch / 4, 0.35);
    ease(this.motor.tone.frequency, 120 + power * 210 + way * 130);
    ease(this.levels.motor.gain, aboard ? 0.028 + power * 0.075 : 0, 0.4);
    ease(this.levels.wash.gain, aboard ? way ** 1.4 * 0.26 : 0, 0.6);
    ease(this.levels.rain.gain, rain ? 0.05 : 0, 1.6);
    ease(this.levels.wind.gain, rain ? 0.3 : 0.13, 1.6);
    const south = look === 'sicily';
    if (south) this.south ??= new South(this.desk);
    this.band = (south ? this.south : null) ?? this.north;
    this.north.follow(heard, !south);
    this.south?.follow(heard, south);
  }

  /** The ground goes, blocks fall into place near and then farther and farther away. */
  rebuild(): void {
    const { desk } = this;
    const { context, random } = desk;
    const at = context.currentTime + 0.25;
    const weight = desk.level();
    weight.gain.setValueAtTime(0, at);
    weight.gain.linearRampToValueAtTime(0.42, at + 0.06);
    weight.gain.exponentialRampToValueAtTime(0.0001, at + 3.4);
    const ground = desk.tone('sine', 92, weight, at, 3.5);
    ground.frequency.setValueAtTime(92, at);
    ground.frequency.exponentialRampToValueAtTime(29, at + 2.6);

    for (let i = 0; i < 64; i++) {
      const share = i / 64;
      const when = at + 0.12 + share ** 1.25 * 4.6 + random() * 0.07;
      const block = context.createBufferSource();
      block.buffer = desk.noise;
      const body = desk.filter('bandpass', 190 + random() ** 2 * 1500, 5);
      const place = desk.place((random() * 2 - 1) * (0.25 + share * 0.7), desk.out);
      const gain = desk.level(place);
      gain.gain.setValueAtTime(0.55 * (1 - share) ** 1.3 + 0.03, when);
      gain.gain.exponentialRampToValueAtTime(0.0001, when + 0.16);
      block.connect(body).connect(gain);
      if (i % 3 === 0) place.connect(desk.far);
      block.start(when, random() * 5);
      block.stop(when + 0.2);
    }
  }

  /** A hidden tab is silent. */
  private rest(): void {
    const { context } = this.desk;
    if (this.on && !document.hidden) void context.resume();
    else setTimeout(() => (!this.on || document.hidden) && void context.suspend(), document.hidden ? 0 : 900);
  }

  private bed(type: BiquadFilterType, frequency: number, q: number): GainNode {
    const gain = this.desk.level();
    this.desk.loop(this.desk.noise).connect(this.desk.filter(type, frequency, q)).connect(gain);
    return gain;
  }

  /** Water that comes and goes: noise whose loudness is moved by two slow waves. */
  private water(frequency: number, q: number, loud: number, paces: readonly number[]): void {
    const { context } = this.desk;
    const gain = this.desk.level();
    gain.gain.value = loud;
    for (const pace of paces) {
      const depth = this.desk.level(gain.gain);
      depth.gain.value = loud * 0.45;
      this.desk.tone('sine', pace, depth, context.currentTime);
    }
    this.desk.loop(this.desk.noise).connect(this.desk.filter('bandpass', frequency, q)).connect(gain);
  }

  private engine(): Voice['motor'] {
    const { desk } = this;
    const { currentTime: now } = desk.context;
    const tone = desk.filter('lowpass', 350, 1.1);
    const pulse = desk.level(this.levels.motor);
    pulse.gain.value = 0.7;
    const depth = desk.level(pulse.gain);
    depth.gain.value = 0.3;
    const beat = desk.tone('sine', 8, depth, now);
    const tones = ([['sawtooth', 1], ['sawtooth', 1.007], ['triangle', 0.5]] as const).map(([type, share]): [OscillatorNode, number] => [desk.tone(type, 31, tone, now), share]);
    tone.connect(pulse);
    return { tones, tone, beat };
  }
}
