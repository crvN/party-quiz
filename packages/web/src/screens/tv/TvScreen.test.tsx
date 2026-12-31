import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { createGame } from '@party-quiz/game';
import { expect, test } from 'vitest';
import type { Connection } from '@/connection/connection';
import { ConnectionProvider } from '@/connection/ConnectionProvider';
import { createFakeConnection } from '@/connection/fakeConnection';
import { access, openLobby, questionSet } from '@/dev/sampleGame';
import { TvScreen } from './TvScreen';

/** Opens the TV with a connection that runs the real game rules instead of a server. */
function openTv(openGame?: Connection['openGame']) {
  const connection = createFakeConnection(true, {
    openGame:
      openGame ??
      (async (file) => {
        const result = createGame(await file.text(), access);
        if (!result.ok) return result;
        connection.setView(result.game.tvView());
        return { ok: true };
      }),
  });
  render(
    <ConnectionProvider connection={connection}>
      <TvScreen />
    </ConnectionProvider>,
  );
  return connection;
}

function chooseFile(text: string) {
  const file = new File([text], 'set.md');
  fireEvent.change(screen.getByLabelText('Нова гра'), { target: { files: [file] } });
}

test('a correct file turns the start screen into a lobby with the counts', async () => {
  openTv();

  chooseFile(questionSet);

  expect(await screen.findByText('Раундів: 1')).toBeTruthy();
  expect(screen.getByText('Питань: 2')).toBeTruthy();
  expect(screen.queryByLabelText('Нова гра')).toBe(null);
});

test('a file with a mistake shows its line and reason, and a corrected one can follow', async () => {
  openTv();

  chooseFile(questionSet.replace('= Титанік\n', ''));

  const alert = await screen.findByRole('alert');
  expect(alert.textContent).toContain('Рядок 3: Питання без відповіді');

  chooseFile(questionSet);

  expect(await screen.findByText('Раундів: 1')).toBeTruthy();
  expect(screen.queryByRole('alert')).toBe(null);
});

test('says so when the file could not be sent', async () => {
  openTv(() => Promise.reject(new Error('503')));

  chooseFile(questionSet);

  expect((await screen.findByRole('alert')).textContent).toBe(
    'Не вдалося завантажити файл. Спробуйте ще раз.',
  );
});

test('a new game cannot be started without a connection', () => {
  const connection = openTv();
  const input = screen.getByLabelText<HTMLInputElement>('Нова гра');
  expect(input.disabled).toBe(false);

  act(() => connection.setOnline(false));

  expect(input.disabled).toBe(true);
});

test('the lobby shows the QR code of the host, then the one for players with the room code', () => {
  const connection = openTv();
  const game = openLobby();

  act(() => connection.setView(game.tvView()));

  expect(screen.getByRole('img', { name: 'QR-код хоста' })).toBeTruthy();
  expect(screen.queryByText('4821')).toBe(null);

  game.joinHost();
  act(() => connection.setView(game.tvView()));

  expect(screen.queryByRole('img', { name: 'QR-код хоста' })).toBe(null);
  expect(screen.getByRole('img', { name: 'QR-код гравців' })).toBeTruthy();
  expect(screen.getByText('4821')).toBeTruthy();
});

test('the lobby lists the players who joined', () => {
  const connection = openTv();
  const game = openLobby();
  game.joinHost();
  game.joinPlayer('Оля');
  game.joinPlayer('Тарас');

  act(() => connection.setView(game.tvView()));

  const names = within(screen.getByRole('list', { name: 'Гравці' })).getAllByRole('listitem');
  expect(names.map((item) => item.textContent)).toEqual(['Оля', 'Тарас']);
});

test('once the game starts, the TV shows the first round instead of the lobby', () => {
  const connection = openTv();
  const game = openLobby();
  game.joinPlayer('Оля');
  game.joinPlayer('Тарас');
  game.start();

  act(() => connection.setView(game.tvView()));

  expect(screen.getByRole('heading', { name: 'Раунд 1' })).toBeTruthy();
  expect(screen.queryByRole('img')).toBe(null);
});
