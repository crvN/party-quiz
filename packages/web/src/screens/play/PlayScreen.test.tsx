import { act, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, useLocation } from 'react-router';
import { expect, onTestFinished, test, vi } from 'vitest';
import type { Game } from '@party-quiz/game';
import type { Connection } from '@/connection/connection';
import { ConnectionProvider } from '@/connection/ConnectionProvider';
import { createFakeConnection } from '@/connection/fakeConnection';
import { openLobby, startGame } from '@/dev/sampleGame';
import { PlayScreen } from './PlayScreen';

function Address() {
  const { search } = useLocation();
  return <output>{search}</output>;
}

/** Opens the phone of a player with a connection that runs the real game rules. */
function openPlayer(path: string, actions: Partial<Connection> = {}) {
  const game = openLobby();

  const connection = createFakeConnection(true, {
    joinPlayer: async (roomCode, name) => {
      if (roomCode !== '4821') return { ok: false, reason: 'Гри з таким кодом немає' };
      const joined = game.joinPlayer(name);
      if (!joined.ok) return joined;
      connection.setView(joined.player.view());
      return { ok: true };
    },
    ...actions,
  });
  render(
    <ConnectionProvider connection={connection}>
      <MemoryRouter initialEntries={[path]}>
        <PlayScreen />
        <Address />
      </MemoryRouter>
    </ConnectionProvider>,
  );
  return connection;
}

const type = (label: string, value: string) =>
  fireEvent.change(screen.getByLabelText(label), { target: { value } });
const join = () => fireEvent.click(screen.getByRole('button', { name: 'Увійти' }));

test('after the QR code a player only needs to enter a name', async () => {
  openPlayer('/play?code=4821');

  type('Імʼя', 'Оля');
  join();

  expect(await screen.findByRole('heading', { name: 'Оля' })).toBeTruthy();
  expect(screen.getByText('Ви в грі. Чекаємо на початок.')).toBeTruthy();
});

test('a wrong code typed by hand gives a clear message and can be corrected', async () => {
  openPlayer('/play');

  type('Код кімнати', '0000');
  type('Імʼя', 'Оля');
  join();

  expect((await screen.findByRole('alert')).textContent).toBe('Гри з таким кодом немає');

  type('Код кімнати', '4821');
  join();

  expect(await screen.findByRole('heading', { name: 'Оля' })).toBeTruthy();
});

test('a code typed by hand goes to the address, so a reload returns to the same game', () => {
  openPlayer('/play?code=1111');

  type('Код кімнати', '4821');
  type('Імʼя', 'Оля');
  join();

  expect(screen.getByText('?code=4821')).toBeTruthy();
});

test('when the server forgets the game, the player can join another one', async () => {
  const connection = openPlayer('/play?code=4821');
  type('Імʼя', 'Оля');
  join();
  await screen.findByRole('heading', { name: 'Оля' });

  act(() => connection.setView(null));

  expect(screen.getByRole<HTMLButtonElement>('button', { name: 'Увійти' }).disabled).toBe(false);
});

test('says so when the server does not answer, and lets the player try again', async () => {
  openPlayer('/play?code=4821', { joinPlayer: () => Promise.reject(new Error('timeout')) });

  type('Імʼя', 'Оля');
  join();

  expect((await screen.findByRole('alert')).textContent).toBe(
    'Сервер не відповідає. Спробуйте ще раз.',
  );
  expect(screen.getByRole<HTMLButtonElement>('button', { name: 'Увійти' }).disabled).toBe(false);
});

test('a player cannot join twice while waiting, or without a connection', () => {
  const connection = openPlayer('/play?code=4821', { joinPlayer: () => new Promise(() => {}) });
  const button = screen.getByRole<HTMLButtonElement>('button', { name: 'Увійти' });

  act(() => connection.setOnline(false));
  expect(button.disabled).toBe(true);

  act(() => connection.setOnline(true));
  expect(button.disabled).toBe(false);

  type('Імʼя', 'Оля');
  join();
  expect(button.disabled).toBe(true);
});

test('the page asks to return to the game of its link', () => {
  const resume = vi.fn<Connection['resume']>();

  openPlayer('/play?code=4821', { resume });

  expect(resume).toHaveBeenCalledWith('player', '4821');
});

/** The phone of Оля in a started game with Тарас, with a connection that runs the real rules. */
function openRound(actions: Partial<Connection> = {}) {
  const { game, olia, taras } = startGame();
  const press = vi.fn<Connection['press']>(async (questionId) => {
    // The server never answers at once.
    await Promise.resolve();
    const reply = olia.press(questionId);
    connection.setView(olia.view());
    return reply;
  });
  const connection = openPlayer('/play?code=4821', { press, ...actions });
  /** Sends the phone its view after something has happened in the game. */
  const update = () => act(() => connection.setView(olia.view()));
  update();
  return { game, taras, connection, press, update };
}

const button = (name: string) => screen.getByRole<HTMLButtonElement>('button', { name });

/** The number of the attempt that the host is asked to judge. */
function attemptId(game: Game): number {
  const view = game.hostView();
  if (view.phase !== 'question' || !view.attempt) throw new Error('There is no attempt');
  return view.attempt.id;
}

test('between questions a player sees the name, the score and who chooses, and cannot press', () => {
  openRound();

  expect(screen.getByRole('heading', { name: 'Оля' })).toBeTruthy();
  expect(screen.getByText('0')).toBeTruthy();
  expect(screen.getByText('Обираєте ви')).toBeTruthy();
  expect(button('Відповісти').disabled).toBe(true);
});

test('between rounds a player learns that the round is over, and cannot press', () => {
  const { game, update } = openRound();

  game.endRound(1);
  update();

  expect(screen.getByText('Раунд 1 завершено')).toBeTruthy();
  expect(button('Відповісти').disabled).toBe(true);
});

test('a player presses, waits for the server, answers and is out after a mistake', async () => {
  const { game, press, update } = openRound();
  game.openQuestion(2);
  update();
  expect(screen.queryByText('Хто зіграв Нео?')).toBe(null);

  fireEvent.click(button('Відповісти'));
  expect(button('Надіслано…').disabled).toBe(true);
  expect(screen.queryByText('Ви перші')).toBe(null);

  expect(await screen.findByText('Ви перші')).toBeTruthy();
  expect(button('Відповісти').disabled).toBe(true);
  expect(press.mock.calls).toEqual([[2]]);

  game.markWrong(2, attemptId(game));
  update();

  expect(screen.getByText('-200')).toBeTruthy();
  expect(screen.getByText('Ваша відповідь неправильна')).toBeTruthy();
  expect(button('Відповісти').disabled).toBe(true);
});

test('a player who pressed too late sees by how much, and may press again after a mistake', async () => {
  vi.useFakeTimers({ toFake: ['Date'] });
  onTestFinished(() => {
    vi.useRealTimers();
  });
  const { game, taras, update } = openRound();
  game.openQuestion(2);
  update();
  taras.press(2);
  vi.setSystemTime(Date.now() + 84);

  // The phone does not know about the attempt of Тарас yet.
  fireEvent.click(button('Відповісти'));

  expect(await screen.findByText('Відповідає Тарас')).toBeTruthy();
  expect(screen.getByText('Ви пізніше на 84 мс')).toBeTruthy();
  expect(button('Відповісти').disabled).toBe(true);

  game.markWrong(2, attemptId(game));
  update();

  expect(button('Відповісти').disabled).toBe(false);
});

test('without a connection a player cannot press', () => {
  const { game, connection, update } = openRound();
  game.openQuestion(2);
  update();

  act(() => connection.setOnline(false));

  expect(button('Відповісти').disabled).toBe(true);
  expect(screen.getByText('Немає звʼязку')).toBeTruthy();
});

test('after a lost connection the server decides whether the button is active, not the old press', async () => {
  let loseConnection = () => {};
  const { game, connection, update } = openRound({
    press: () =>
      new Promise((_, reject) => {
        loseConnection = () => reject(new Error('disconnected'));
      }),
  });
  game.openQuestion(2);
  update();
  fireEvent.click(button('Відповісти'));
  expect(button('Надіслано…').disabled).toBe(true);

  await act(async () => {
    connection.setOnline(false);
    loseConnection();
  });
  expect(button('Відповісти').disabled).toBe(true);
  act(() => connection.setOnline(true));
  // The press never reached the server, so its view says that the question is still open.
  update();

  expect(button('Відповісти').disabled).toBe(false);
});

test('news about others does not make the button active while a press is on its way', () => {
  const { game, update } = openRound({ press: () => new Promise(() => {}) });
  game.openQuestion(2);
  update();
  fireEvent.click(button('Відповісти'));

  game.joinPlayer('Ніна');
  update();

  expect(button('Надіслано…').disabled).toBe(true);
});

test('when the server does not answer a press, the player may try again', async () => {
  const { game, update } = openRound({ press: () => Promise.reject(new Error('timeout')) });
  game.openQuestion(2);
  update();

  fireEvent.click(button('Відповісти'));

  expect((await screen.findByRole('alert')).textContent).toBe(
    'Сервер не відповідає. Спробуйте ще раз.',
  );
  expect(button('Відповісти').disabled).toBe(false);
});
