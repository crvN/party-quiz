import { act, fireEvent, render, screen } from '@testing-library/react';
import { createGame } from '@party-quiz/game';
import { expect, test } from 'vitest';
import type { Connection } from '@/connection/connection';
import { ConnectionProvider } from '@/connection/ConnectionProvider';
import { createFakeConnection } from '@/connection/fakeConnection';
import { TvScreen } from './TvScreen';

const questionSet = `# Раунд 1
## Кіно
100: Як звали корабель?
= Титанік
200: Хто зіграв Нео?
= Кіану Рівз
# Фінал
Натяк: Космос
Питання: Яка планета найменша?
= Меркурій`;

/** Opens the TV with a connection that runs the real game rules instead of a server. */
function openTv(openGame?: Connection['openGame']) {
  const connection = createFakeConnection(true, {
    openGame:
      openGame ??
      (async (file) => {
        const result = createGame(await file.text(), '4821');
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

test('a correct file turns the start screen into a lobby with the room code and counts', async () => {
  openTv();

  chooseFile(questionSet);

  expect(await screen.findByText('4821')).toBeTruthy();
  expect(screen.getByText('Раундів: 1')).toBeTruthy();
  expect(screen.getByText('Питань: 2')).toBeTruthy();
  expect(screen.queryByLabelText('Нова гра')).toBe(null);
});

test('a file with a mistake shows its line and reason, and a corrected one can follow', async () => {
  openTv();

  chooseFile(questionSet.replace('= Титанік\n', ''));

  const alert = await screen.findByRole('alert');
  expect(alert.textContent).toContain('Рядок 3: Питання без відповіді');

  chooseFile(questionSet);

  expect(await screen.findByText('4821')).toBeTruthy();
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
