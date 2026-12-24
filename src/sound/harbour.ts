import { createRandom } from '../domain/random.ts';

/** What the ear should know about the scene. */
export interface Heard {
  readonly aboard: boolean;
  readonly knots: number;
  /** Share of the motor in use, 0 to 1. */
  readonly power: number;
  readonly rain: boolean;
  readonly dawn: boolean;
  /** A new look is a city taken apart and built again. */
  readonly look: string;
}

/** Four chords that never hurry, as semitones from D2. The last leads back to the first. */
const CHORDS: readonly (readonly number[])[] = [
  [0, 12, 15, 19, 22, 26],
  [-4, 8, 15, 19, 20, 27],
  [3, 10, 15, 19, 26, 29],
  [-2, 10, 14, 17, 22, 24],
];
const CHORD_SECONDS = 13;
const ROOT = 73.42;
const pitch = (semitones: number): number => ROOT * 2 ** (semitones / 12);

/**
 * The harbour as sound: water on stone, wind, rain, a small motor, slow chords and now and then a ship far away.
 * Everything is made in the page. Nothing is made before the first press.
 */
export class HarbourSound {
  playing = false;
  private voice: Voice | null = null;
  private heard: Heard = { aboard: false, knots: 0, power: 0, rain: false, dawn: false, look: '' };

  play(on: boolean): void {
    if (on && !this.voice) {
      try {
        this.voice = new Voice(new AudioContext());
      } catch {
        return;
      }
    }
    this.playing = on;
    this.voice?.fade(on);
    this.voice?.follow(this.heard);
  }

  set(heard: Heard): void {
    const rebuilt = this.heard.look !== '' && heard.look !== this.heard.look;
    this.heard = heard;
    if (!this.playing) return;
    this.voice?.follow(heard);
    if (rebuilt) this.voice?.rebuild();
  }
}

class Voice {
  private readonly context: AudioContext;
  private readonly master: GainNode;
  private readonly far: AudioNode;
  private readonly noise: AudioBuffer;
  private readonly random = createRandom(0xd1ff);
  private readonly levels: Record<'wash' | 'rain' | 'wind' | 'motor' | 'music', GainNode>;
  private readonly motor: { readonly tones: readonly [OscillatorNode, number][]; readonly tone: BiquadFilterNode; readonly beat: OscillatorNode };
  private readonly warmth: BiquadFilterNode;
  private on = false;
  private bar = 0;
  private nextChord = 0;
  private nextBell = 0;
  private nextHorn = 0;

  constructor(context: AudioContext) {
    this.context = context;
    const { currentTime: now } = context;
    this.master = context.createGain();
    this.master.gain.value = 0;
    const limit = context.createDynamicsCompressor();
    this.master.connect(limit).connect(context.destination);
    this.noise = this.makeNoise();
    this.far = this.makeRoom();

    this.water(330, 0.9, 0.085, [0.11, 0.17]);
    this.water(820, 1.4, 0.03, [0.19, 0.31]);
    this.levels = {
      wash: this.bed('bandpass', 620, 0.6),
      rain: this.bed('highpass', 1900, 0.3),
      wind: this.bed('lowpass', 210, 0.5),
      motor: this.level(),
      music: this.level(),
    };

    const tone = context.createBiquadFilter();
    tone.type = 'lowpass';
    tone.Q.value = 1.1;
    const pulse = context.createGain();
    pulse.gain.value = 0.7;
    const beat = context.createOscillator();
    const depth = context.createGain();
    depth.gain.value = 0.3;
    beat.connect(depth).connect(pulse.gain);
    beat.start();
    const tones = ([['sawtooth', 1], ['sawtooth', 1.007], ['triangle', 0.5]] as const).map(([type, share]): [OscillatorNode, number] => {
      const oscillator = context.createOscillator();
      oscillator.type = type;
      oscillator.connect(tone);
      oscillator.start();
      return [oscillator, share];
    });
    tone.connect(pulse).connect(this.levels.motor);
    this.motor = { tones, tone, beat };

    this.warmth = context.createBiquadFilter();
    this.warmth.type = 'lowpass';
    this.warmth.frequency.value = 760;
    this.warmth.connect(this.levels.music);
    const send = context.createGain();
    send.gain.value = 0.7;
    this.levels.music.connect(send).connect(this.far);

    this.nextChord = now + 0.2;
    this.nextBell = now + 5;
    this.nextHorn = now + 24;
    setInterval(() => this.compose(), 500);
    document.addEventListener('visibilitychange', () => this.rest());
  }

  fade(on: boolean): void {
    this.on = on;
    this.rest();
    this.master.gain.setTargetAtTime(on ? 0.9 : 0, this.context.currentTime, on ? 0.9 : 0.25);
  }

  follow({ aboard, knots, power, rain, dawn }: Heard): void {
    const { currentTime: now } = this.context;
    const ease = (param: AudioParam, value: number, seconds = 0.5) => param.setTargetAtTime(value, now, seconds);
    const way = Math.min(1, knots / 27);
    const pitch1 = 31 + power * 15 + way * 21;
    for (const [oscillator, share] of this.motor.tones) ease(oscillator.frequency, pitch1 * share, 0.35);
    ease(this.motor.beat.frequency, pitch1 / 4, 0.35);
    ease(this.motor.tone.frequency, 120 + power * 210 + way * 130);
    ease(this.levels.motor.gain, aboard ? 0.028 + power * 0.075 : 0, 0.4);
    ease(this.levels.wash.gain, aboard ? way ** 1.4 * 0.26 : 0, 0.6);
    ease(this.levels.rain.gain, rain ? 0.05 : 0, 1.6);
    ease(this.levels.wind.gain, rain ? 0.3 : 0.13, 1.6);
    ease(this.levels.music.gain, 0.5, 2);
    ease(this.warmth.frequency, dawn ? 1250 : rain ? 620 : 800, 3);
  }

  /** The ground goes, blocks fall into place near and then farther and farther away. */
  rebuild(): void {
    const { context } = this;
    const at = context.currentTime + 0.25;
    const ground = context.createOscillator();
    const weight = context.createGain();
    ground.frequency.setValueAtTime(92, at);
    ground.frequency.exponentialRampToValueAtTime(29, at + 2.6);
    weight.gain.setValueAtTime(0, at);
    weight.gain.linearRampToValueAtTime(0.42, at + 0.06);
    weight.gain.exponentialRampToValueAtTime(0.0001, at + 3.4);
    ground.connect(weight).connect(this.master);
    ground.start(at);
    ground.stop(at + 3.5);

    for (let i = 0; i < 64; i++) {
      const share = i / 64;
      const when = at + 0.12 + share ** 1.25 * 4.6 + this.random() * 0.07;
      const block = this.context.createBufferSource();
      block.buffer = this.noise;
      const body = this.filter('bandpass', 190 + this.random() ** 2 * 1500, 5);
      const gain = context.createGain();
      const place = context.createStereoPanner();
      place.pan.value = (this.random() * 2 - 1) * (0.25 + share * 0.7);
      gain.gain.setValueAtTime(0.55 * (1 - share) ** 1.3 + 0.03, when);
      gain.gain.exponentialRampToValueAtTime(0.0001, when + 0.16);
      block.connect(body).connect(gain).connect(place);
      place.connect(this.master);
      if (i % 3 === 0) place.connect(this.far);
      block.start(when, this.random() * 5);
      block.stop(when + 0.2);
    }
  }

  /** A hidden tab is silent. */
  private rest(): void {
    if (this.on && !document.hidden) void this.context.resume();
    else setTimeout(() => (!this.on || document.hidden) && void this.context.suspend(), document.hidden ? 0 : 900);
  }

  private compose(): void {
    const { currentTime: now, state } = this.context;
    if (state !== 'running') return;
    if (now > this.nextChord - 1) {
      this.chord(CHORDS[this.bar % CHORDS.length] ?? [], this.nextChord);
      this.bar++;
      this.nextChord += CHORD_SECONDS;
    }
    if (now > this.nextBell) {
      const chord = CHORDS[Math.max(0, this.bar - 1) % CHORDS.length] ?? [];
      const note = chord[2 + Math.floor(this.random() * (chord.length - 2))] ?? 15;
      this.bell(pitch(note + (this.random() < 0.6 ? 12 : 24)), now + 0.05);
      // Two notes that belong together, then a long breath.
      this.nextBell = now + (this.random() < 0.42 ? 0.45 + this.random() * 0.5 : 3 + this.random() * 6);
    }
    if (now > this.nextHorn) {
      this.horn(now);
      this.nextHorn = now + 55 + this.random() * 60;
    }
  }

  private chord(notes: readonly number[], at: number): void {
    const { context } = this;
    notes.forEach((note, i) => {
      const gain = context.createGain();
      gain.gain.setValueAtTime(0, at);
      gain.gain.linearRampToValueAtTime(i === 0 ? 0.13 : 0.062, at + 4 + i * 0.5);
      gain.gain.setValueAtTime(i === 0 ? 0.13 : 0.062, at + CHORD_SECONDS - 3);
      gain.gain.linearRampToValueAtTime(0, at + CHORD_SECONDS + 4);
      const place = context.createStereoPanner();
      place.pan.value = (i / Math.max(1, notes.length - 1) - 0.5) * 1.1;
      gain.connect(place).connect(this.warmth);
      for (const detune of [-6, 5]) {
        const oscillator = context.createOscillator();
        oscillator.type = i === 0 ? 'sine' : 'triangle';
        oscillator.frequency.value = pitch(note);
        oscillator.detune.value = detune;
        oscillator.connect(gain);
        oscillator.start(at);
        oscillator.stop(at + CHORD_SECONDS + 4.2);
      }
    });
  }

  private bell(frequency: number, at: number): void {
    const { context } = this;
    const place = context.createStereoPanner();
    place.pan.value = this.random() * 1.4 - 0.7;
    place.connect(this.levels.music);
    for (const [share, loud, seconds] of [[1, 0.085, 3.4], [2.001, 0.026, 1.7], [5.02, 0.008, 0.5]] as const) {
      const oscillator = context.createOscillator();
      const gain = context.createGain();
      oscillator.frequency.value = frequency * share;
      gain.gain.setValueAtTime(0, at);
      gain.gain.linearRampToValueAtTime(loud, at + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.0001, at + seconds);
      oscillator.connect(gain).connect(place);
      oscillator.start(at);
      oscillator.stop(at + seconds + 0.1);
    }
  }

  /** A ship behind the headland, heard mostly as echo. */
  private horn(at: number): void {
    const { context } = this;
    const tone = context.createBiquadFilter();
    tone.type = 'lowpass';
    tone.frequency.value = 260;
    const gain = context.createGain();
    gain.gain.setValueAtTime(0, at);
    gain.gain.linearRampToValueAtTime(0.13, at + 0.5);
    gain.gain.setValueAtTime(0.13, at + 2.6);
    gain.gain.linearRampToValueAtTime(0, at + 3.6);
    tone.connect(gain).connect(this.far);
    for (const frequency of [73.4, 110, 110.6]) {
      const oscillator = context.createOscillator();
      oscillator.type = 'sawtooth';
      oscillator.frequency.value = frequency;
      oscillator.connect(tone);
      oscillator.start(at);
      oscillator.stop(at + 3.7);
    }
  }

  private level(): GainNode {
    const gain = this.context.createGain();
    gain.gain.value = 0;
    gain.connect(this.master);
    return gain;
  }

  private bed(type: BiquadFilterType, frequency: number, q: number): GainNode {
    const gain = this.level();
    this.source().connect(this.filter(type, frequency, q)).connect(gain);
    return gain;
  }

  /** Water that comes and goes: noise whose loudness is moved by two slow waves. */
  private water(frequency: number, q: number, loud: number, paces: readonly number[]): void {
    const { context } = this;
    const gain = context.createGain();
    gain.gain.value = loud;
    for (const pace of paces) {
      const slow = context.createOscillator();
      const depth = context.createGain();
      slow.frequency.value = pace;
      depth.gain.value = loud * 0.45;
      slow.connect(depth).connect(gain.gain);
      slow.start();
    }
    this.source().connect(this.filter('bandpass', frequency, q)).connect(gain).connect(this.master);
  }

  private filter(type: BiquadFilterType, frequency: number, q: number): BiquadFilterNode {
    const filter = this.context.createBiquadFilter();
    filter.type = type;
    filter.frequency.value = frequency;
    filter.Q.value = q;
    return filter;
  }

  private source(): AudioBufferSourceNode {
    const source = this.context.createBufferSource();
    source.buffer = this.noise;
    source.loop = true;
    source.start(0, this.random() * 4);
    return source;
  }

  private makeNoise(): AudioBuffer {
    const { context } = this;
    const buffer = context.createBuffer(2, context.sampleRate * 6, context.sampleRate);
    for (let channel = 0; channel < 2; channel++) {
      const data = buffer.getChannelData(channel);
      let low = 0;
      for (let i = 0; i < data.length; i++) {
        const white = this.random() * 2 - 1;
        low = low * 0.985 + white * 0.015;
        data[i] = white * 0.35 + low * 4;
      }
    }
    return buffer;
  }

  /** The echo of a wide harbour, made from noise that dies away. */
  private makeRoom(): AudioNode {
    const { context } = this;
    const seconds = 5;
    const buffer = context.createBuffer(2, context.sampleRate * seconds, context.sampleRate);
    for (let channel = 0; channel < 2; channel++) {
      const data = buffer.getChannelData(channel);
      let smooth = 0;
      for (let i = 0; i < data.length; i++) {
        const t = i / data.length;
        // High tones die first.
        smooth += (this.random() * 2 - 1 - smooth) * (0.5 - t * 0.42);
        data[i] = smooth * (1 - t) ** 3.4;
      }
    }
    const room = context.createConvolver();
    room.buffer = buffer;
    const gain = context.createGain();
    gain.gain.value = 0.8;
    room.connect(gain).connect(this.master);
    return room;
  }
}
