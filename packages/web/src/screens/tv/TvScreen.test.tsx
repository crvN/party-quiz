import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { createGame } from '@party-quiz/game';
import { expect, onTestFinished, test, vi } from 'vitest';
import type { Connection } from '@/connection/connection';
import { ConnectionProvider } from '@/connection/ConnectionProvider';
import { createFakeConnection } from '@/connection/fakeConnection';
import { access, openLobby, questionSet, startGame, twoRounds } from '@/dev/sampleGame';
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

const textsIn = (list: string) =>
  within(screen.getByRole('list', { name: list }))
    .getAllByRole('listitem')
    .map((item) => item.textContent);

test('once the game starts, the TV shows the board, the scores and who chooses', () => {
  const connection = openTv();

  act(() => connection.setView(startGame().game.tvView()));

  expect(textsIn('Кіно')).toEqual(['100', '200']);
  expect(textsIn('Рахунок')).toEqual(['Оля0', 'Тарас0']);
  expect(screen.getByRole('heading', { name: /Обирає Оля$/ })).toBeTruthy();
});

test('the TV shows an open question, its answer once it is closed, then a board without it', () => {
  const connection = openTv();
  const { game } = startGame();
  const showNow = () => act(() => connection.setView(game.tvView()));

  game.openQuestion(2);
  showNow();
  expect(screen.getByRole('heading', { name: 'Хто зіграв Нео?' })).toBeTruthy();
  expect(screen.queryByText('Кіану Рівз')).toBe(null);

  game.closeQuestion(2);
  showNow();
  expect(screen.getByRole('heading', { name: 'Хто зіграв Нео?' })).toBeTruthy();
  expect(screen.getByText('Кіану Рівз')).toBeTruthy();

  game.showBoard(2);
  showNow();
  expect(textsIn('Кіно')).toEqual(['100', '']);
});

test('between rounds the TV shows the places of everyone and what comes next', () => {
  const connection = openTv();
  const { game, taras } = startGame(twoRounds);
  const showNow = () => act(() => connection.setView(game.tvView()));
  game.openQuestion(2);
  taras.press(2);
  game.markCorrect(2, 1);
  game.showBoard(2);

  game.endRound(1);
  showNow();

  expect(screen.getByRole('heading', { name: 'Раунд 1 завершено' })).toBeTruthy();
  expect(textsIn('Рахунок')).toEqual(['1Тарас200', '2Оля0']);
  expect(screen.getByText('Далі: Раунд 2')).toBeTruthy();

  game.startRound(2);
  game.endRound(2);
  showNow();

  expect(screen.getByText('Далі: фінал')).toBeTruthy();
});

test('a round with a name of its own is called a round when it is over', () => {
  const connection = openTv();
  const { game } = startGame(questionSet.replace('Раунд 1', 'Розминка'));
  game.endRound(1);

  act(() => connection.setView(game.tvView()));

  expect(screen.getByRole('heading', { name: 'Раунд «Розминка» завершено' })).toBeTruthy();
});

test('the TV counts down the time by itself, and at zero waits for the server', () => {
  vi.useFakeTimers();
  onTestFinished(() => {
    vi.useRealTimers();
  });
  const connection = openTv();
  const { game, taras } = startGame();
  const showNow = () => act(() => connection.setView(game.tvView()));
  const wait = (seconds: number) => act(() => vi.advanceTimersByTime(seconds * 1000));
  const timer = () => screen.getByRole('timer').textContent;
  const percentLeft = () => screen.getByRole('progressbar').getAttribute('aria-valuenow');

  game.openQuestion(2);
  showNow();
  expect(timer()).toBe('30');
  expect(percentLeft()).toBe('100');
  wait(13);
  expect(timer()).toBe('17');

  taras.press(2);
  showNow();
  expect(screen.getByText('Відповідає Тарас')).toBeTruthy();
  expect(timer()).toBe('10');
  expect(percentLeft()).toBe('100');
  wait(3);
  expect(timer()).toBe('7');
  expect(percentLeft()).toBe('70');

  game.markWrong(2, 1);
  showNow();
  expect(screen.queryByText('Відповідає Тарас')).toBe(null);
  expect(timer()).toBe('17');

  // The server has closed the question, but its message is still on the way.
  wait(20);
  expect(timer()).toBe('0');
  expect(percentLeft()).toBe('0');
  expect(screen.queryByText('Кіану Рівз')).toBe(null);

  showNow();
  expect(screen.queryByRole('timer')).toBe(null);
  expect(screen.getByText('Кіану Рівз')).toBeTruthy();
});
