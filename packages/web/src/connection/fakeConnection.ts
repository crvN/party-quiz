import type { View } from '@party-quiz/game';
import type { Connection } from './connection';

type Actions = Omit<Connection, 'isOnline' | 'getView' | 'subscribe'>;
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
    startRound: options.startRound ?? succeed,
    endRound: options.endRound ?? succeed,
    openQuestion: options.openQuestion ?? succeed,
    returnQuestion: options.returnQuestion ?? succeed,
    closeQuestion: options.closeQuestion ?? succeed,
    showBoard: options.showBoard ?? succeed,
    markCorrect: options.markCorrect ?? succeed,
    markWrong: options.markWrong ?? succeed,
    press: options.press ?? succeed,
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
