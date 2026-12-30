import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { io } from 'socket.io-client';
import { expect, onTestFinished, test } from 'vitest';
import { createApp } from './app.js';

async function startServer() {
  const webRoot = await mkdtemp(join(tmpdir(), 'party-quiz-'));
  onTestFinished(() => rm(webRoot, { recursive: true }));
  await writeFile(join(webRoot, 'index.html'), '<title>Built frontend</title>');

  const app = await createApp(webRoot);
  onTestFinished(() => app.close());
  await app.listen(0, '127.0.0.1');
  return app.getUrl();
}

test.each(['/tv', '/host', '/play'])('serves the built frontend at %s', async (path) => {
  const url = await startServer();

  const response = await fetch(url + path);

  expect(response.status).toBe(200);
  expect(await response.text()).toContain('Built frontend');
});

test('accepts a screen connection', async () => {
  const url = await startServer();
  const socket = io(url, { forceNew: true, reconnection: false });
  onTestFinished(() => {
    socket.disconnect();
  });

  await new Promise<void>((resolve, reject) => {
    socket.on('connect', resolve);
    socket.on('connect_error', reject);
  });

  expect(socket.connected).toBe(true);
});

test('answers at /health once it is ready', async () => {
  const url = await startServer();

  const response = await fetch(`${url}/health`);

  expect(response.status).toBe(200);
  expect(await response.json()).toEqual({ status: 'broken on purpose' });
});
