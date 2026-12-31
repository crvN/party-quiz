import { expect, test } from 'vitest';
import { createGame } from './index.js';

const questionSet = `# Раунд 1

## Кіно 90-х
100: Як звали корабель, на якому пливли Джек і Роуз?
= Титанік

200: Хто зіграв Нео в «Матриці»?
= Кіану Рівз (досить прізвища)

## Музика
150: Хто написав «Щедрик»?
= Микола Леонтович

# Раунд 2

## Космос
500: Яка планета найбільша?
= Юпітер

# Фінал
Натяк: Космос
Питання: Яка планета обертається навколо Сонця «лежачи на боці»?
= Уран
`;

const access = { roomCode: '4821', hostKey: 'host-key' };

function openLobby() {
  const result = createGame(questionSet, access);
  if (!result.ok) throw new Error('The question set was rejected');
  return result.game;
}

test('a new lobby invites the host, and the TV sees nothing of the questions but their counts', () => {
  // An exact match: any question or answer in the view fails the test.
  expect(openLobby().tvView()).toEqual({
    screen: 'tv',
    phase: 'lobby',
    invite: { to: 'host', hostKey: 'host-key' },
    roundCount: 2,
    questionCount: 4,
    players: [],
  });
});

test('once the host has joined, the TV invites the players and drops the key of the host', () => {
  const game = openLobby();

  game.joinHost();

  expect(game.tvView()).toMatchObject({ invite: { to: 'players', roomCode: '4821' } });
  expect(JSON.stringify(game.tvView())).not.toContain('host-key');
});

test('a player who joins appears on the TV and on the phone of the host', () => {
  const game = openLobby();
  game.joinHost();

  const olia = game.joinPlayer('Оля');
  game.joinPlayer('Тарас');

  if (!olia.ok) throw new Error('The player was refused');
  expect(olia.player.view()).toEqual({ screen: 'play', phase: 'lobby', name: 'Оля' });
  expect(game.tvView()).toMatchObject({ players: ['Оля', 'Тарас'] });
  expect(game.hostView()).toEqual({
    screen: 'host',
    phase: 'lobby',
    roomCode: '4821',
    players: ['Оля', 'Тарас'],
    startRefusal: null,
  });
});

test('extra spaces in a name are dropped', () => {
  const game = openLobby();

  game.joinPlayer('  Оля   К ');

  expect(game.tvView()).toMatchObject({ players: ['Оля К'] });
});

test.each([
  ['empty', '   ', 'Введіть імʼя'],
  ['longer than 20 characters', 'О'.repeat(21), 'Імʼя задовге: до 20 символів'],
])('a name that is %s is refused with a reason', (_, name, reason) => {
  const game = openLobby();

  expect(game.joinPlayer(name)).toEqual({ ok: false, reason });
  expect(game.tvView()).toMatchObject({ players: [] });
});

test.each(['Оля', 'оля', ' ОЛЯ '])('the name %j is refused when Оля is already in the game', (name) => {
  const game = openLobby();
  game.joinPlayer('Оля');

  expect(game.joinPlayer(name)).toEqual({
    ok: false,
    reason: 'Це імʼя вже зайняте. Оберіть інше.',
  });
  expect(game.tvView()).toMatchObject({ players: ['Оля'] });
});

test('a game takes 10 players and tells the next one that it is full', () => {
  const game = openLobby();
  for (let number = 1; number <= 10; number += 1) {
    expect(game.joinPlayer(`Гравець ${number}`).ok).toBe(true);
  }

  expect(game.joinPlayer('Оля')).toEqual({ ok: false, reason: 'Гра заповнена' });
  expect(game.tvView()).toMatchObject({ players: { length: 10 } });
});

test('the host can start the game only when there are 2 players', () => {
  const game = openLobby();
  game.joinHost();
  game.joinPlayer('Оля');
  const reason = 'Щоб почати, потрібно щонайменше 2 гравці';

  expect(game.hostView()).toMatchObject({ phase: 'lobby', startRefusal: reason });
  expect(game.start()).toEqual({ ok: false, reason });
  expect(game.tvView()).toMatchObject({ phase: 'lobby' });

  game.joinPlayer('Тарас');

  expect(game.hostView()).toMatchObject({ phase: 'lobby', startRefusal: null });
  expect(game.start()).toEqual({ ok: true });
});

test('a started game shows the first round on every screen', () => {
  const game = openLobby();
  game.joinHost();
  const olia = game.joinPlayer('Оля');
  game.joinPlayer('Тарас');
  if (!olia.ok) throw new Error('The player was refused');

  game.start();

  // Exact matches: any question or answer in a view fails the test.
  expect(game.tvView()).toEqual({ screen: 'tv', phase: 'round', roundName: 'Раунд 1' });
  expect(game.hostView()).toEqual({ screen: 'host', phase: 'round', roundName: 'Раунд 1' });
  expect(olia.player.view()).toEqual({
    screen: 'play',
    phase: 'round',
    name: 'Оля',
    roundName: 'Раунд 1',
  });
});

test('starting a game that has already started changes nothing', () => {
  const game = openLobby();
  game.joinPlayer('Оля');
  game.joinPlayer('Тарас');
  game.start();
  const before = game.tvView();

  expect(game.start()).toEqual({ ok: true });
  expect(game.tvView()).toEqual(before);
});

const final = `# Фінал
Натяк: Космос
Питання: Яка планета найменша?
= Меркурій`;

/** A correct set; each case below breaks it in one place. Line 5 is the first answer. */
const lines = [
  '# Раунд 1',
  '',
  '## Кіно',
  '100: Перше питання?',
  '= Перша відповідь',
  '200: Друге питання?',
  '= Друга відповідь',
  ...final.split('\n'),
];

/** Replaces `count` lines, starting at the 1-based line number, with the given ones. */
const broken = (line: number, count: number, ...replacement: string[]) =>
  lines.toSpliced(line - 1, count, ...replacement).join('\n');

test.each([
  ['no answer', broken(5, 1), 4, 'Питання без відповіді'],
  ['an empty answer', broken(5, 1, '='), 5, 'Порожня відповідь'],
  ['only a note as the answer', broken(5, 1, '= (нотатка)'), 5, 'Порожня відповідь'],
  ['no answer to the last question of a round', broken(7, 1), 6, 'Питання без відповіді'],
  ['a second answer', broken(5, 1, '= Одна', '= Друга'), 6, 'Відповідь без питання'],
  ['no question text', broken(4, 1, '100:'), 4, 'Порожнє питання'],
  ['a price in words', broken(4, 1, 'сто: Питання?'), 4, 'Неправильна ціна: потрібне ціле число, більше за 0'],
  ['a zero price', broken(4, 1, '0: Питання?'), 4, 'Неправильна ціна: потрібне ціле число, більше за 0'],
  ['a negative price', broken(4, 1, '-100: Питання?'), 4, 'Неправильна ціна: потрібне ціле число, більше за 0'],
  ['a fractional price', broken(4, 1, '1.5: Питання?'), 4, 'Неправильна ціна: потрібне ціле число, більше за 0'],
  ['no price', broken(4, 1, ': Питання?'), 4, 'Неправильна ціна: потрібне ціле число, більше за 0'],
  ['a question outside a category', broken(3, 1), 3, 'Питання поза категорією'],
  ['a category outside a round', broken(1, 1), 2, 'Категорія поза раундом'],
  ['a round with no categories', broken(1, 0, '# Порожній'), 1, 'Порожній раунд'],
  ['a category with no questions', broken(3, 0, '## Порожня'), 3, 'Порожня категорія'],
  ['a round with no name', broken(1, 1, '#'), 1, 'Раунд без назви'],
  ['a category with no name', broken(3, 1, '##'), 3, 'Категорія без назви'],
  ['a line of an unknown kind', broken(2, 1, 'просто текст'), 2, 'Незрозумілий рядок'],
  ['no rounds', final, 1, 'Немає жодного раунду'],
  ['no final', lines.slice(0, 7).join('\n'), 7, 'Немає фіналу'],
  ['a round after the final', `${lines.join('\n')}\n# Раунд 2\n## Музика\n100: Питання?\n= Так`, 8, 'Фінал має бути останнім'],
  ['two finals', `${lines.join('\n')}\n${final}`, 12, 'Фінал може бути лише один'],
  ['a category in the final', broken(9, 0, '## Космос'), 9, 'У фіналі немає категорій'],
  ['no hint in the final', broken(9, 1), 8, 'У фіналі немає натяку'],
  ['an empty hint', broken(9, 1, 'Натяк:'), 9, 'Порожній натяк'],
  ['no question in the final', broken(10, 2), 8, 'У фіналі немає питання'],
  ['no answer in the final', broken(11, 1), 10, 'Питання без відповіді'],
  ['two hints', broken(9, 0, 'Натяк: Музика'), 10, 'Натяк може бути лише один'],
  ['two final questions', broken(12, 0, 'Питання: Друге?', '= Так'), 12, 'Питання у фіналі може бути лише одне'],
  ['no colon after the price', broken(4, 1, '100 Питання?'), 4, 'Після ціни немає двокрапки'],
  ['a stray line with its own answer', broken(6, 0, 'Питання?', '= Так'), 6, 'Незрозумілий рядок'],
  ['only a stray line in a category', broken(3, 0, '## Музика', 'Питання?', '= Так'), 4, 'Незрозумілий рядок'],
  ['a question on two lines', broken(5, 0, 'продовження'), 5, 'Незрозумілий рядок'],
  ['a category with questions in the final', broken(12, 0, '## Космос', '100: Питання?', '= Так'), 12, 'У фіналі немає категорій'],
  ['the final written as a category', broken(8, 1, '## Фінал'), 8, 'Фінал починається з одного #'],
  ['brackets left open in an answer', broken(5, 1, '= Так (нотатка'), 5, 'Дужку не закрито'],
  ['a file in another encoding', broken(2, 2, '\uFFFD\uFFFD', '\uFFFD'), 2, 'Файл збережено не в UTF-8'],
])('a question set with %s opens no lobby and names the line', (_, source, line, reason) => {
  expect(createGame(source, access)).toEqual({ ok: false, errors: [{ line, reason }] });
});

test('reports every mistake in the file at once, in the order of lines', () => {
  const source = broken(4, 2, 'сто: Перше питання?').replace('Натяк: Космос\n', '');

  const result = createGame(source, access);

  if (result.ok) throw new Error('The question set was accepted');
  expect(result.errors.map(({ line }) => line)).toEqual([4, 4, 7]);
});

test('a mistake never quotes the file, because the TV shows it to everyone', () => {
  const result = createGame(broken(4, 1, 'Хто зіграв Нео: актор?'), access);

  expect(JSON.stringify(result)).not.toContain('Нео');
});

test('accepts a colon after the heading of the final', () => {
  expect(createGame(broken(8, 1, '# Фінал:'), access).ok).toBe(true);
});
