/**
 * Counts wall time only while decoded media actually advances.
 *
 * The clock is sampled from `timeupdate`, `requestVideoFrameCallback` and a
 * timer. A sample whose media delta is plausible for the elapsed wall time and
 * playback rate extends the watched range; anything else (seek, stall, tab
 * throttling) is reported as a discontinuity. The watched media range is kept
 * separately from elapsed time, so replays add watch time without inflating
 * retention coverage.
 */
export class WatchClock {
  active = false;
  private position = 0;
  private wall = 0;
  private rate = 1;
  private from = 0;
  private to = 0;
  private elapsed = 0;
  constructor(public duration: number) {}
  reset(position: number, now: number, rate = 1) {
    this.position = position;
    this.wall = now;
    this.rate = rate;
  }
  /** Returns `true` when the media jumped while the clock was active. */
  sample(position: number, now: number) {
    const wall = Math.max(0, (now - this.wall) / 1000);
    const delta = position - this.position;
    let discontinuity = false;
    if (this.active && wall > 0 && delta > 0 && delta <= wall * this.rate * 1.15 + 0.1) {
      if (!this.elapsed) this.from = this.position;
      this.to = this.duration > 0 ? Math.min(position, this.duration) : position;
      // Media clocks advance in quantized steps. Clamping each frame to its
      // callback interval would systematically discard genuine playback.
      this.elapsed += Math.max(0, this.to - this.position) / this.rate;
    } else if (this.active && delta !== 0) discontinuity = true;
    this.reset(position, now, this.rate);
    return discontinuity;
  }
  /** Drain the watched range accumulated since the last call. */
  take(): { from: number; to: number; elapsed: number } | { elapsed: 0 } {
    const result = this.elapsed > 0 ? { from: Math.max(0, this.from), to: this.to, elapsed: this.elapsed } : { elapsed: 0 as const };
    this.elapsed = 0;
    return result;
  }
}
