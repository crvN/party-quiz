import { act, render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { expect, test } from 'vitest';
import { App } from './App';
import { ConnectionProvider } from './connection/ConnectionProvider';
import { createFakeConnection } from './connection/fakeConnection';

function openScreen(path: string) {
  const connection = createFakeConnection(true);
  const { container } = render(
    <ConnectionProvider connection={connection}>
      <MemoryRouter initialEntries={[path]}>
        <App />
      </MemoryRouter>
    </ConnectionProvider>,
  );
  return { connection, view: within(container) };
}

test.each([
  ['/tv', 'Party Quiz'],
  ['/host', 'Хост'],
  ['/play', 'Гравець'],
])('%s shows whether the screen is online', (path, name) => {
  const { connection } = openScreen(path);
  expect(screen.getByRole('heading', { name })).toBeTruthy();
  expect(screen.getByRole('status').textContent).toBe('На звʼязку');

  act(() => connection.setOnline(false));
  expect(screen.getByRole('status').textContent).toBe('Зʼєднуємось…');

  act(() => connection.setOnline(true));
  expect(screen.getByRole('status').textContent).toBe('На звʼязку');
});

test('one screen losing its connection does not affect another', () => {
  const tv = openScreen('/tv');
  const player = openScreen('/play');

  act(() => player.connection.setOnline(false));

  expect(player.view.getByRole('status').textContent).toBe('Зʼєднуємось…');
  expect(tv.view.getByRole('status').textContent).toBe('На звʼязку');
});
