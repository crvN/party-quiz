import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { expect, test, vi } from 'vitest';
import type { Connection } from '@/connection/connection';
import { ConnectionProvider } from '@/connection/ConnectionProvider';
import { createFakeConnection } from '@/connection/fakeConnection';
import { openLobby, startGame } from '@/dev/sampleGame';
import { HostScreen } from './HostScreen';

function openHost(path: string, actions: Partial<Connection> = {}) {
  const connection = createFakeConnection(true, actions);
  render(
    <ConnectionProvider connection={connection}>
      <MemoryRouter initialEntries={[path]}>
        <HostScreen />
      </MemoryRouter>
    </ConnectionProvider>,
  );
  return connection;
}

test('the host joins with the key from the link and then sees the players', async () => {
  const game = openLobby();
  const joinHost = vi.fn<Connection['joinHost']>(async () => {
    game.joinHost();
    connection.setView(game.hostView());
    return { ok: true };
  });
  const connection = openHost('/host#host-key', { joinHost });

  fireEvent.click(screen.getByRole('button', { name: 'Вести гру' }));

  expect(await screen.findByText('Поки нікого')).toBeTruthy();
  expect(joinHost.mock.calls).toEqual([['host-key']]);

  game.joinPlayer('Оля');
  act(() => connection.setView(game.hostView()));

  expect(within(screen.getByRole('list', { name: 'Гравці' })).getByText('Оля')).toBeTruthy();
  expect(screen.queryByText('Поки нікого')).toBe(null);
});

test('without a key in the address there is no way to join as the host', () => {
  openHost('/host');

  expect(screen.queryByRole('button')).toBe(null);
  expect(screen.getByText('Відскануйте QR-код хоста на телевізорі.')).toBeTruthy();
});

test('a refused host sees the reason', async () => {
  openHost('/host#old', { joinHost: async () => ({ ok: false, reason: 'Посилання не діє' }) });

  fireEvent.click(screen.getByRole('button', { name: 'Вести гру' }));

  expect((await screen.findByRole('alert')).textContent).toBe('Посилання не діє');
});

test('the page asks to return to the game of its link', () => {
  const resume = vi.fn<Connection['resume']>();

  openHost('/host#host-key', { resume });

  expect(resume).toHaveBeenCalledWith('host', 'host-key');
});

const startButton = () => screen.getByRole<HTMLButtonElement>('button', { name: 'Почати гру' });

test('the host starts the game once there are enough players', async () => {
  const game = openLobby();
  game.joinPlayer('Оля');
  const connection = openHost('/host#host-key', {
    startGame: async () => {
      const reply = game.start();
      connection.setView(game.hostView());
      return reply;
    },
  });
  act(() => connection.setView(game.hostView()));

  expect(startButton().disabled).toBe(true);
  expect(screen.getByText('Щоб почати, потрібно щонайменше 2 гравці')).toBeTruthy();

  game.joinPlayer('Тарас');
  act(() => connection.setView(game.hostView()));
  expect(screen.queryByText('Щоб почати, потрібно щонайменше 2 гравці')).toBe(null);
  fireEvent.click(startButton());

  expect(await screen.findByRole('heading', { name: 'Раунд 1' })).toBeTruthy();
});

test('the host cannot start without a connection, and may try again after a lost answer', async () => {
  const game = openLobby();
  game.joinPlayer('Оля');
  game.joinPlayer('Тарас');
  const connection = openHost('/host#host-key', {
    startGame: () => Promise.reject(new Error('timeout')),
  });
  act(() => connection.setView(game.hostView()));

  act(() => connection.setOnline(false));
  expect(startButton().disabled).toBe(true);
  act(() => connection.setOnline(true));
  fireEvent.click(startButton());
  expect(startButton().disabled).toBe(true);

  expect((await screen.findByRole('alert')).textContent).toBe(
    'Сервер не відповідає. Спробуйте ще раз.',
  );
  expect(startButton().disabled).toBe(false);
});

type Actions = Pick<
  Connection,
  'openQuestion' | 'returnQuestion' | 'closeQuestion' | 'showBoard' | 'markCorrect' | 'markWrong'
>;

/** The phone of a host who has started a game, with a connection that runs the real rules. */
function openBoard(replaced: Partial<Actions> = {}) {
  const { game, olia, taras } = startGame();
  /** Sends the phone its view after something has happened in the game. */
  const update = () => act(() => connection.setView(game.hostView()));
  const run = (action: keyof Actions) => async (questionId: number, attemptId = NaN) => {
    const reply = game[action](questionId, attemptId);
    connection.setView(game.hostView());
    return reply;
  };
  const openQuestion = vi.fn(run('openQuestion'));
  const connection = openHost('/host#host-key', {
    openQuestion,
    returnQuestion: run('returnQuestion'),
    closeQuestion: run('closeQuestion'),
    showBoard: run('showBoard'),
    markCorrect: run('markCorrect'),
    markWrong: run('markWrong'),
    ...replaced,
  });
  update();
  return { connection, openQuestion, game, olia, taras, update };
}

const button = (name: string) => screen.getByRole<HTMLButtonElement>('button', { name });
const click = (name: string) => fireEvent.click(button(name));

test('the host looks at a question alone, and may go back without opening it', () => {
  const { openQuestion } = openBoard();

  click('Кіно, 200');

  expect(screen.getByRole('heading', { name: 'Хто зіграв Нео?' })).toBeTruthy();
  expect(screen.getByText('Кіану Рівз')).toBeTruthy();
  expect(screen.getByText('досить прізвища')).toBeTruthy();

  click('Назад');

  expect(button('Кіно, 200').disabled).toBe(false);
  expect(openQuestion).not.toHaveBeenCalled();
});

test('the host opens a question, closes it and returns to a board where it is played', async () => {
  openBoard();

  click('Кіно, 200');
  click('Відкрити');
  expect(await screen.findByText('Питання на телевізорі')).toBeTruthy();
  expect(screen.getByText('Кіану Рівз')).toBeTruthy();
  expect(screen.getByText('досить прізвища')).toBeTruthy();

  click('Закрити питання');
  expect(await screen.findByText('Відповідь на телевізорі')).toBeTruthy();

  click('До дошки');
  expect(await screen.findByRole('heading', { name: 'Раунд 1' })).toBeTruthy();
  expect(button('Кіно, 200').disabled).toBe(true);
  expect(button('Кіно, 100').disabled).toBe(false);
});

test('the host returns a question opened by mistake', async () => {
  openBoard();
  click('Кіно, 200');
  click('Відкрити');
  await screen.findByText('Питання на телевізорі');

  click('Повернути на дошку');

  expect(await screen.findByRole('heading', { name: 'Раунд 1' })).toBeTruthy();
  expect(button('Кіно, 200').disabled).toBe(false);
});

test('without a connection the host cannot open a question, but can go back', () => {
  const { connection } = openBoard();
  click('Кіно, 200');

  act(() => connection.setOnline(false));

  expect(button('Відкрити').disabled).toBe(true);
  expect(button('Назад').disabled).toBe(false);
});

test('while an action is on its way no other can be sent, and a lost answer allows another try', async () => {
  let fail = () => {};
  openBoard({
    closeQuestion: () =>
      new Promise((_, reject) => {
        fail = () => reject(new Error('timeout'));
      }),
  });
  click('Кіно, 200');
  click('Відкрити');
  await screen.findByText('Питання на телевізорі');

  click('Закрити питання');
  expect(button('Закрити питання').disabled).toBe(true);
  expect(button('Повернути на дошку').disabled).toBe(true);

  fail();
  expect((await screen.findByRole('alert')).textContent).toBe(
    'Сервер не відповідає. Спробуйте ще раз.',
  );
  expect(button('Закрити питання').disabled).toBe(false);
});

test('the host judges attempts one by one until the question is closed', async () => {
  const { olia, taras, update } = openBoard();
  click('Кіно, 200');
  click('Відкрити');
  await screen.findByText('Питання на телевізорі');
  expect(screen.queryByRole('button', { name: 'Правильно' })).toBe(null);

  taras.press(2);
  update();
  expect(screen.getByText('Відповідає Тарас')).toBeTruthy();
  expect(screen.getByText('Кіану Рівз')).toBeTruthy();
  expect(button('Повернути на дошку').disabled).toBe(false);
  expect(screen.queryByRole('button', { name: 'Закрити питання' })).toBe(null);

  click('Невірно');
  expect(await screen.findByText('Питання на телевізорі')).toBeTruthy();
  expect(taras.view()).toMatchObject({ score: -200 });
  expect(screen.queryByRole('button', { name: 'Повернути на дошку' })).toBe(null);

  olia.press(2);
  update();
  expect(screen.queryByRole('button', { name: 'Повернути на дошку' })).toBe(null);
  click('Правильно');

  expect(await screen.findByText('Відповідь на телевізорі')).toBeTruthy();
  expect(olia.view()).toMatchObject({ score: 200 });
});

test('a host who closes the question just after a press is asked to judge it first', async () => {
  const { taras } = openBoard();
  click('Кіно, 200');
  click('Відкрити');
  await screen.findByText('Питання на телевізорі');

  // The phone of the host does not know about the press yet.
  taras.press(2);
  click('Закрити питання');

  expect((await screen.findByRole('alert')).textContent).toBe('Спершу оцініть спробу');
  expect(screen.getByText('Відповідає Тарас')).toBeTruthy();
});

test('a verdict cannot be sent without a connection or while another is on its way', async () => {
  const { taras, connection, update } = openBoard({ markWrong: () => new Promise(() => {}) });
  click('Кіно, 200');
  click('Відкрити');
  await screen.findByText('Питання на телевізорі');
  taras.press(2);
  update();

  act(() => connection.setOnline(false));
  expect(button('Правильно').disabled).toBe(true);
  expect(button('Невірно').disabled).toBe(true);

  act(() => connection.setOnline(true));
  click('Невірно');
  expect(button('Правильно').disabled).toBe(true);
  expect(button('Невірно').disabled).toBe(true);
  expect(button('Повернути на дошку').disabled).toBe(true);
});
