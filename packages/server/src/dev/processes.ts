import type { ChildProcess } from 'node:child_process';
import { once } from 'node:events';
import { setTimeout as sleep } from 'node:timers/promises';

/** Waits until the check gives something, and fails after 6 seconds without it. */
export async function until<T>(what: string, check: () => Promise<T> | T): Promise<NonNullable<T>> {
  let lastError: unknown;
  for (const end = Date.now() + 6000; Date.now() < end; await sleep(50)) {
    try {
      const value = await check();
      if (value) return value;
    } catch (error) {
      lastError = error;
    }
  }
  throw new Error(`Never happened: ${what}`, { cause: lastError });
}

export async function stop(child: ChildProcess | undefined) {
  if (!child || child.exitCode !== null || child.signalCode !== null) return;
  const exited = once(child, 'exit');
  child.kill();
  await exited;
}
