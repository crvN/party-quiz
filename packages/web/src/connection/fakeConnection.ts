import type { View } from '@party-quiz/game';
import type { Connection } from './connection';

type Actions = Pick<Connection, 'openGame' | 'joinHost' | 'joinPlayer' | 'startGame' | 'resume'>;
type Options = { view?: View | null } & Partial<Actions>;

const succeed = () => Promise.resolve({ ok: true } as const);

/** A connection without a network, for tests and the development page. */
export function createFakeConnection(online: boolean, options: Options = {}) {
  let { view = null } = options;
  const listeners = new Set<() => void>();
  const notifyAll = () => listeners.forEach((notify) => notify());

  return {
    isOnline: () => online,
    getView: () => view,
    openGame: options.openGame ?? succeed,
    joinHost: options.joinHost ?? succeed,
    joinPlayer: options.joinPlayer ?? succeed,
    startGame: options.startGame ?? succeed,
    resume: options.resume ?? (() => {}),
    subscribe: (onChange) => {
      listeners.add(onChange);
      return () => listeners.delete(onChange);
    },
    setOnline: (next: boolean) => {
      online = next;
      notifyAll();
    },
    setView: (next: View | null) => {
      view = next;
      notifyAll();
    },
  } satisfies Connection & Record<string, unknown>;
}
