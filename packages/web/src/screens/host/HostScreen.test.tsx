import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { expect, test, vi } from 'vitest';
import type { Connection } from '@/connection/connection';
import { ConnectionProvider } from '@/connection/ConnectionProvider';
import { createFakeConnection } from '@/connection/fakeConnection';
import { openLobby } from '@/dev/sampleGame';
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
