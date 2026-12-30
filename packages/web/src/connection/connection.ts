import type { QuestionSetError, TvView } from '@party-quiz/game';
import type { Socket } from 'socket.io-client';

export type OpenGameResult = { ok: true } | { ok: false; errors: QuestionSetError[] };

/** What a screen knows about its link to the server, and what it can ask the server for. */
export type Connection = {
  isOnline: () => boolean;
  /** The last view from the server, or null while this screen is in no game. */
  getView: () => TvView | null;
  /** Opens a game with the question set in the file. Its view arrives separately. */
  openGame: (file: File) => Promise<OpenGameResult>;
  subscribe: (onChange: () => void) => () => void;
};

export function createConnection(socket: Socket, serverUrl = ''): Connection {
  let view: TvView | null = null;
  let tvKey: string | null = null;

  socket.on('view', (next: TvView | null) => {
    view = next;
  });
  // The server forgets a socket once it disconnects, so every new one asks for the view again.
  socket.on('connect', () => {
    if (tvKey) socket.emit('watch', tvKey);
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

      const opened: { tvKey: string } = await response.json();
      tvKey = opened.tvKey;
      if (socket.connected) socket.emit('watch', tvKey);
      return { ok: true };
    },
    subscribe: (onChange) => {
      const events = ['connect', 'disconnect', 'view'];
      events.forEach((event) => socket.on(event, onChange));
      return () => events.forEach((event) => socket.off(event, onChange));
    },
  };
}
