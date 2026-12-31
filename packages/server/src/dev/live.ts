// Runs a scenario against the built app in headless Chrome, with a separate browser for each device.
//
// A scenario is a file outside the repository with a default export:
//
//   export default async ({ openGame, join, restartServer }) => {
//     const { tv, host, roomCode } = await openGame();
//     const olia = await join(roomCode, 'Оля');
//     await olia.sees('Ви в грі');
//     await tv.shot('lobby');        // saved next to the scenario
//   };
//
// It fails when a step does not happen within 6 seconds or when a page throws an error.
import { spawn, type ChildProcess } from 'node:child_process';
import { once } from 'node:events';
import { existsSync } from 'node:fs';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join as joinPath, resolve } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { pathToFileURL } from 'node:url';

const repo = resolve(import.meta.dirname, '../../../..');
const port = process.env.PORT ?? '3140';
const url = `http://localhost:${port}`;
const timeLimit = 60_000;

const [scenarioPath] = process.argv.slice(2);
if (!scenarioPath) {
  console.error('Usage: corepack pnpm run live <scenario file>');
  process.exit(1);
}
const scenarioFile = resolve(scenarioPath);

async function until<T>(what: string, check: () => Promise<T> | T): Promise<NonNullable<T>> {
  let lastError: unknown;
  for (const end = Date.now() + 6000; Date.now() < end; await sleep(50)) {
    try {
      const value = await check();
      if (value) return value;
    } catch (error) {
      lastError = error;
    }
  }
  throw new Error(`Never happened: ${what}`, { cause: lastError });
}

// The server

let server: ChildProcess | undefined;

async function startServer() {
  if (await fetch(url).catch(() => null)) throw new Error(`Port ${port} is taken: set PORT`);
  server = spawn(process.execPath, [joinPath(repo, 'packages/server/dist/main.js')], {
    env: { ...process.env, PORT: port },
    stdio: ['ignore', 'ignore', 'inherit'],
  });
  await until('the server answers', async () => (await fetch(`${url}/health`)).ok);
}

async function stop(child: ChildProcess | undefined) {
  if (!child || child.exitCode !== null || child.signalCode !== null) return;
  const exited = once(child, 'exit');
  child.kill();
  await exited;
}

// The browser, driven over the Chrome DevTools Protocol

const chromePath = [
  process.env.CHROME,
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/usr/bin/google-chrome',
].find((path) => path && existsSync(path));
if (!chromePath) throw new Error('Chrome is not found: set CHROME to its path');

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

const profile = await mkdtemp(joinPath(tmpdir(), 'party-quiz-chrome-'));
const pageErrors: string[] = [];
let chrome: ChildProcess | undefined;

async function startChrome() {
  chrome = spawn(
    chromePath!,
    ['--headless=new', '--remote-debugging-port=0', `--user-data-dir=${profile}`, '--no-first-run'],
    { stdio: 'ignore' },
  );
  const [chromePort, path] = await until('Chrome starts', async () => {
    const lines = (await readFile(joinPath(profile, 'DevToolsActivePort'), 'utf8')).split('\n');
    return lines[1] ? lines : null;
  });
  const socket = new WebSocket(`ws://127.0.0.1:${chromePort}${path}`);
  await once(socket, 'open');

  let lastId = 0;
  const answers = new Map<number, (message: CdpMessage) => void>();
  const listeners = new Set<(message: CdpMessage) => void>();
  socket.addEventListener('message', ({ data }) => {
    const message = JSON.parse(String(data)) as CdpMessage;
    if (message.id !== undefined) answers.get(message.id)?.(message);
    else listeners.forEach((listener) => listener(message));
  });

  return {
    listeners,
    send: async (method: string, params: object = {}, sessionId?: string) => {
      const id = (lastId += 1);
      const answer = new Promise<CdpMessage>((done) => answers.set(id, done));
      socket.send(JSON.stringify({ id, method, params, sessionId }));
      const { result, error } = await answer;
      answers.delete(id);
      if (error) throw new Error(`${method}: ${error.message}`);
      return result;
    },
  };
}

/** Turns the next answer of the server into an empty packet when the scenario asks for it. */
const loseAnswerPatch = `{
  const { get } = Object.getOwnPropertyDescriptor(MessageEvent.prototype, 'data');
  Object.defineProperty(MessageEvent.prototype, 'data', { get() {
    const data = get.call(this);
    if (!window.loseNextAnswer || !/^43/.test(data)) return data;
    window.loseNextAnswer = false;
    return '6';
  } });
}`;

/** Finds a button by its accessible name, so prices that look the same differ by category. */
const findButton = (name: string) =>
  `[...document.querySelectorAll('button')]
    .find((b) => (b.ariaLabel ?? b.innerText).includes(${JSON.stringify(name)}))`;

/** Opens a page in a browser of its own: nothing is shared with the other devices. */
async function openDevice(path: string, [width, height] = [390, 800]) {
  const { browserContextId } = await browser.send('Target.createBrowserContext');
  const { targetId } = await browser.send('Target.createTarget', {
    url: 'about:blank',
    browserContextId,
    width,
    height,
  });
  const { sessionId } = await browser.send('Target.attachToTarget', { targetId, flatten: true });
  const send = (method: string, params?: object) => browser.send(method, params, sessionId);

  let upgraded = false;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  let lastView: any = null;
  browser.listeners.add((message) => {
    if (message.sessionId !== sessionId) return;
    if (message.method === 'Runtime.exceptionThrown') {
      const { exceptionDetails } = message.params;
      pageErrors.push(exceptionDetails.exception?.description ?? exceptionDetails.text);
    }
    const packet = message.params?.response?.payloadData;
    // Socket.IO starts over HTTP and sends this packet once it has moved to a WebSocket.
    if (message.method === 'Network.webSocketFrameSent' && packet === '5') upgraded = true;
    if (message.method === 'Network.webSocketFrameReceived' && packet?.startsWith('42["view"')) {
      lastView = JSON.parse(packet.slice(2))[1];
    }
  });

  const run = async (expression: string) => {
    const { result, exceptionDetails } = await send('Runtime.evaluate', {
      expression,
      awaitPromise: true,
      returnByValue: true,
      userGesture: true,
    });
    if (exceptionDetails) throw new Error(exceptionDetails.exception?.description);
    return result.value;
  };
  const load = async (method: string, params?: object) => {
    upgraded = false;
    await send(method, params);
    await until(`${path} connects`, () => upgraded);
  };

  await Promise.all(['Runtime', 'Page', 'Network'].map((domain) => send(`${domain}.enable`)));
  await send('Page.addScriptToEvaluateOnNewDocument', { source: loseAnswerPatch });
  await load('Page.navigate', { url: url + path });

  const text = (): Promise<string> => run('document.body.innerText');
  return {
    /** Runs JavaScript in the page. */
    run,
    text,
    /** The last view from the server. */
    view: () => lastView,
    sees: (words: string) =>
      until(`${path} shows «${words}»`, async () => (await text()).includes(words)),
    click: (button: string) =>
      until(`${path} has an active button «${button}»`, () =>
        run(`(() => {
          const button = ${findButton(button)};
          if (!button || button.disabled) return false;
          button.click();
          return true;
        })()`),
      ),
    /** Taps the same place twice, even when the first tap has put another button there. */
    doubleTap: async (button: string) => {
      const point = await until(`${path} has an active button «${button}»`, () =>
        run(`(() => {
          const button = ${findButton(button)};
          if (!button || button.disabled) return null;
          button.scrollIntoView({ block: 'center' });
          const { x, y, width, height } = button.getBoundingClientRect();
          return { x: x + width / 2, y: y + height / 2 };
        })()`),
      );
      for (const clickCount of [1, 2]) {
        const mouse = { ...point, button: 'left', clickCount };
        await send('Input.dispatchMouseEvent', { ...mouse, type: 'mousePressed' });
        await send('Input.dispatchMouseEvent', { ...mouse, type: 'mouseReleased' });
        // Long enough for the server to answer and the next screen to appear.
        await sleep(200);
      }
    },
    isDisabled: (button: string): Promise<boolean> => run(`${findButton(button)}.disabled`),
    fill: (label: string, value: string) =>
      run(`(() => {
        const label = [...document.querySelectorAll('label')]
          .find((l) => l.innerText.includes(${JSON.stringify(label)}));
        const { set } = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value');
        const input = label.querySelector('input');
        set.call(input, ${JSON.stringify(value)});
        input.dispatchEvent(new Event('input', { bubbles: true }));
      })()`),
    reload: () => load('Page.reload'),
    /** The server gets the next request, but its answer never reaches the page. */
    loseNextAnswer: () => run('void (window.loseNextAnswer = true)'),
    /** Saves a picture of the page next to the scenario. */
    shot: async (name: string) => {
      const { data } = await send('Page.captureScreenshot');
      await writeFile(joinPath(dirname(scenarioFile), `${name}.png`), Buffer.from(data, 'base64'));
    },
  };
}

// What people do at the start of every game

async function openGame(questionSet = joinPath(repo, 'question-sets/demo.md')) {
  const tv = await openDevice('/tv', [1280, 720]);
  await tv.run(`(() => {
    const input = document.querySelector('input[type=file]');
    const files = new DataTransfer();
    files.items.add(new File([${JSON.stringify(await readFile(questionSet, 'utf8'))}], 'set.md'));
    input.files = files.files;
    input.dispatchEvent(new Event('change', { bubbles: true }));
  })()`);
  const hostKey = await until('the TV gets a lobby', () => tv.view()?.invite?.hostKey);

  const host = await openDevice(`/host#${hostKey}`);
  await host.click('Вести гру');
  const roomCode: string = await until('the host gets a lobby', () => host.view()?.roomCode);
  return { tv, host, roomCode };
}

/** Sends the form of a player. The scenario checks what comes of it. */
async function join(roomCode: string, name: string) {
  const player = await openDevice(`/play?code=${roomCode}`);
  await player.fill('Імʼя', name);
  await player.click('Увійти');
  return player;
}

const tools = {
  url,
  until,
  openDevice,
  openGame,
  join,
  restartServer: async () => {
    await stop(server);
    await startServer();
  },
};
export type LiveTools = typeof tools;

async function closeAll() {
  await Promise.all([stop(chrome), stop(server)]);
  // Windows lets go of the files of a closed Chrome a little later.
  await rm(profile, { recursive: true, maxRetries: 20, retryDelay: 100 });
}

let browser: Awaited<ReturnType<typeof startChrome>>;
let failure: unknown;
try {
  await startServer();
  browser = await startChrome();
  const { default: scenario } = (await import(pathToFileURL(scenarioFile).href)) as {
    default: (tools: LiveTools) => Promise<void>;
  };
  const tooLong = sleep(timeLimit, undefined, { ref: false }).then(() => {
    throw new Error(`The scenario took longer than ${timeLimit / 1000} seconds`);
  });
  await Promise.race([scenario(tools), tooLong]);
  if (pageErrors.length > 0) throw new Error(`Errors in pages:\n${pageErrors.join('\n')}`);
  console.log('The scenario passed');
} catch (error) {
  failure = error;
  console.error(error);
}
await closeAll();
process.exit(failure ? 1 : 0);
