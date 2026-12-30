import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import type { TvView } from '@party-quiz/game';
import { io } from 'socket.io-client';
import { expect, onTestFinished, test, vi } from 'vitest';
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

/** Connects one screen and remembers the last view it received. */
function connectScreen(url: string) {
  const socket = io(url, { forceNew: true, reconnection: false });
  onTestFinished(() => {
    socket.disconnect();
  });
  const views: unknown[] = [];
  socket.on('view', (view) => views.push(view));
  return {
    watch: (key: unknown) => socket.emit('watch', key),
    joinHost: (hostKey: unknown) => socket.emitWithAck('join-host', hostKey),
    joinPlayer: (request: unknown) => socket.emitWithAck('join-player', request),
    lastView: () => views.at(-1),
    firstView: async () => {
      await vi.waitUntil(() => views.length > 0);
      return views[0];
    },
  };
}

/** What a newly connected screen with the given key sees. */
function firstView(url: string, key: unknown) {
  const screen = connectScreen(url);
  screen.watch(key);
  return screen.firstView();
}

/** Opens a game and leaves its TV connected. */
async function openGame(url: string) {
  const response = await uploadQuestionSet(url, await readFile(demoSet, 'utf8'));
  const { tvKey }: { tvKey: string } = await response.json();
  const tv = connectScreen(url);
  tv.watch(tvKey);
  const { invite } = (await tv.firstView()) as TvView;
  if (invite.to !== 'host') throw new Error('A new game must invite the host');
  return { tv, tvKey, hostKey: invite.hostKey };
}

/** Opens a game that the host has joined. */
async function openGameWithHost(url: string) {
  const { tv, tvKey, hostKey } = await openGame(url);
  const host = connectScreen(url);
  const { key } = await host.joinHost(hostKey);
  host.watch(key);
  const { roomCode } = (await host.firstView()) as { roomCode: string };
  return { tv, tvKey, host, roomCode, phoneKey: key };
}

test('uploading the demo question set opens a lobby that the TV can watch', async () => {
  const url = await startServer();

  const response = await uploadQuestionSet(url, await readFile(demoSet, 'utf8'));

  expect(response.status).toBe(201);
  const { tvKey } = await response.json();
  expect(await firstView(url, tvKey)).toEqual({
    screen: 'tv',
    phase: 'lobby',
    invite: { to: 'host', hostKey: expect.any(String) },
    roundCount: 2,
    questionCount: 14,
    players: [],
  });
});

test('two uploads open two separate lobbies', async () => {
  const url = await startServer();
  const text = await readFile(demoSet, 'utf8');

  const first = await (await uploadQuestionSet(url, text)).json();
  const second = await (await uploadQuestionSet(url, text)).json();

  const views = [await firstView(url, first.tvKey), await firstView(url, second.tvKey)];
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

  expect(await firstView(url, key)).toBe(null);
});

test('the host joins with the key from the TV, which then shows the room code instead', async () => {
  const url = await startServer();
  const { tv, hostKey } = await openGame(url);
  const phone = connectScreen(url);

  const reply = await phone.joinHost(hostKey);
  phone.watch(reply.key);

  expect(reply).toEqual({ ok: true, key: expect.any(String) });
  expect(reply.key).not.toBe(hostKey);
  expect(await phone.firstView()).toEqual({
    screen: 'host',
    phase: 'lobby',
    roomCode: expect.stringMatching(/^\d{4}$/),
    players: [],
  });
  const { roomCode } = (await phone.firstView()) as { roomCode: string };
  await vi.waitFor(() =>
    expect(tv.lastView()).toMatchObject({ invite: { to: 'players', roomCode } }),
  );
});

test('nobody becomes the host with the room code, a used key or junk', async () => {
  const url = await startServer();
  const { tv, hostKey } = await openGame(url);
  await connectScreen(url).joinHost(hostKey);
  await vi.waitFor(() => expect(tv.lastView()).toMatchObject({ invite: { to: 'players' } }));
  const { roomCode } = (tv.lastView() as { invite: { roomCode: string } }).invite;
  const stranger = connectScreen(url);

  for (const key of [roomCode, hostKey, undefined, null, { a: 1 }]) {
    expect(await stranger.joinHost(key)).toEqual({
      ok: false,
      reason: 'Це посилання не діє. Відскануйте QR-код хоста на телевізорі.',
    });
  }
});

test('a player joins with the room code and appears on the TV and on the phone of the host', async () => {
  const url = await startServer();
  const { tv, host, roomCode } = await openGameWithHost(url);
  const phone = connectScreen(url);

  const reply = await phone.joinPlayer({ roomCode, name: 'Оля' });
  phone.watch(reply.key);

  expect(reply).toEqual({ ok: true, key: expect.any(String) });
  expect(await phone.firstView()).toEqual({ screen: 'play', phase: 'lobby', name: 'Оля' });
  await vi.waitFor(() => {
    expect(tv.lastView()).toMatchObject({ players: ['Оля'] });
    expect(host.lastView()).toMatchObject({ players: ['Оля'] });
  });
});

test('a player joins only the game whose code they entered', async () => {
  const url = await startServer();
  const first = await openGameWithHost(url);
  const second = await openGameWithHost(url);

  await connectScreen(url).joinPlayer({ roomCode: first.roomCode, name: 'Оля' });

  expect(await firstView(url, first.tvKey)).toMatchObject({ players: ['Оля'] });
  expect(await firstView(url, second.tvKey)).toMatchObject({ players: [] });
});

test('every phone gets its own key, which brings it back after a lost connection', async () => {
  const url = await startServer();
  const { roomCode, phoneKey } = await openGameWithHost(url);

  const olia = await connectScreen(url).joinPlayer({ roomCode, name: 'Оля' });
  const taras = await connectScreen(url).joinPlayer({ roomCode, name: 'Тарас' });

  expect(await firstView(url, olia.key)).toMatchObject({ screen: 'play', name: 'Оля' });
  expect(await firstView(url, taras.key)).toMatchObject({ screen: 'play', name: 'Тарас' });
  expect(await firstView(url, phoneKey)).toMatchObject({ screen: 'host' });
});

test.each([
  ['an unknown code', { roomCode: 'none', name: 'Оля' }],
  ['a code that is not text', { roomCode: 4821, name: 'Оля' }],
  ['nothing', undefined],
  ['null', null],
])('joining with %s is refused with a reason', async (_, request) => {
  const url = await startServer();
  await openGameWithHost(url);

  expect(await connectScreen(url).joinPlayer(request)).toEqual({
    ok: false,
    reason: 'Гри з таким кодом немає. Перевірте код на телевізорі.',
  });
});

test.each([['   '], [undefined]])('joining with the name %j is refused', async (name) => {
  const url = await startServer();
  const { roomCode } = await openGameWithHost(url);

  expect(await connectScreen(url).joinPlayer({ roomCode, name })).toEqual({
    ok: false,
    reason: 'Введіть імʼя',
  });
});
