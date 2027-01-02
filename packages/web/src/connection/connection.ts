import type { Reply, QuestionSetError, View } from '@party-quiz/game';
import type { Socket } from 'socket.io-client';
import { createKey, findKey, type KeyStorage, type Role } from './savedKey';

export type OpenGameResult = { ok: true } | { ok: false; errors: QuestionSetError[] };

/** What a screen knows about its link to the server, and what it can ask the server for. */
export type Connection = {
  isOnline: () => boolean;
  /** The last view from the server, or null while this screen is in no game. */
  getView: () => View | null;
  /** Opens a game with the question set in the file. Its view arrives separately. */
  openGame: (file: File) => Promise<OpenGameResult>;
  /** Joins with the key from the TV. The view arrives separately. */
  joinHost: (hostKey: string) => Promise<Reply>;
  /** Joins with the code from the TV. The view arrives separately. */
  joinPlayer: (roomCode: string, name: string) => Promise<Reply>;
  /** Starts the game this phone hosts. The view of the first round arrives separately. */
  startGame: () => Promise<Reply>;
  /** Opens the next round after the scores. */
  startRound: (roundNumber: number) => Promise<Reply>;
  /** Ends the round before its last question. */
  endRound: (roundNumber: number) => Promise<Reply>;
  /** Shows the question to everyone. As with every action here, the view arrives separately. */
  openQuestion: (questionId: number) => Promise<Reply>;
  /** Takes back a question opened by mistake. */
  returnQuestion: (questionId: number) => Promise<Reply>;
  /** Ends the question and shows its answer to everyone. */
  closeQuestion: (questionId: number) => Promise<Reply>;
  /** Leaves the answer of a closed question: for the board, or for the scores after the last one. */
  showBoard: (questionId: number) => Promise<Reply>;
  /** Gives the player the price of the question and the next choice, and closes the question. */
  markCorrect: (questionId: number, attemptId: number) => Promise<Reply>;
  /** Takes the price of the question from the player, and lets the others press again. */
  markWrong: (questionId: number, attemptId: number) => Promise<Reply>;
  /** Asks for the attempt at the question, for the player of this phone. */
  press: (questionId: number) => Promise<Reply>;
  /** Returns to the game this phone has joined with the invite, or leaves any other game. */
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

  const watch = (key: string | null) => {
    screenKey = key;
    if (socket.connected) socket.emit('watch', key);
  };

  /**
   * The key is saved before the request and used again in the next one, so a phone that missed
   * the answer returns to its place instead of joining twice.
   */
  const join = async (role: Role, invite: string, request: object): Promise<Reply> => {
    const key = findKey(storage, role, invite) ?? createKey(storage, role, invite);
    const reply: Reply = await socket
      .timeout(answerTimeout)
      .emitWithAck(`join-${role}`, { ...request, key });
    if (reply.ok) watch(key);
    return reply;
  };

  /**
   * Asks for something in the game as the host or the player of this phone. Socket.IO would keep
   * a request made without a connection and send it later, when it no longer fits the game.
   */
  const act = async (action: string, request: object = {}): Promise<Reply> => {
    if (!socket.connected) throw new Error('No connection');
    const answer = socket
      .timeout(answerTimeout)
      .emitWithAck(action, { ...request, key: screenKey });
    // After a sleep the phone learns only now that the connection is dead, and keeps the request.
    // Without it there, the answer fails as soon as the socket disconnects.
    socket.sendBuffer.length = 0;
    return answer;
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
    joinHost: (hostKey) => join('host', hostKey, { hostKey }),
    joinPlayer: (roomCode, name) => join('player', roomCode, { roomCode, name }),
    startGame: () => act('start-game'),
    startRound: (roundNumber) => act('start-round', { roundNumber }),
    endRound: (roundNumber) => act('end-round', { roundNumber }),
    openQuestion: (questionId) => act('open-question', { questionId }),
    returnQuestion: (questionId) => act('return-question', { questionId }),
    closeQuestion: (questionId) => act('close-question', { questionId }),
    showBoard: (questionId) => act('show-board', { questionId }),
    markCorrect: (questionId, attemptId) => act('mark-correct', { questionId, attemptId }),
    markWrong: (questionId, attemptId) => act('mark-wrong', { questionId, attemptId }),
    press: (questionId) => act('press', { questionId }),
    resume: (role, invite) => {
      const key = findKey(storage, role, invite);
      if (key || screenKey) watch(key);
    },
    subscribe: (onChange) => {
      const events = ['connect', 'disconnect', 'view'];
      events.forEach((event) => socket.on(event, onChange));
      return () => events.forEach((event) => socket.off(event, onChange));
    },
  };
}
