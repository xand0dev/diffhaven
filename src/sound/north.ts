import type { Desk } from './desk.ts';
import { pitch, type Band, type Heard } from './band.ts';

/** Four chords that never hurry, as semitones from D2. The last leads back to the first. */
const CHORDS: readonly (readonly number[])[] = [
  [0, 12, 15, 19, 22, 26],
  [-4, 8, 15, 19, 20, 27],
  [3, 10, 15, 19, 26, 29],
  [-2, 10, 14, 17, 22, 24],
];
const CHORD_SECONDS = 13;

/** Night in a northern harbour: slow chords, bells, and now and then a ship far away. */
export class North implements Band {
  private readonly desk: Desk;
  private readonly music: GainNode;
  private readonly warmth: BiquadFilterNode;
  private bar = 0;
  private nextChord: number;
  private nextBell: number;
  private nextHorn: number;

  constructor(desk: Desk) {
    this.desk = desk;
    this.music = desk.level();
    this.warmth = desk.filter('lowpass', 760, 1);
    this.warmth.connect(this.music);
    const send = desk.context.createGain();
    send.gain.value = 0.7;
    this.music.connect(send).connect(desk.far);
    const { currentTime: now } = desk.context;
    this.nextChord = now + 0.2;
    this.nextBell = now + 5;
    this.nextHorn = now + 24;
  }

  follow({ rain, dawn }: Heard, here: boolean): void {
    const { currentTime: now } = this.desk.context;
    this.music.gain.setTargetAtTime(here ? 0.5 : 0, now, here ? 2 : 1.1);
    this.warmth.frequency.setTargetAtTime(dawn ? 1250 : rain ? 620 : 800, now, 3);
  }

  compose(now: number): void {
    const { random } = this.desk;
    if (now > this.nextChord - 1) {
      this.nextChord = Math.max(this.nextChord, now);
      this.chord(CHORDS[this.bar % CHORDS.length] ?? [], this.nextChord);
      this.bar++;
      this.nextChord += CHORD_SECONDS;
    }
    if (now > this.nextBell) {
      const chord = CHORDS[Math.max(0, this.bar - 1) % CHORDS.length] ?? [];
      const note = chord[2 + Math.floor(random() * (chord.length - 2))] ?? 15;
      this.bell(pitch(note + (random() < 0.6 ? 12 : 24)), now + 0.05);
      // Two notes that belong together, then a long breath.
      this.nextBell = now + (random() < 0.42 ? 0.45 + random() * 0.5 : 3 + random() * 6);
    }
    if (now > this.nextHorn) {
      this.horn(now);
      this.nextHorn = now + 55 + random() * 60;
    }
  }

  private chord(notes: readonly number[], at: number): void {
    const { desk } = this;
    notes.forEach((note, i) => {
      const loud = i === 0 ? 0.13 : 0.062;
      const { gain } = this.voice(desk.place((i / Math.max(1, notes.length - 1) - 0.5) * 1.1, this.warmth), (node) => {
        for (const detune of [-6, 5]) desk.tone(i === 0 ? 'sine' : 'triangle', pitch(note), node, at, CHORD_SECONDS + 4.2).detune.value = detune;
      });
      gain.setValueAtTime(0, at);
      gain.linearRampToValueAtTime(loud, at + 4 + i * 0.5);
      gain.setValueAtTime(loud, at + CHORD_SECONDS - 3);
      gain.linearRampToValueAtTime(0, at + CHORD_SECONDS + 4);
    });
  }

  private bell(frequency: number, at: number): void {
    const { desk } = this;
    const place = desk.place(desk.random() * 1.4 - 0.7, this.music);
    for (const [share, loud, seconds] of [[1, 0.085, 3.4], [2.001, 0.026, 1.7], [5.02, 0.008, 0.5]] as const) {
      const { gain } = this.voice(place, (node) => desk.tone('sine', frequency * share, node, at, seconds + 0.1));
      gain.setValueAtTime(0, at);
      gain.linearRampToValueAtTime(loud, at + 0.012);
      gain.exponentialRampToValueAtTime(0.0001, at + seconds);
    }
  }

  /** A ship behind the headland, heard mostly as echo. */
  private horn(at: number): void {
    const { desk } = this;
    const tone = desk.filter('lowpass', 260, 1);
    const { gain } = this.voice(desk.far, (node) => tone.connect(node));
    gain.setValueAtTime(0, at);
    gain.linearRampToValueAtTime(0.13, at + 0.5);
    gain.setValueAtTime(0.13, at + 2.6);
    gain.linearRampToValueAtTime(0, at + 3.6);
    for (const frequency of [73.4, 110, 110.6]) desk.tone('sawtooth', frequency, tone, at, 3.7);
  }

  private voice(to: AudioNode, play: (node: GainNode) => void): GainNode {
    const node = this.desk.level(to);
    play(node);
    return node;
  }
}
