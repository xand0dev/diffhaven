import type { Heard } from './band.ts';
import type { Voice } from './voice.ts';

/**
 * The switch for the sound of the city. The press itself makes the context, because browsers insist on that. The voices
 * come over the network after it, because most visits are silent.
 */
export class HarbourSound {
  playing = false;
  private context: AudioContext | null = null;
  private voice: Voice | null = null;
  private heard: Heard = { aboard: false, knots: 0, power: 0, rain: false, dawn: false, look: '' };

  play(on: boolean): void {
    if (on && !this.context) {
      try {
        this.context = new AudioContext();
      } catch {
        return;
      }
      void this.tune(this.context);
    }
    this.playing = on;
    if (on) void this.context?.resume();
    this.voice?.follow(this.heard);
    this.voice?.fade(on);
  }

  set(heard: Heard): void {
    const rebuilt = this.heard.look !== '' && heard.look !== this.heard.look;
    this.heard = heard;
    if (!this.playing) return;
    this.voice?.follow(heard);
    if (rebuilt) this.voice?.rebuild();
  }

  private async tune(context: AudioContext): Promise<void> {
    try {
      const { Voice } = await import('./voice.ts');
      this.voice = new Voice(context);
      this.voice.follow(this.heard);
      this.voice.fade(this.playing);
    } catch {
      // The next press tries again.
      this.context = null;
    }
  }
}
