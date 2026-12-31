import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { expect, test } from 'vitest';

test('the development page draws the states of every screen', async () => {
  // Imported here, because the page builds its sample games while it loads.
  const { default: DevPage } = await import('./DevPage');

  render(
    <MemoryRouter>
      <DevPage />
    </MemoryRouter>,
  );

  expect(screen.getByText('tv: lobby')).toBeTruthy();
  expect(screen.getByText('host: lobby')).toBeTruthy();
  expect(screen.getByText('host: start refused')).toBeTruthy();
  expect(screen.getByText('play: lobby')).toBeTruthy();
  expect(screen.getByText('tv: board')).toBeTruthy();
  expect(screen.getByText('host: refused to open')).toBeTruthy();
});
