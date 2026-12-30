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

/** A stand-in for the game server that lets in one host and any player of room 4821. */
function startLobby() {
  const { server, url } = startServer();
  const watched: unknown[] = [];
  server.on('connection', (socket) => {
    socket.on('join-host', (key, answer) =>
      answer(key === 'link' ? { ok: true, key: 'host-phone' } : { ok: false, reason: 'Ні' }),
    );
    socket.on('join-player', ({ roomCode, name }, answer) =>
      answer(roomCode === '4821' ? { ok: true, key: `phone of ${name}` } : { ok: false, reason: 'Ні' }),
    );
    socket.on('watch', (key) => {
      watched.push(key);
      socket.emit('view', { screen: 'play', phase: 'lobby', name: String(key) });
    });
  });

  /** Opens a page in the browser that owns the storage. */
  const openPage = async (storage = createStorage()) => {
    const socket = io(url, { forceNew: true });
    onTestFinished(() => {
      socket.disconnect();
    });
    const connection = createConnection(socket, { storage });
    await vi.waitUntil(connection.isOnline);
    return connection;
  };
  return { watched, openPage };
}

test('a phone that joined gets its view', async () => {
  const { openPage } = startLobby();
  const player = await openPage();
  const host = await openPage();

  expect(await player.joinPlayer('4821', 'Оля')).toEqual({ ok: true });
  expect(await host.joinHost('link')).toEqual({ ok: true });

  await vi.waitUntil(() => player.getView() && host.getView());
  expect(player.getView()).toMatchObject({ name: 'phone of Оля' });
  expect(host.getView()).toMatchObject({ name: 'host-phone' });
});

test('a refused phone learns the reason and stays out of the game', async () => {
  const { openPage, watched } = startLobby();
  const connection = await openPage();

  expect(await connection.joinPlayer('0000', 'Оля')).toEqual({ ok: false, reason: 'Ні' });
  expect(await connection.joinHost('4821')).toEqual({ ok: false, reason: 'Ні' });
  expect(watched).toEqual([]);
});

test.each([
  ['the same code', '4821'],
  ['no code', ''],
])('a reloaded page with %s in its address returns with the saved key', async (_, code) => {
  const { openPage, watched } = startLobby();
  const storage = createStorage();
  await (await openPage(storage)).joinPlayer('4821', 'Оля');

  const reloaded = await openPage(storage);
  reloaded.resume('player', code);
  await vi.waitUntil(() => reloaded.getView());

  expect(watched).toEqual(['phone of Оля', 'phone of Оля']);
});

test('a saved key is not used for another game or another role', async () => {
  const { openPage, watched } = startLobby();
  const storage = createStorage();
  await (await openPage(storage)).joinPlayer('4821', 'Оля');

  const reloaded = await openPage(storage);
  reloaded.resume('player', '1111');
  reloaded.resume('host', '');
  await reloaded.joinPlayer('4821', 'Тарас');
  await vi.waitUntil(() => reloaded.getView());

  expect(watched).toEqual(['phone of Оля', 'phone of Тарас']);
});
