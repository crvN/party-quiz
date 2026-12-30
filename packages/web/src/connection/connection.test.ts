// @vitest-environment node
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
