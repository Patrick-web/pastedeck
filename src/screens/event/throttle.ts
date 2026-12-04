/**
 * Lets a number change at most once a second (M20): the first change shows at once, later
 * ones wait for the rest of the second and show the latest value.
 */
export class SecondThrottle {
  private last = 0;
  private timer: ReturnType<typeof setTimeout> | null = null;
  private pending = 0;
  constructor(private readonly apply: (n: number) => void) {}
  push(n: number) {
    this.pending = n;
    if (this.timer) return;
    const wait = this.last + 1000 - Date.now();
    if (wait <= 0) this.flush();
    else this.timer = setTimeout(() => this.flush(), wait);
  }
  private flush() {
    this.timer = null;
    this.last = Date.now();
    this.apply(this.pending);
  }
  stop() {
    if (this.timer) clearTimeout(this.timer);
    this.timer = null;
  }
}
