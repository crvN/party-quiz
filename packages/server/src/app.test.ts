import { randomBytes } from 'node:crypto';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import type { InPhase, TvView } from '@party-quiz/game';
import { io } from 'socket.io-client';
import { beforeAll, expect, onTestFinished, test, vi } from 'vitest';
import { createApp } from './app.js';

// The first start loads NestJS and takes many times longer than the next ones. Here it has the
// longer time limit of a hook, so it does not use up the limit of whichever test comes first.
beforeAll(async () => {
  const app = await createApp(import.meta.dirname);
  await app.init();
  await app.close();
});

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

/** A new secret key, like the one every phone makes for itself. */
const phoneKey = () => randomBytes(16).toString('hex');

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
    joinHost: (request: unknown) => socket.emitWithAck('join-host', request),
    joinPlayer: (request: unknown) => socket.emitWithAck('join-player', request),
    startGame: (request: unknown) => socket.emitWithAck('start-game', request),
    /** Sends an action with a question number. */
    act: (action: string, request: unknown) => socket.emitWithAck(action, request),
    lastView: () => views.at(-1),
    allViews: () => views,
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
  const { invite } = (await tv.firstView()) as InPhase<TvView, 'lobby'>;
  if (invite.to !== 'host') throw new Error('A new game must invite the host');
  return { tv, tvKey, hostKey: invite.hostKey };
}

/** Opens a game that the host has joined. */
async function openGameWithHost(url: string) {
  const { tv, tvKey, hostKey } = await openGame(url);
  const host = connectScreen(url);
  const key = phoneKey();
  await host.joinHost({ hostKey, key });
  host.watch(key);
  const { roomCode } = (await host.firstView()) as { roomCode: string };
  return { tv, tvKey, host, roomCode, hostPhoneKey: key };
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
  const key = phoneKey();

  expect(await phone.joinHost({ hostKey, key })).toEqual({ ok: true });
  phone.watch(key);

  expect(await phone.firstView()).toEqual({
    screen: 'host',
    phase: 'lobby',
    roomCode: expect.stringMatching(/^\d{4}$/),
    players: [],
    startRefusal: 'Щоб почати, потрібно щонайменше 2 гравці',
  });
  const { roomCode } = (await phone.firstView()) as { roomCode: string };
  await vi.waitFor(() =>
    expect(tv.lastView()).toMatchObject({ invite: { to: 'players', roomCode } }),
  );
});

test('nobody becomes the host with the room code, a used key or junk', async () => {
  const url = await startServer();
  const { tv, hostKey } = await openGame(url);
  await connectScreen(url).joinHost({ hostKey, key: phoneKey() });
  await vi.waitFor(() => expect(tv.lastView()).toMatchObject({ invite: { to: 'players' } }));
  const { roomCode } = (tv.lastView() as { invite: { roomCode: string } }).invite;
  const stranger = connectScreen(url);

  for (const guess of [roomCode, hostKey, undefined, null, { a: 1 }]) {
    expect(await stranger.joinHost({ hostKey: guess, key: phoneKey() })).toEqual({
      ok: false,
      reason: 'Це посилання не діє. Відскануйте QR-код хоста на телевізорі.',
    });
  }
});

test('a player joins with the room code and appears on the TV and on the phone of the host', async () => {
  const url = await startServer();
  const { tv, host, roomCode } = await openGameWithHost(url);
  const phone = connectScreen(url);

  const key = phoneKey();

  expect(await phone.joinPlayer({ roomCode, name: 'Оля', key })).toEqual({ ok: true });
  phone.watch(key);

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

  await connectScreen(url).joinPlayer({ roomCode: first.roomCode, name: 'Оля', key: phoneKey() });

  expect(await firstView(url, first.tvKey)).toMatchObject({ players: ['Оля'] });
  expect(await firstView(url, second.tvKey)).toMatchObject({ players: [] });
});

test('the key of a phone brings it back after a lost connection', async () => {
  const url = await startServer();
  const { roomCode, hostPhoneKey } = await openGameWithHost(url);

  const [olia, taras] = [phoneKey(), phoneKey()];
  await connectScreen(url).joinPlayer({ roomCode, name: 'Оля', key: olia });
  await connectScreen(url).joinPlayer({ roomCode, name: 'Тарас', key: taras });

  expect(await firstView(url, olia)).toMatchObject({ screen: 'play', name: 'Оля' });
  expect(await firstView(url, taras)).toMatchObject({ screen: 'play', name: 'Тарас' });
  expect(await firstView(url, hostPhoneKey)).toMatchObject({ screen: 'host' });
});

test.each([
  ['an unknown code', { roomCode: 'none', name: 'Оля', key: phoneKey() }],
  ['a code that is not text', { roomCode: 4821, name: 'Оля', key: phoneKey() }],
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

  expect(await connectScreen(url).joinPlayer({ roomCode, name, key: phoneKey() })).toEqual({
    ok: false,
    reason: 'Введіть імʼя',
  });
});

test('a phone that missed the answer can ask again and keeps its place', async () => {
  const url = await startServer();
  const { hostKey, tvKey } = await openGame(url);
  const host = { hostKey, key: phoneKey() };
  await connectScreen(url).joinHost(host);

  expect(await connectScreen(url).joinHost(host)).toEqual({ ok: true });

  const { roomCode } = (await firstView(url, host.key)) as { roomCode: string };
  const player = { roomCode, name: 'Оля', key: phoneKey() };
  await connectScreen(url).joinPlayer(player);

  expect(await connectScreen(url).joinPlayer(player)).toEqual({ ok: true });
  expect(await firstView(url, tvKey)).toMatchObject({ players: ['Оля'] });
});

test.each([[undefined], ['1'], [{ a: 1 }]])('a phone with the weak key %j is refused', async (key) => {
  const url = await startServer();
  const { roomCode } = await openGameWithHost(url);
  const { tvKey, hostKey } = await openGame(url);
  const phone = connectScreen(url);
  const refusal = { ok: false, reason: 'Оновіть сторінку й спробуйте ще раз.' };

  expect(await phone.joinPlayer({ roomCode, name: 'Оля', key })).toEqual(refusal);
  expect(await phone.joinHost({ hostKey, key })).toEqual(refusal);
  expect(await firstView(url, tvKey)).toMatchObject({ invite: { to: 'host' } });
});

test.each([[undefined], [null], ['text']])('the message %j joins nobody', async (message) => {
  const url = await startServer();
  const phone = connectScreen(url);

  expect(await phone.joinPlayer(message)).toMatchObject({ ok: false });
  expect(await phone.joinHost(message)).toMatchObject({ ok: false });
});

test('the host starts the game, and every screen of it moves to the first round', async () => {
  const url = await startServer();
  const { tv, host, roomCode, hostPhoneKey } = await openGameWithHost(url);
  const [olia, taras] = [phoneKey(), phoneKey()];
  await host.joinPlayer({ roomCode, name: 'Оля', key: olia });
  await host.joinPlayer({ roomCode, name: 'Тарас', key: taras });
  const player = connectScreen(url);
  player.watch(olia);
  await player.firstView();

  expect(await host.startGame({ key: hostPhoneKey })).toEqual({ ok: true });

  await vi.waitFor(() => {
    expect(tv.lastView()).toMatchObject({ phase: 'board', roundName: 'Раунд 1' });
    expect(host.lastView()).toMatchObject({ phase: 'board', roundName: 'Раунд 1' });
    expect(player.lastView()).toMatchObject({ phase: 'round', score: 0 });
  });
  // A host that missed the answer may ask again.
  expect(await host.startGame({ key: hostPhoneKey })).toEqual({ ok: true });
});

test('nobody but the host starts the game', async () => {
  const url = await startServer();
  const { tvKey, host, roomCode, hostPhoneKey } = await openGameWithHost(url);
  const olia = phoneKey();
  await host.joinPlayer({ roomCode, name: 'Оля', key: olia });
  await host.joinPlayer({ roomCode, name: 'Тарас', key: phoneKey() });

  for (const request of [{ key: olia }, { key: tvKey }, { key: phoneKey() }, { key: 1 }, null]) {
    expect(await host.startGame(request)).toEqual({
      ok: false,
      reason: 'Керувати грою може лише хост',
    });
  }
  expect(await firstView(url, hostPhoneKey)).toMatchObject({ phase: 'lobby' });
});

/** Opens the first round with 2 players, of whom one has a connected phone. */
async function startGame(url: string) {
  const { tv, tvKey, host, roomCode, hostPhoneKey } = await openGameWithHost(url);
  const player = connectScreen(url);
  const playerKey = phoneKey();
  await player.joinPlayer({ roomCode, name: 'Оля', key: playerKey });
  player.watch(playerKey);
  await player.firstView();
  const otherPlayerKey = phoneKey();
  await host.joinPlayer({ roomCode, name: 'Тарас', key: otherPlayerKey });
  await host.startGame({ key: hostPhoneKey });
  await vi.waitFor(() => expect(tv.lastView()).toMatchObject({ phase: 'board' }));
  return { tv, tvKey, host, player, playerKey, otherPlayerKey, hostPhoneKey };
}

// Question 2 of the demo set is «Хто зіграв Нео в «Матриці»?», the answer has a note.
test('no answer reaches the TV or a player before the question is closed, and a note never does', async () => {
  const url = await startServer();
  const { tv, host, player, hostPhoneKey } = await startGame(url);
  const request = { key: hostPhoneKey, questionId: 2 };

  expect(await host.act('open-question', request)).toEqual({ ok: true });
  await vi.waitFor(() => expect(tv.lastView()).toMatchObject({ phase: 'question' }));

  // Everything both devices have received since they connected.
  const secrets = /Кіану|прізвища|Титанік/;
  expect(JSON.stringify(tv.lastView())).toContain('Хто зіграв Нео');
  expect(JSON.stringify([tv.allViews(), player.allViews()])).not.toMatch(secrets);
  expect(host.lastView()).toMatchObject({ question: { answer: 'Кіану Рівз' } });

  expect(await host.act('close-question', request)).toEqual({ ok: true });
  await vi.waitFor(() =>
    expect(tv.lastView()).toMatchObject({ phase: 'answer', answer: 'Кіану Рівз' }),
  );

  expect(await host.act('show-board', request)).toEqual({ ok: true });
  await vi.waitFor(() => expect(tv.lastView()).toMatchObject({ phase: 'board' }));
  expect(JSON.stringify(tv.allViews())).not.toContain('прізвища');
  expect(JSON.stringify(player.allViews())).not.toMatch(secrets);
});

test('the host returns a question opened by mistake to the board', async () => {
  const url = await startServer();
  const { tv, host, hostPhoneKey } = await startGame(url);
  const boardBefore = tv.lastView();
  const request = { key: hostPhoneKey, questionId: 2 };
  await host.act('open-question', request);
  await vi.waitFor(() => expect(tv.lastView()).toMatchObject({ phase: 'question' }));

  expect(await host.act('return-question', request)).toEqual({ ok: true });

  await vi.waitFor(() => expect(tv.lastView()).toEqual(boardBefore));
});

test('the host ends a round and opens the next one on every screen', async () => {
  const url = await startServer();
  const { tv, host, player, hostPhoneKey } = await startGame(url);

  expect(await host.act('end-round', { key: hostPhoneKey, roundNumber: 1 })).toEqual({ ok: true });

  await vi.waitFor(() => {
    expect(tv.lastView()).toMatchObject({ phase: 'scores', nextRoundName: 'Раунд 2' });
    expect(host.lastView()).toMatchObject({ phase: 'scores' });
    expect(player.lastView()).toMatchObject({ status: { kind: 'round-over' } });
  });

  for (const roundNumber of ['2', undefined, 1.5, 3]) {
    expect(await host.act('start-round', { key: hostPhoneKey, roundNumber })).toMatchObject({
      ok: false,
    });
  }
  expect(await host.act('start-round', { key: hostPhoneKey, roundNumber: 2 })).toEqual({ ok: true });

  await vi.waitFor(() => {
    expect(tv.lastView()).toMatchObject({ phase: 'board', roundName: 'Раунд 2' });
    expect(host.lastView()).toMatchObject({ phase: 'board', roundNumber: 2 });
    expect(player.lastView()).toMatchObject({ status: { kind: 'board' } });
  });
});

test('players press, the host judges, and every phone sees what came of it', async () => {
  const url = await startServer();
  const { host, player, playerKey, otherPlayerKey, hostPhoneKey } = await startGame(url);
  await host.act('open-question', { key: hostPhoneKey, questionId: 2 });

  expect(await player.act('press', { key: otherPlayerKey, questionId: 2 })).toEqual({ ok: true });
  expect(await player.act('press', { key: playerKey, questionId: 2 })).toEqual({ ok: true });

  await vi.waitFor(() =>
    expect(player.lastView()).toMatchObject({
      status: { kind: 'other-attempt', player: 'Тарас', lateBy: expect.any(Number) },
    }),
  );
  expect(host.lastView()).toMatchObject({ attempt: { id: 1, player: 'Тарас' } });
  const wrong = { key: hostPhoneKey, questionId: 2, attemptId: 1 };
  expect(await host.act('mark-wrong', wrong)).toEqual({ ok: true });
  await vi.waitFor(() => expect(player.lastView()).toMatchObject({ status: { kind: 'open' } }));

  await player.act('press', { key: playerKey, questionId: 2 });
  const correct = { key: hostPhoneKey, questionId: 2, attemptId: 2 };
  expect(await host.act('mark-correct', correct)).toEqual({ ok: true });

  await vi.waitFor(() =>
    expect(player.lastView()).toMatchObject({ score: 200, status: { kind: 'answer' } }),
  );
  expect(await firstView(url, otherPlayerKey)).toMatchObject({ score: -200 });
});

test('when the time is up, every screen learns it without any request', async () => {
  const url = await startServer();
  const { tv, host, player, playerKey, hostPhoneKey } = await startGame(url);
  // Only now: connecting needs real time.
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'] });
  onTestFinished(() => {
    vi.useRealTimers();
  });
  await host.act('open-question', { key: hostPhoneKey, questionId: 2 });
  await player.act('press', { key: playerKey, questionId: 2 });
  await vi.waitFor(() =>
    expect(tv.lastView()).toMatchObject({ answering: 'Оля', timeLeft: expect.any(Number) }),
  );

  vi.advanceTimersByTime(10_000);

  await vi.waitFor(() => {
    expect(tv.lastView()).toMatchObject({ phase: 'question', answering: null });
    expect(host.lastView()).toMatchObject({ phase: 'question', attempt: null });
    expect(player.lastView()).toMatchObject({ score: -200, status: { kind: 'out' } });
  });

  vi.advanceTimersByTime(30_000);

  await vi.waitFor(() => {
    expect(tv.lastView()).toMatchObject({ phase: 'answer', answer: 'Кіану Рівз' });
    expect(host.lastView()).toMatchObject({ phase: 'answer' });
    expect(player.lastView()).toMatchObject({ status: { kind: 'answer' } });
  });
});

test('only a player may press', async () => {
  const url = await startServer();
  const { tvKey, host, hostPhoneKey } = await startGame(url);
  await host.act('open-question', { key: hostPhoneKey, questionId: 1 });

  for (const key of [hostPhoneKey, tvKey, phoneKey(), undefined]) {
    expect(await host.act('press', { key, questionId: 1 })).toEqual({
      ok: false,
      reason: 'Відповідати можуть лише гравці',
    });
  }
  expect(await host.act('press', null)).toMatchObject({ ok: false });
  expect(await firstView(url, hostPhoneKey)).toMatchObject({ attempt: null });
});

const hostActions = [
  'start-round',
  'end-round',
  'open-question',
  'return-question',
  'close-question',
  'show-board',
  'mark-correct',
  'mark-wrong',
];

test.each(hostActions)('nobody but the host may ask for %s', async (action) => {
  const url = await startServer();
  const { tvKey, host, playerKey } = await startGame(url);

  for (const key of [playerKey, tvKey, phoneKey(), undefined]) {
    expect(await host.act(action, { key, questionId: 1, roundNumber: 1 })).toEqual({
      ok: false,
      reason: 'Керувати грою може лише хост',
    });
  }
  expect(await host.act(action, null)).toMatchObject({ ok: false });
  expect(await firstView(url, tvKey)).toMatchObject({ phase: 'board' });
});

test.each([['1'], [undefined], [[1]], [99]])('the question number %j opens nothing', async (questionId) => {
  const url = await startServer();
  const { tvKey, host, hostPhoneKey } = await startGame(url);

  expect(await host.act('open-question', { key: hostPhoneKey, questionId })).toEqual({
    ok: false,
    reason: 'Такого питання немає в цьому раунді',
  });
  expect(await firstView(url, tvKey)).toMatchObject({ phase: 'board' });
});

test('a screen that turns to another game stops receiving the old one', async () => {
  const url = await startServer();
  const { tv, roomCode } = await openGameWithHost(url);
  const watcher = connectScreen(url);
  const key = phoneKey();
  await watcher.joinPlayer({ roomCode, name: 'Оля', key });
  watcher.watch(key);
  await watcher.firstView();

  watcher.watch(null);
  await vi.waitFor(() => expect(watcher.lastView()).toBe(null));
  await connectScreen(url).joinPlayer({ roomCode, name: 'Тарас', key: phoneKey() });
  await vi.waitFor(() => expect(tv.lastView()).toMatchObject({ players: ['Оля', 'Тарас'] }));

  // An answer to a later message proves that no older view is still on its way.
  await watcher.joinPlayer(null);
  expect(watcher.lastView()).toBe(null);
});
