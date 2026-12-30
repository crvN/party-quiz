import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { createGame } from '@party-quiz/game';
import { MemoryRouter } from 'react-router';
import { expect, test, vi } from 'vitest';
import type { Connection } from '@/connection/connection';
import { ConnectionProvider } from '@/connection/ConnectionProvider';
import { createFakeConnection } from '@/connection/fakeConnection';
import { HostScreen } from './HostScreen';

const questionSet = `# Раунд 1
## Кіно
100: Як звали корабель?
= Титанік
# Фінал
Натяк: Космос
Питання: Яка планета найменша?
= Меркурій`;

function openLobby() {
  const result = createGame(questionSet, { roomCode: '4821', hostKey: 'host-key' });
  if (!result.ok) throw new Error('The question set was rejected');
  return result.game;
}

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
