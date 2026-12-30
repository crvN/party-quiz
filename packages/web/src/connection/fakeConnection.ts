import type { Connection } from './connection';

/** A connection without a network, for tests and the development page. */
export function createFakeConnection(online: boolean) {
  const listeners = new Set<() => void>();

  return {
    isOnline: () => online,
    subscribe: (onChange) => {
      listeners.add(onChange);
      return () => listeners.delete(onChange);
    },
    setOnline: (next: boolean) => {
      online = next;
      listeners.forEach((notify) => notify());
    },
  } satisfies Connection & { setOnline: (next: boolean) => void };
}
