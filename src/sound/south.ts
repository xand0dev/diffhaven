import { pitch, type Band, type Heard } from './band.ts';
import type { Desk } from './desk.ts';
import { BAR, SICILIANA, type Bar } from './siciliana.ts';

/** Seconds of a bar. The dance does not hurry in this heat. */
const BAR_SECONDS = 3.5;
/** The parts of a bell and how long they ring: hum, prime, the small third by which one knows a bell, fifth, octave and what lies above. */
const BRONZE = [[0.5, 0.34, 8], [1, 0.42, 5.5], [1.183, 0.4, 4.2], [1.506, 0.14, 2.8], [2, 0.62, 2.6], [2.52, 0.14, 1.7], [2.67, 0.16, 1.4], [3.01, 0.13, 1], [4.17, 0.09, 0.6]] as const;

/** The sound of a string and the pace at which it is in tune. */
interface Plucked {
  readonly sound: AudioBuffer;
  readonly pace: number;
}

/** Day in the south: cicadas in the pines, gulls, a church on the other shore, and two people who play on a terrace. */
export class South implements Band {
  private readonly desk: Desk;
  private readonly music: GainNode;
  private readonly air: GainNode;
  private readonly cicadas: GainNode;
  private readonly crickets: GainNode;
  private readonly terrace: BiquadFilterNode;
  private readonly strings = new Map<string, Plucked>();
  private bar = 0;
  private nextBar: number;
  private nextGull: number;
  private nextChurch: number;

  constructor(desk: Desk) {
    this.desk = desk;
    const { context } = desk;
    this.air = desk.level();
    this.music = desk.level();
    // A few houses away the edge of a string is gone and the walls answer.
    this.terrace = desk.filter('lowpass', 3400, 0.4);
    this.terrace.connect(this.music);
    const send = context.createGain();
    send.gain.value = 0.55;
    this.music.connect(send).connect(desk.far);
    this.cicadas = desk.level(this.air);
    this.crickets = desk.level(this.air);
    const rasp = this.rasp();
    for (const [pan, pace, breath] of [[-0.75, 0.95, 0.043], [0.2, 1, 0.061], [0.85, 1.06, 0.037]] as const) this.tree(rasp, pan, pace, breath, this.cicadas);
    const chirp = this.chirp();
    for (const [pan, pace, breath] of [[-0.5, 1, 0.05], [0.65, 1.045, 0.071]] as const) this.tree(chirp, pan, pace, breath, this.crickets);
    const { currentTime: now } = context;
    this.nextBar = now + 1.5;
    this.nextGull = now + 4;
    this.nextChurch = now + 21;
  }

  follow({ rain, dawn, aboard, knots }: Heard, here: boolean): void {
    const { currentTime: now } = this.desk.context;
    const ease = ({ gain }: GainNode, value: number, seconds: number) => gain.setTargetAtTime(value, now, seconds);
    // At speed there is only wind and water.
    const away = aboard ? 1 - 0.65 * Math.min(1, knots / 27) : 1;
    ease(this.air, here ? away : 0, here ? 1.6 : 0.8);
    ease(this.music, here ? (rain ? 0.7 : 1) * (0.55 + 0.45 * away) : 0, here ? 1.5 : 1);
    // They sing by the heat of the day, stop in the rain and leave the evening to others.
    ease(this.cicadas, rain ? 0 : dawn ? 0.2 : 1.7, 2.4);
    ease(this.crickets, dawn && !rain ? 1.4 : 0, 2.4);
  }

  compose(now: number): void {
    const { random } = this.desk;
    if (now > this.nextBar - 1) {
      this.nextBar = Math.max(this.nextBar, now + 0.1);
      const bar = SICILIANA[this.bar % SICILIANA.length];
      if (bar) this.play(bar, this.nextBar);
      this.bar++;
      this.nextBar += BAR_SECONDS;
    }
    if (now > this.nextGull) {
      this.gull(now + 0.05);
      this.nextGull = now + 9 + random() * 22;
    }
    if (now > this.nextChurch) {
      this.church(now + 0.05);
      this.nextChurch = now + 80 + random() * 70;
    }
  }

  private play({ tune, grips }: Bar, at: number): void {
    const { random } = this.desk;
    const step = BAR_SECONDS / BAR;
    let t = at;
    for (const [note, length] of tune) {
      const seconds = length * step;
      // A long note on a mandolin is many short ones that swell and sink.
      const strokes = length < 4 ? 1 : Math.round(seconds * 11.5);
      for (let i = 0; i < strokes; i++) {
        const share = (i + 0.5) / strokes;
        const loud = strokes === 1 ? (length === 3 ? 0.25 : 0.21) : 0.065 + 0.095 * Math.sin(Math.PI * share ** 0.8);
        this.pluck('mandolin', note, t + (i * seconds) / strokes + random() * 0.008, loud * (0.88 + 0.24 * random()));
      }
      t += seconds;
    }
    grips.forEach(([bass, low, middle, high], half) => {
      [[bass, 0.29], [half ? middle : low, 0.14], [half ? high : middle, 0.15]].forEach(([note = 0, loud = 0], i) => {
        this.pluck('guitar', note, at + (half * 6 + i * 2) * step + 0.004 + random() * 0.014, loud * (0.85 + 0.3 * random()));
      });
    });
  }

  private pluck(kind: 'mandolin' | 'guitar', note: number, at: number, loud: number): void {
    const { desk } = this;
    const double = kind === 'mandolin';
    const key = `${kind} ${note}`;
    const string = this.strings.get(key) ?? (double ? this.string(pitch(note), 1.5, 0.3, 0.11) : this.string(pitch(note), 2.8, 0.72, 0.22));
    this.strings.set(key, string);
    const node = desk.context.createGain();
    node.gain.value = loud;
    node.connect(desk.place(double ? 0.28 : -0.22, this.terrace));
    // The strings of a mandolin come in pairs that never quite agree.
    for (const detune of double ? [-4, 5] : [0]) {
      const source = desk.context.createBufferSource();
      source.buffer = string.sound;
      source.playbackRate.value = string.pace * 2 ** (detune / 1200);
      source.connect(node);
      source.start(at);
    }
  }

  /**
   * A plucked string. A burst of noise runs round a loop that is as long as one wave and loses its edge on the way.
   * After Karplus and Strong, "Digital Synthesis of Plucked-String and Drum Timbres", 1983.
   */
  private string(frequency: number, seconds: number, dull: number, plucked: number): Plucked {
    const { desk } = this;
    const wave = desk.context.sampleRate / frequency;
    const size = Math.round(wave + 0.5);
    const keep = 10 ** (-3 / (frequency * seconds));
    const burst = new Float32Array(size);
    let soft = 0;
    for (let i = 0; i < size; i++) {
      soft += (desk.random() * 2 - 1 - soft) * (1 - dull);
      burst[i] = soft;
    }
    // Where the string is struck, some overtones are missing.
    const from = Math.floor(size * plucked);
    const ring = burst.map((value, i) => value - (burst[(i + size - from) % size] ?? 0));
    let peak = 0;
    const sound = desk.record(seconds * 1.1, 1, () => (t, i) => {
      const value = ring[i % size] ?? 0;
      ring[i % size] = 0.5 * (value + (ring[(i + 1) % size] ?? 0)) * keep;
      peak = Math.max(peak, Math.abs(value));
      return value * Math.min(1, t * 900) * Math.min(1, (seconds * 1.1 - t) * 12);
    });
    const data = sound.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = (data[i] ?? 0) / peak;
    // The mean of two neighbours shortens the loop by half a sample.
    return { sound, pace: (size - 0.5) / wave };
  }

  /** One insect, or a thousand: a band of noise around a tone, cut into beats. */
  private tree(song: AudioBuffer, pan: number, pace: number, breath: number, to: AudioNode): void {
    const { desk } = this;
    const { currentTime: now } = desk.context;
    const swell = desk.level(desk.place(pan, to));
    swell.gain.value = 0.6;
    const depth = desk.level(swell.gain);
    depth.gain.value = 0.4;
    desk.tone('sine', breath, depth, now);
    desk.loop(song, pace).connect(swell);
  }

  private rasp(): AudioBuffer {
    const { random } = this.desk;
    return this.desk.record(4, 1, () => {
      let [one, two] = [0, 0];
      return (t) => {
        // Twenty-two strokes in four seconds, each a run of clicks that begins at once and tears off.
        const beat = (t * 5.5) % 1;
        const cut = Math.min(1, beat * 14) * Math.max(0, 1 - Math.max(0, beat - 0.42) * 7);
        const click = 0.35 + 0.65 * ((t * 210) % 1) ** 2;
        one += 2 * Math.PI * (4350 + (random() - 0.5) * 5200) / this.desk.context.sampleRate;
        two += 2 * Math.PI * (6900 + (random() - 0.5) * 9000) / this.desk.context.sampleRate;
        return (Math.sin(one) * 0.7 + Math.sin(two) * 0.3) * (0.08 + 0.92 * cut) * click * 0.028;
      };
    });
  }

  private chirp(): AudioBuffer {
    return this.desk.record(4, 1, () => (t) => {
      const beat = (t * 2) % 1;
      const pulse = beat < 0.27 ? Math.sin(Math.PI * ((beat / 0.09) % 1)) ** 1.6 : 0;
      return Math.sin(2 * Math.PI * 4150 * t + 0.6 * Math.sin(2 * Math.PI * 33 * t)) * pulse * 0.013;
    });
  }

  /** A few cries, each a slide up and a longer one down. */
  private gull(at: number): void {
    const { desk } = this;
    const { random } = desk;
    const cries = 2 + Math.floor(random() * 4);
    const high = 760 + random() * 260;
    const place = desk.place(random() * 1.6 - 0.8, desk.far);
    const near = desk.context.createGain();
    near.gain.value = 0.35;
    near.connect(this.air);
    const throat = desk.filter('bandpass', 2100, 0.9);
    throat.connect(place);
    throat.connect(near);
    let t = at;
    for (let i = 0; i < cries; i++) {
      const seconds = 0.3 + random() * 0.16 - i * 0.02;
      const gain = desk.level(throat);
      const loud = 0.09 * (1 - i / (cries + 2));
      gain.gain.setValueAtTime(0, t);
      gain.gain.linearRampToValueAtTime(loud, t + 0.05);
      gain.gain.setValueAtTime(loud, t + seconds * 0.55);
      gain.gain.linearRampToValueAtTime(0, t + seconds);
      for (const [type, share] of [['sawtooth', 1], ['triangle', 2.003]] as const) {
        const { frequency } = desk.tone(type, high * share, gain, t, seconds + 0.02);
        frequency.setValueAtTime(high * share * 0.82, t);
        frequency.exponentialRampToValueAtTime(high * share * 1.42, t + seconds * 0.24);
        frequency.exponentialRampToValueAtTime(high * share * 0.9, t + seconds);
      }
      t += seconds + 0.09 + random() * 0.1;
    }
  }

  /** Two bells that swing at their own pace, far enough to be mostly echo. */
  private church(at: number): void {
    const { desk } = this;
    const { random } = desk;
    const wall = desk.filter('lowpass', 1500, 0.5);
    wall.connect(desk.far);
    for (const [frequency, first, pace, strokes, loud] of [[233, 0, 2.05, 5, 0.085], [311, 0.9, 1.62, 6, 0.06]] as const) {
      for (let i = 0; i < strokes; i++) {
        const when = at + first + i * pace + random() * 0.03;
        for (const [share, part, seconds] of BRONZE) {
          const node = desk.level(wall);
          node.gain.setValueAtTime(0, when);
          node.gain.linearRampToValueAtTime(loud * part * (i === 0 ? 0.7 : 1), when + 0.006);
          node.gain.exponentialRampToValueAtTime(0.00001, when + seconds);
          desk.tone('sine', frequency * share, node, when, seconds + 0.05);
        }
      }
    }
  }
}
