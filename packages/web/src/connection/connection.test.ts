// @vitest-environment node
import { createServer } from 'node:http';
import { Server } from 'socket.io';
import { io } from 'socket.io-client';
import { expect, onTestFinished, test, vi } from 'vitest';
import { createConnection } from './connection';

/** The memory of one browser. */
function createStorage() {
  const items = new Map<string, string>();
  return {
    getItem: (name: string) => items.get(name) ?? null,
    setItem: (name: string, value: string) => void items.set(name, value),
  };
}

function startServer() {
  const server = new Server(0);
  onTestFinished(() => server.close());
  const address = server.httpServer.address();
  if (!address || typeof address === 'string') throw new Error('The server has no port');
  return { server, url: `http://localhost:${address.port}` };
}

test('reports going online, and offline once the server stops', async () => {
  const { server, url } = startServer();
  const socket = io(url, { forceNew: true });
  onTestFinished(() => {
    socket.disconnect();
  });
  const connection = createConnection(socket, { storage: createStorage() });
  const seen: boolean[] = [];
  connection.subscribe(() => seen.push(connection.isOnline()));

  await vi.waitUntil(() => seen.length === 1);
  await server.close();
  await vi.waitUntil(() => seen.length === 2);

  expect(seen).toEqual([true, false]);
});

/** A stand-in for the game server: it accepts one question set and knows one TV key. */
function startGameServer(status: number, answer: unknown) {
  const uploads: string[] = [];
  const http = createServer(async (request, response) => {
    let body = '';
    for await (const chunk of request.setEncoding('utf8')) body += chunk;
    uploads.push(`${request.method} ${request.url} ${body}`);
    response.writeHead(status, { 'content-type': 'application/json' }).end(JSON.stringify(answer));
  });
  const server = new Server(http);
  const watched: unknown[] = [];
  server.on('connection', (socket) => {
    socket.on('watch', (key) => {
      watched.push(key);
      socket.emit('view', view);
    });
  });
  http.listen(0);
  onTestFinished(() => server.close());
  const address = http.address();
  if (!address || typeof address === 'string') throw new Error('The server has no port');

  const url = `http://localhost:${address.port}`;
  const socket = io(url, { forceNew: true, reconnectionDelay: 10 });
  onTestFinished(() => {
    socket.disconnect();
  });
  return { server, uploads, watched, connection: createConnection(socket, { serverUrl: url, storage: createStorage() }) };
}

const view = { screen: 'host', phase: 'lobby', roomCode: '4821', players: [] };
const file = new File(['# Раунд 1'], 'set.md');

test('a TV that opened a game gets its view, also after a lost connection', async () => {
  const { server, uploads, watched, connection } = startGameServer(201, { tvKey: 'tv-key' });
  await vi.waitUntil(connection.isOnline);

  expect(connection.getView()).toBe(null);
  expect(await connection.openGame(file)).toEqual({ ok: true });
  await vi.waitUntil(() => connection.getView());

  expect(uploads).toEqual(['POST /games # Раунд 1']);
  expect(connection.getView()).toEqual(view);

  server.sockets.sockets.forEach((socket) => socket.conn.close());
  await vi.waitUntil(() => watched.length === 2);
  expect(watched).toEqual(['tv-key', 'tv-key']);
});

test('passes on the mistakes found in the question set', async () => {
  const errors = [{ line: 14, reason: 'Питання без відповіді' }];
  const { connection } = startGameServer(422, { errors });

  expect(await connection.openGame(file)).toEqual({ ok: false, errors });
});

test('fails when the server refuses the upload for another reason', async () => {
  const { connection } = startGameServer(503, {});

  await expect(connection.openGame(file)).rejects.toThrow('503');
});

/**
 * A stand-in for the game server that lets in one host and any player of room 4821.
 * With `loseAnswers` it does what a phone asks but never tells it so.
 */
function startLobby({ loseAnswers = false } = {}) {
  const { server, url } = startServer();
  const names = new Map<unknown, string>();
  const started: unknown[] = [];
  const actions: unknown[] = [];
  server.on('connection', (socket) => {
    socket.on('start-game', ({ key }, answer) => {
      started.push(key);
      answer({ ok: true });
    });
    socket.onAny((event, request, answer) => {
      if (!/^press$|^mark-|-(question|board|round)$/.test(event)) return;
      actions.push([event, request]);
      if (!loseAnswers) answer({ ok: true });
    });
    const letIn = (key: unknown, name: string, answer: (reply: unknown) => void) => {
      names.set(key, name);
      if (!loseAnswers) answer({ ok: true });
    };
    socket.on('join-host', ({ hostKey, key }, answer) =>
      hostKey === 'link' ? letIn(key, 'host', answer) : answer({ ok: false, reason: 'Ні' }),
    );
    socket.on('join-player', ({ roomCode, name, key }, answer) =>
      roomCode === '4821' ? letIn(key, name, answer) : answer({ ok: false, reason: 'Ні' }),
    );
    socket.on('watch', (key) => {
      const name = names.get(key);
      socket.emit('view', name ? { screen: 'play', phase: 'lobby', name } : null);
    });
  });

  /** Opens a page in the browser that owns the storage. */
  const openPage = async (storage = createStorage()) => {
    const socket = io(url, { forceNew: true, reconnectionDelay: 10 });
    onTestFinished(() => {
      socket.disconnect();
    });
    const connection = createConnection(socket, { storage });
    await vi.waitUntil(connection.isOnline);
    return connection;
  };
  const dropConnections = () => server.sockets.sockets.forEach((socket) => socket.conn.close());
  return { names, started, actions, openPage, dropConnections };
}

test('a phone that joined gets its view', async () => {
  const { openPage } = startLobby();
  const player = await openPage();
  const host = await openPage();

  expect(await player.joinPlayer('4821', 'Оля')).toEqual({ ok: true });
  expect(await host.joinHost('link')).toEqual({ ok: true });

  await vi.waitUntil(() => player.getView() && host.getView());
  expect(player.getView()).toMatchObject({ name: 'Оля' });
  expect(host.getView()).toMatchObject({ name: 'host' });
});

test('a refused phone learns the reason and stays out of the game', async () => {
  const { openPage, names } = startLobby();
  const connection = await openPage();

  expect(await connection.joinPlayer('0000', 'Оля')).toEqual({ ok: false, reason: 'Ні' });
  expect(await connection.joinHost('4821')).toEqual({ ok: false, reason: 'Ні' });
  expect(names.size).toBe(0);
});

test('a page reloaded with the same invite returns to its place', async () => {
  const { openPage } = startLobby();
  const storage = createStorage();
  await (await openPage(storage)).joinPlayer('4821', 'Оля');

  const reloaded = await openPage(storage);
  reloaded.resume('player', '4821');

  await vi.waitUntil(() => reloaded.getView());
  expect(reloaded.getView()).toMatchObject({ name: 'Оля' });
});

test('a phone that never got the answer still returns after a reload', async () => {
  const { openPage, names } = startLobby({ loseAnswers: true });
  const storage = createStorage();
  void (await openPage(storage)).joinHost('link').catch(() => {});
  await vi.waitUntil(() => names.size === 1);

  const reloaded = await openPage(storage);
  reloaded.resume('host', 'link');

  await vi.waitUntil(() => reloaded.getView());
  expect(reloaded.getView()).toMatchObject({ name: 'host' });
});

test('joining the same game again uses the same key, another phone has its own', async () => {
  const { openPage, names } = startLobby();
  const storage = createStorage();
  await (await openPage(storage)).joinPlayer('4821', 'Оля');
  await (await openPage(storage)).joinPlayer('4821', 'Оля');
  await (await openPage()).joinPlayer('4821', 'Тарас');

  expect([...names.values()]).toEqual(['Оля', 'Тарас']);
  // 128 random bits: nobody can guess the key of another phone.
  for (const key of names.keys()) expect(key).toMatch(/^[0-9a-f]{32}$/);
});

test('an invite to another game takes the phone out of the old one', async () => {
  const { openPage } = startLobby();
  const connection = await openPage();
  await connection.joinPlayer('4821', 'Оля');
  await vi.waitUntil(() => connection.getView());

  connection.resume('player', '1111');

  await vi.waitUntil(() => connection.getView() === null);
});

test('a refused attempt to join elsewhere does not lose the place in the game', async () => {
  const { openPage } = startLobby();
  const storage = createStorage();
  await (await openPage(storage)).joinHost('link');
  await (await openPage(storage)).joinHost('old link');

  const reloaded = await openPage(storage);
  reloaded.resume('host', 'link');

  await vi.waitUntil(() => reloaded.getView());
  expect(reloaded.getView()).toMatchObject({ name: 'host' });
});

test('the host starts the game with the key of this phone', async () => {
  const { openPage, names, started } = startLobby();
  const host = await openPage();
  await host.joinHost('link');

  expect(await host.startGame()).toEqual({ ok: true });

  expect(started).toEqual([...names.keys()]);
});

test('every action of the host names the question or the round and carries the key of this phone', async () => {
  const { openPage, names, actions } = startLobby();
  const host = await openPage();
  await host.joinHost('link');
  const [key] = names.keys();

  expect(await host.openQuestion(1)).toEqual({ ok: true });
  await host.returnQuestion(2);
  await host.closeQuestion(3);
  await host.showBoard(4);
  await host.markCorrect(5, 1);
  await host.markWrong(6, 2);
  await host.endRound(1);
  await host.startRound(2);

  expect(actions).toEqual([
    ['open-question', { key, questionId: 1 }],
    ['return-question', { key, questionId: 2 }],
    ['close-question', { key, questionId: 3 }],
    ['show-board', { key, questionId: 4 }],
    ['mark-correct', { key, questionId: 5, attemptId: 1 }],
    ['mark-wrong', { key, questionId: 6, attemptId: 2 }],
    ['end-round', { key, roundNumber: 1 }],
    ['start-round', { key, roundNumber: 2 }],
  ]);
});

test('a press without a connection is lost for good: it is not sent once the phone is back', async () => {
  const { openPage, names, actions, dropConnections } = startLobby();
  const player = await openPage();
  await player.joinPlayer('4821', 'Оля');
  const [key] = names.keys();

  // The phone comes back within milliseconds, so the test must not look for the gap by polling.
  const offline = new Promise<void>((resolve) => {
    player.subscribe(() => !player.isOnline() && resolve());
  });
  dropConnections();
  await offline;
  await expect(player.press(1)).rejects.toThrow();
  await vi.waitUntil(player.isOnline);

  await player.press(2);
  expect(actions).toEqual([['press', { key, questionId: 2 }]]);
});

test('a press from a phone that has slept is not sent later either', async () => {
  const { openPage, names, actions } = startLobby();
  const player = await openPage();
  await player.joinPlayer('4821', 'Оля');
  const [key] = names.keys();
  vi.useFakeTimers({ toFake: ['Date'] });
  onTestFinished(() => {
    vi.useRealTimers();
  });

  // The connection died during the sleep, but the phone has not noticed it yet.
  vi.setSystemTime(Date.now() + 3_600_000);
  expect(player.isOnline()).toBe(true);
  const backOnline = new Promise<void>((resolve) => {
    player.subscribe(() => player.isOnline() && resolve());
  });
  await expect(player.press(1)).rejects.toThrow('disconnected');
  await backOnline;

  await player.press(2);
  expect(actions).toEqual([['press', { key, questionId: 2 }]]);
});

test('a press whose answer is cut off by a lost connection fails at once', async () => {
  const { openPage, actions, dropConnections } = startLobby({ loseAnswers: true });
  const player = await openPage();

  const press = player.press(1);
  await vi.waitUntil(() => actions.length === 1);
  dropConnections();

  await expect(press).rejects.toThrow('disconnected');
});
