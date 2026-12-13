/**
 * The phone version is one film, and the finger winds it. The page itself is only the length of the tape:
 * every scene stands still in the window (position: fixed in Home.astro) and is moved by where the film is.
 *
 * Position is counted in scenes: 0 the name, 1 the moon from close by, 2 the signals, 3–5 the phone,
 * 6 the watch, 7 your dreams, 8 good night. Between whole numbers is the way from one to the next.
 */
export const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v));
export const ease = (t: number) => t * t * t * (t * (t * 6 - 15) + 10);
/** 0 before a, 1 after b, smooth in between. */
export const ramp = (v: number, a: number, b: number) => ease(clamp((v - a) / (b - a)));
/** Slower near a scene and quicker between two, but never standing: every bit of scroll moves the picture. */
export const pace = (t: number) => 0.34 * t + 0.66 * ease(t);

const LAST = 7;

export class Film {
  /** where the film is now, and how fast it runs, in scenes and scenes per second */
  at = 0;
  private speed = 0;
  private unit = 1;
  private end = 8;

  /** Called whenever the page is laid out anew: the place of the last section and the whole length, with the window at its tallest. */
  measure(last: number, height: number): void {
    this.unit = Math.max(last / LAST, 1);
    this.end = Math.max(document.documentElement.scrollHeight - height, last + 1);
  }

  /** Puts the film straight where the page is, without playing the way there. */
  jump(): void {
    this.at = this.target();
    this.speed = 0;
  }

  private target(): number {
    const last = LAST * this.unit, y = clamp(scrollY, 0, this.end);
    return y <= last ? y / this.unit : LAST + (y - last) / (this.end - last);
  }

  /**
   * One frame, dt in milliseconds. The page is never moved from here: the finger and the phone's own inertia do that.
   * The camera only has a little weight. It takes up the uneven steps of a swipe, and after a very quick one
   * the film still plays through every picture instead of jumping over them.
   */
  step(dt: number): void {
    const goal = this.target(), w = 20;
    let left = Math.min(dt, 120) / 1000;
    while (left > 0) {
      const h = Math.min(left, 1 / 240), d = goal - this.at, top = Math.max(2.8, Math.abs(d) * 2.4);
      this.speed = clamp(this.speed + (w * w * d - 2 * w * this.speed) * h, -top, top);
      this.at += this.speed * h;
      left -= h;
    }
    if (Math.abs(goal - this.at) < 0.0004 && Math.abs(this.speed) < 0.004) { this.at = goal; this.speed = 0; }
  }
}
