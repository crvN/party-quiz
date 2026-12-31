import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { expect, test } from 'vitest';

// The source of every screen component, by its path.
const sources = import.meta.glob<string>('/src/screens/**/*.tsx', {
  query: '?raw',
  import: 'default',
  eager: true,
});

/** Screens that draw the state of a request, such as `host/JoinHost`. */
const screensWithRequests = Object.entries(sources)
  .filter(([path, source]) => !path.includes('.test.') && /: RequestState\b/.test(source))
  .map(([path]) => path.replace('/src/screens/', '').replace('.tsx', ''))
  // Only a part of the other question screens, which show it.
  .filter((name) => name !== 'host/QuestionCard');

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
  expect(screen.getByText('play: lobby')).toBeTruthy();
  expect(screen.getByText('tv: board')).toBeTruthy();

  expect(screensWithRequests).toContain('host/JoinHost');
  for (const name of screensWithRequests) {
    expect(screen.getByText(`${name}: sending`)).toBeTruthy();
    expect(screen.getByText(`${name}: refused`)).toBeTruthy();
  }
});
