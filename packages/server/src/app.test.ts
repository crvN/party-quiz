import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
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
  expect(await response.json()).toEqual({ status: 'ok' });
});

const demoSet = resolve(import.meta.dirname, '../../../question-sets/demo.md');

function uploadQuestionSet(url: string, text: string) {
  return fetch(`${url}/games`, {
    method: 'POST',
    headers: { 'content-type': 'text/plain;charset=UTF-8' },
    body: text,
  });
}

/** Connects a TV with the given key and returns the first view it receives. */
async function viewOfTv(url: string, tvKey: unknown) {
  const socket = io(url, { forceNew: true, reconnection: false });
  onTestFinished(() => {
    socket.disconnect();
  });
  const view = new Promise((resolve) => socket.on('view', resolve));
  socket.emit('watch', tvKey);
  return view;
}

test('uploading the demo question set opens a lobby that the TV can watch', async () => {
  const url = await startServer();

  const response = await uploadQuestionSet(url, await readFile(demoSet, 'utf8'));

  expect(response.status).toBe(201);
  const { tvKey } = await response.json();
  expect(await viewOfTv(url, tvKey)).toEqual({
    phase: 'lobby',
    roomCode: expect.stringMatching(/^\d{4}$/),
    roundCount: 2,
    questionCount: 14,
  });
});

test('two uploads open two separate lobbies', async () => {
  const url = await startServer();
  const text = await readFile(demoSet, 'utf8');

  const first = await (await uploadQuestionSet(url, text)).json();
  const second = await (await uploadQuestionSet(url, text)).json();

  const views = [await viewOfTv(url, first.tvKey), await viewOfTv(url, second.tvKey)];
  expect(views[0]).not.toEqual(views[1]);
});

test('a question set with a mistake is refused with the line and the reason', async () => {
  const url = await startServer();
  const text = `# Раунд 1
## Кіно
100: Питання без відповіді?
# Фінал
Натяк: Космос
Питання: Яка планета найменша?
= Меркурій`;

  const response = await uploadQuestionSet(url, text);

  expect(response.status).toBe(422);
  expect(await response.json()).toEqual({
    errors: [{ line: 3, reason: 'Питання без відповіді' }],
  });
});

test('an empty file is refused with reasons, like any other wrong file', async () => {
  const url = await startServer();

  const response = await uploadQuestionSet(url, '');

  expect(response.status).toBe(422);
  expect((await response.json()).errors).not.toEqual([]);
});

test('an upload that is not text is refused', async () => {
  const url = await startServer();

  const response = await fetch(`${url}/games`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: '{"a":1}',
  });

  expect(response.status).toBe(415);
});

test.each(['unknown key', null, { a: 1 }])('a TV with a wrong key %j sees no game', async (key) => {
  const url = await startServer();

  expect(await viewOfTv(url, key)).toBe(null);
});
