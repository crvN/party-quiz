// @vitest-environment node
import { createServer } from 'node:http';
import { Server } from 'socket.io';
import { io } from 'socket.io-client';
import { expect, onTestFinished, test, vi } from 'vitest';
import { createConnection } from './connection';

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
  const connection = createConnection(socket);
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
  return { server, uploads, watched, connection: createConnection(socket, url) };
}

const view = { phase: 'lobby', roomCode: '4821', roundCount: 1, questionCount: 2 };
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
