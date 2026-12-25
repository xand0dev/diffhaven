import { createRandom } from '../domain/random.ts';

/** What every voice needs: the way out, the echo of a wide harbour, a store of noise and a few tools. */
export class Desk {
  readonly context: AudioContext;
  readonly out: GainNode;
  readonly far: AudioNode;
  readonly random = createRandom(0xd1ff);
  readonly noise: AudioBuffer;

  constructor(context: AudioContext) {
    this.context = context;
    this.out = context.createGain();
    this.out.gain.value = 0;
    this.out.connect(context.createDynamicsCompressor()).connect(context.destination);
    this.noise = this.makeNoise();
    this.far = this.makeRoom();
  }

  /** A fader, down at first. */
  level(to: AudioNode | AudioParam = this.out): GainNode {
    const gain = this.context.createGain();
    gain.gain.value = 0;
    if (to instanceof AudioParam) gain.connect(to);
    else gain.connect(to);
    return gain;
  }

  filter(type: BiquadFilterType, frequency: number, q: number): BiquadFilterNode {
    const filter = this.context.createBiquadFilter();
    filter.type = type;
    filter.frequency.value = frequency;
    filter.Q.value = q;
    return filter;
  }

  /** From -1 on the left to 1 on the right. */
  place(pan: number, to: AudioNode): StereoPannerNode {
    const place = this.context.createStereoPanner();
    place.pan.value = pan;
    place.connect(to);
    return place;
  }

  /** Plays a buffer for ever, from a place of its own. */
  loop(buffer: AudioBuffer, pace = 1): AudioBufferSourceNode {
    const source = this.context.createBufferSource();
    source.buffer = buffer;
    source.loop = true;
    source.playbackRate.value = pace;
    source.start(0, this.random() * buffer.duration * 0.6);
    return source;
  }

  /** One tone. Without `seconds` it goes on for ever. */
  tone(type: OscillatorType, frequency: number, to: AudioNode, at: number, seconds?: number): OscillatorNode {
    const oscillator = this.context.createOscillator();
    oscillator.type = type;
    oscillator.frequency.value = frequency;
    oscillator.connect(to);
    oscillator.start(at);
    if (seconds !== undefined) oscillator.stop(at + seconds);
    return oscillator;
  }

  /** Fills a buffer sample by sample, `t` in seconds. */
  record(seconds: number, channels: number, write: (channel: number) => (t: number, i: number) => number): AudioBuffer {
    const { context } = this;
    const buffer = context.createBuffer(channels, context.sampleRate * seconds, context.sampleRate);
    for (let channel = 0; channel < channels; channel++) {
      const data = buffer.getChannelData(channel);
      const next = write(channel);
      for (let i = 0; i < data.length; i++) data[i] = next(i / context.sampleRate, i);
    }
    return buffer;
  }

  private makeNoise(): AudioBuffer {
    return this.record(6, 2, () => {
      let low = 0;
      return () => {
        const white = this.random() * 2 - 1;
        low = low * 0.985 + white * 0.015;
        return white * 0.35 + low * 4;
      };
    });
  }

  /** The echo is made from noise that dies away. */
  private makeRoom(): AudioNode {
    const { context } = this;
    const seconds = 5;
    const room = context.createConvolver();
    room.buffer = this.record(seconds, 2, () => {
      let smooth = 0;
      return (now) => {
        const t = now / seconds;
        // High tones die first.
        smooth += (this.random() * 2 - 1 - smooth) * (0.5 - t * 0.42);
        return smooth * (1 - t) ** 3.4;
      };
    });
    const gain = context.createGain();
    gain.gain.value = 0.8;
    room.connect(gain).connect(this.out);
    return room;
  }
}
