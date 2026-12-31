import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { expect, onTestFinished, test } from 'vitest';
import { App } from './App';
import { ConnectionProvider } from './connection/ConnectionProvider';
import { createFakeConnection } from './connection/fakeConnection';
import { openLobby } from './dev/sampleGame';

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

test('the TV speaks of the connection only while there is none', () => {
  const { connection } = openScreen('/tv');
  expect(screen.queryByRole('status')).toBe(null);

  act(() => connection.setOnline(false));
  expect(screen.getByRole('status').textContent).toBe('Зʼєднуємось…');

  act(() => connection.setOnline(true));
  expect(screen.queryByRole('status')).toBe(null);
});

test.each([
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
  const host = openScreen('/host');
  const player = openScreen('/play');

  act(() => player.connection.setOnline(false));

  expect(player.view.getByRole('status').textContent).toBe('Зʼєднуємось…');
  expect(host.view.getByRole('status').textContent).toBe('На звʼязку');
});

/** Gives the browser a Wake Lock, which jsdom lacks, and counts the locks held now. */
function installWakeLock() {
  let held = 0;
  let allowed = true;
  let visibility: DocumentVisibilityState = 'visible';
  const releaseAll = new Set<() => void>();

  const request = async () => {
    if (!allowed) throw new DOMException('Refused', 'NotAllowedError');
    held += 1;
    const lock = {
      released: false,
      release: async () => {
        if (lock.released) return;
        lock.released = true;
        held -= 1;
      },
    };
    releaseAll.add(() => void lock.release());
    return lock;
  };
  Object.defineProperty(navigator, 'wakeLock', { configurable: true, value: { request } });
  Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => visibility });
  onTestFinished(() => {
    Reflect.deleteProperty(navigator, 'wakeLock');
    Reflect.deleteProperty(document, 'visibilityState');
  });

  return {
    held: () => held,
    allow: (next: boolean) => {
      allowed = next;
    },
    /** A browser drops every lock of a page that goes to the background. */
    show: (next: DocumentVisibilityState) => {
      visibility = next;
      if (next === 'hidden') releaseAll.forEach((release) => release());
      document.dispatchEvent(new Event('visibilitychange'));
    },
  };
}

/** Lets the promises of the browser settle. */
const settle = () => act(async () => {});

test.each(['/tv', '/host', '/play'])('%s stays awake while it is in a game', async (path) => {
  const wakeLock = installWakeLock();
  const { connection } = openScreen(path);
  await settle();
  expect(wakeLock.held()).toBe(0);

  act(() => connection.setView(openLobby().tvView()));
  await settle();
  expect(wakeLock.held()).toBe(1);

  act(() => connection.setView(null));
  await settle();
  expect(wakeLock.held()).toBe(0);
});

test('a screen that returns from the background stays awake again', async () => {
  const wakeLock = installWakeLock();
  const { connection } = openScreen('/play');
  act(() => connection.setView(openLobby().tvView()));
  await settle();

  wakeLock.show('hidden');
  await settle();
  expect(wakeLock.held()).toBe(0);

  wakeLock.show('visible');
  await settle();
  expect(wakeLock.held()).toBe(1);
});

test('when the browser refuses to stay awake, the game goes on and the next tap asks again', async () => {
  const wakeLock = installWakeLock();
  wakeLock.allow(false);
  const { connection } = openScreen('/tv');
  act(() => connection.setView(openLobby().tvView()));
  await settle();
  expect(screen.getByRole('img', { name: 'QR-код хоста' })).toBeTruthy();

  wakeLock.allow(true);
  fireEvent.pointerUp(document.body);
  await settle();

  expect(wakeLock.held()).toBe(1);
});

test('a return to the page counts even while an earlier request is about to be refused', async () => {
  const wakeLock = installWakeLock();
  wakeLock.allow(false);
  const { connection } = openScreen('/play');
  act(() => connection.setView(openLobby().tvView()));

  wakeLock.allow(true);
  wakeLock.show('visible');
  await settle();

  expect(wakeLock.held()).toBe(1);
});
