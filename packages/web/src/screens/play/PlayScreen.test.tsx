import { act, fireEvent, render, screen } from '@testing-library/react';
import { createGame } from '@party-quiz/game';
import { MemoryRouter } from 'react-router';
import { expect, test, vi } from 'vitest';
import type { Connection } from '@/connection/connection';
import { ConnectionProvider } from '@/connection/ConnectionProvider';
import { createFakeConnection } from '@/connection/fakeConnection';
import { PlayScreen } from './PlayScreen';

const questionSet = `# Раунд 1
## Кіно
100: Як звали корабель?
= Титанік
# Фінал
Натяк: Космос
Питання: Яка планета найменша?
= Меркурій`;

/** Opens the phone of a player with a connection that runs the real game rules. */
function openPlayer(path: string, actions: Partial<Connection> = {}) {
  const result = createGame(questionSet, { roomCode: '4821', hostKey: 'host-key' });
  if (!result.ok) throw new Error('The question set was rejected');
  const { game } = result;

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
