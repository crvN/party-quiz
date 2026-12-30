import type { JoinReply, QuestionSetError, View } from '@party-quiz/game';
import type { Socket } from 'socket.io-client';
import { findKey, saveKey, type KeyStorage, type Role } from './savedKey';

export type OpenGameResult = { ok: true } | { ok: false; errors: QuestionSetError[] };
export type JoinResult = { ok: true } | { ok: false; reason: string };

/** What a screen knows about its link to the server, and what it can ask the server for. */
export type Connection = {
  isOnline: () => boolean;
  /** The last view from the server, or null while this screen is in no game. */
  getView: () => View | null;
  /** Opens a game with the question set in the file. Its view arrives separately. */
  openGame: (file: File) => Promise<OpenGameResult>;
  /** Joins with the key from the TV. The view arrives separately. */
  joinHost: (hostKey: string) => Promise<JoinResult>;
  /** Joins with the code from the TV. The view arrives separately. */
  joinPlayer: (roomCode: string, name: string) => Promise<JoinResult>;
  /** Returns to the game this phone has joined before. An invite to another game wins over it. */
  resume: (role: Role, invite: string) => void;
  subscribe: (onChange: () => void) => () => void;
};

type Options = { serverUrl?: string; storage?: KeyStorage };

const answerTimeout = 5000;

export function createConnection(
  socket: Socket,
  { serverUrl = '', storage = localStorage }: Options = {},
): Connection {
  let view: View | null = null;
  let screenKey: string | null = null;

  const watch = (key: string) => {
    screenKey = key;
    if (socket.connected) socket.emit('watch', key);
  };

  const join = async (role: Role, invite: string, message: unknown): Promise<JoinResult> => {
    const reply: JoinReply = await socket
      .timeout(answerTimeout)
      .emitWithAck(`join-${role}`, message);
    if (!reply.ok) return reply;

    saveKey(storage, role, { key: reply.key, invite });
    watch(reply.key);
    return { ok: true };
  };

  socket.on('view', (next: View | null) => {
    view = next;
  });
  // The server forgets a socket once it disconnects, so every new one asks for the view again.
  socket.on('connect', () => {
    if (screenKey) watch(screenKey);
  });

  return {
    isOnline: () => socket.connected,
    getView: () => view,
    openGame: async (file) => {
      const response = await fetch(`${serverUrl}/games`, {
        method: 'POST',
        headers: { 'content-type': 'text/plain;charset=UTF-8' },
        body: await file.text(),
      });
      if (response.status === 422) {
        const { errors }: { errors: QuestionSetError[] } = await response.json();
        return { ok: false, errors };
      }
      if (!response.ok) throw new Error(`The server refused the upload: ${response.status}`);

      const { tvKey }: { tvKey: string } = await response.json();
      watch(tvKey);
      return { ok: true };
    },
    joinHost: (hostKey) => join('host', hostKey, hostKey),
    joinPlayer: (roomCode, name) => join('player', roomCode, { roomCode, name }),
    resume: (role, invite) => {
      const key = findKey(storage, role, invite);
      if (key) watch(key);
    },
    subscribe: (onChange) => {
      const events = ['connect', 'disconnect', 'view'];
      events.forEach((event) => socket.on(event, onChange));
      return () => events.forEach((event) => socket.off(event, onChange));
    },
  };
}
