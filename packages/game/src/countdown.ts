/** Time that can stop and go on from the same place. */
export type Countdown = {
  /** All the time there was at the start, in milliseconds. */
  duration: number;
  /** How many milliseconds are left. */
  timeLeft: () => number;
  /** Starts the time, or lets it go on. */
  run: () => void;
  stop: () => void;
};

/** The time stands still until `run`. Once it has all passed, `onEnd` is called. */
export function createCountdown(duration: number, onEnd: () => void): Countdown {
  /** What was left when the time last started or stopped. */
  let left = duration;
  /** Missing while the time stands still. */
  let running: { since: number; timer: ReturnType<typeof setTimeout> } | null = null;

  function timeLeft(): number {
    if (!running) return left;
    return Math.max(0, left - (Date.now() - running.since));
  }

  function run(): void {
    if (running) return;
    running = { since: Date.now(), timer: setTimeout(end, left) };
  }

  function stop(): void {
    if (!running) return;
    clearTimeout(running.timer);
    left = timeLeft();
    running = null;
  }

  function end(): void {
    left = 0;
    running = null;
    onEnd();
  }

  return { duration, timeLeft, run, stop };
}
