import type { TvView } from '@party-quiz/game';
import type { Connection } from './connection';

type Options = { view?: TvView | null; openGame?: Connection['openGame'] };

/** A connection without a network, for tests and the development page. */
export function createFakeConnection(online: boolean, options: Options = {}) {
  const { openGame = () => Promise.resolve({ ok: true }) } = options;
  let { view = null } = options;
  const listeners = new Set<() => void>();
  const notifyAll = () => listeners.forEach((notify) => notify());

  return {
    isOnline: () => online,
    getView: () => view,
    openGame,
    subscribe: (onChange) => {
      listeners.add(onChange);
      return () => listeners.delete(onChange);
    },
    setOnline: (next: boolean) => {
      online = next;
      notifyAll();
    },
    setView: (next: TvView | null) => {
      view = next;
      notifyAll();
    },
  } satisfies Connection & Record<string, unknown>;
}
