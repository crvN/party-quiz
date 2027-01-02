// Headless Chrome, driven over the Chrome DevTools Protocol.
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { existsSync } from 'node:fs';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { stop, until } from './processes.ts';

type CdpMessage = {
  id?: number;
  sessionId?: string;
  method?: string;
  // The shape depends on the method.
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  params?: any;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  result?: any;
  error?: { message: string };
};

export type Chrome = Awaited<ReturnType<typeof startChrome>>;

export async function startChrome(...flags: string[]) {
  const path = findChrome();
  const profile = await mkdtemp(join(tmpdir(), 'party-quiz-chrome-'));
  const chrome = spawn(
    path,
    ['--headless=new', '--remote-debugging-port=0', `--user-data-dir=${profile}`, '--no-first-run', ...flags],
    { stdio: 'ignore' },
  );
  const [port, socketPath] = await until('Chrome starts', async () => {
    const lines = (await readFile(join(profile, 'DevToolsActivePort'), 'utf8')).split('\n');
    return lines[1] ? lines : null;
  });
  const socket = new WebSocket(`ws://127.0.0.1:${port}${socketPath}`);
  await once(socket, 'open');

  let lastId = 0;
  const answers = new Map<number, (message: CdpMessage) => void>();
  const listeners = new Set<(message: CdpMessage) => void>();
  socket.addEventListener('message', ({ data }) => {
    const message = JSON.parse(String(data)) as CdpMessage;
    if (message.id !== undefined) answers.get(message.id)?.(message);
    else listeners.forEach((listener) => listener(message));
  });

  const send = async (method: string, params: object = {}, sessionId?: string) => {
    const id = (lastId += 1);
    const answer = new Promise<CdpMessage>((done) => answers.set(id, done));
    socket.send(JSON.stringify({ id, method, params, sessionId }));
    const { result, error } = await answer;
    answers.delete(id);
    if (error) throw new Error(`${method}: ${error.message}`);
    return result;
  };

  return {
    listeners,
    send,
    /** Opens an empty page in a browser of its own: nothing is shared with the other pages. */
    openPage: async (width: number, height: number) => {
      const { browserContextId } = await send('Target.createBrowserContext');
      const { targetId } = await send('Target.createTarget', {
        url: 'about:blank',
        browserContextId,
        width,
        height,
      });
      const { sessionId } = await send('Target.attachToTarget', { targetId, flatten: true });
      return sessionId as string;
    },
    close: async () => {
      await stop(chrome);
      // Windows lets go of the files of a closed Chrome a little later.
      await rm(profile, { recursive: true, maxRetries: 20, retryDelay: 100 });
    },
  };
}

function findChrome(): string {
  const path = [
    process.env.CHROME,
    'C:/Program Files/Google/Chrome/Application/chrome.exe',
    'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    '/usr/bin/google-chrome',
  ].find((path) => path && existsSync(path));
  if (!path) throw new Error('Chrome is not found: set CHROME to its path');
  return path;
}
