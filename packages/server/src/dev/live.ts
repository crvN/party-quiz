// Runs a scenario against the built app in headless Chrome, with a separate browser for each device.
//
// A scenario is a file outside the repository with a default export:
//
//   export default async ({ startGame }) => {
//     const { tv, host, players } = await startGame(['Оля', 'Тарас']);
//     await host.click('Кіно 90-х, 200');
//     await host.click('Відкрити');
//     await players[0].click('Відповісти');
//     await tv.sees('Відповідає Оля');
//     await tv.shot('attempt');      // saved next to the scenario
//   };
//
// For the lobby use `openGame` and `join`. It fails when a step does not happen within 6 seconds,
// when a page throws an error or after a minute.
//
// Scenarios can run at the same time, each with its own PORT. APP=http://localhost:5173 acts the
// scenario out in the app that already runs there, such as `dev`, instead of starting a server.
import { spawn, type ChildProcess } from 'node:child_process';
import { readFile, writeFile } from 'node:fs/promises';
import { dirname, join as joinPath, resolve } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { pathToFileURL } from 'node:url';
import { startChrome } from './chrome.ts';
import { stop, until } from './processes.ts';

const repo = resolve(import.meta.dirname, '../../../..');
const port = process.env.PORT ?? '3140';
// Not localhost: there Socket.IO does not notice that the network is gone.
const ownUrl = `http://127.0.0.1:${port}`;
/** An app that somebody else has started, so the scenario does not stop it. */
const runningApp = process.env.APP?.replace(/\/$/, '');
const url = runningApp ?? ownUrl;
const timeLimit = 60_000;

const [scenarioPath] = process.argv.slice(2);
if (!scenarioPath) {
  console.error('Usage: corepack pnpm run live <scenario file>');
  process.exit(1);
}
const scenarioFile = resolve(scenarioPath);

// The server

let server: ChildProcess | undefined;

async function startServer() {
  if (runningApp) return;
  if (await fetch(url).catch(() => null)) throw new Error(`Port ${port} is taken: set PORT`);
  server = spawn(process.execPath, [joinPath(repo, 'packages/server/dist/main.js')], {
    env: { ...process.env, PORT: port },
    stdio: ['ignore', 'ignore', 'inherit'],
  });
  await until('the server answers', async () => (await fetch(`${url}/health`)).ok);
}

// The browser

// Started before the server: if it fails, nothing is left running.
const browser = await startChrome();
const pageErrors: string[] = [];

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
async function openDevice(path: string, [width, height]: [number, number] = [390, 800]) {
  const sessionId = await browser.openPage(width, height);
  const send = (method: string, params?: object) => browser.send(method, params, sessionId);

  let upgraded = false;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  let lastView: any = null;
  /** A view over HTTP is read with a delay, so it must not replace a newer one. */
  let viewFromSocket = false;
  const polls = new Set<string>();

  const readPoll = async (requestId: string) => {
    // The body is gone when the page has been reloaded meanwhile.
    const response = await send('Network.getResponseBody', { requestId }).catch(() => null);
    const packets: string[] = response?.body.split('\x1e') ?? [];
    const view = packets.findLast((packet) => packet.startsWith('42["view"'));
    if (view && !viewFromSocket) lastView = JSON.parse(view.slice(2))[1];
  };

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
      viewFromSocket = true;
    }
    // The first view after a reload comes before the WebSocket.
    const { requestId, response } = message.params ?? {};
    if (message.method === 'Network.responseReceived' && response.url.includes('/socket.io/')) {
      polls.add(requestId);
    }
    if (message.method === 'Network.loadingFinished' && polls.delete(requestId)) {
      void readPoll(requestId);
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
    lastView = null;
    viewFromSocket = false;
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
    /** The last view from the server since the page was loaded, or null. */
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
    /** Taps before the page can show what happens meanwhile, such as the press of another player. */
    tapLate: async (button: string, meanwhile: () => Promise<unknown>) => {
      await until(`${path} has an active button «${button}»`, () =>
        run(`!(${findButton(button)}?.disabled ?? true)`),
      );
      const tap = run(`new Promise((done) => setTimeout(() => {
        const button = ${findButton(button)};
        for (const end = performance.now() + 800; performance.now() < end;);
        button.click();
        done();
      }))`);
      await sleep(100);
      await meanwhile();
      await tap;
    },
    /** Takes the network away from this device, or gives it back. */
    setNetwork: (online: boolean) =>
      send('Network.emulateNetworkConditions', {
        offline: !online,
        latency: 0,
        downloadThroughput: -1,
        uploadThroughput: -1,
      }),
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

type Device = Awaited<ReturnType<typeof openDevice>>;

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

/** A game on the board of its first round. The players are in the order of the names. */
async function startGame(names: string[], questionSet?: string) {
  const game = await openGame(questionSet);
  const players: Device[] = [];
  for (const name of names) {
    const player = await join(game.roomCode, name);
    await player.sees('Ви в грі');
    players.push(player);
  }
  await game.host.click('Почати');
  await until('the game starts', () => game.tv.view()?.phase === 'board');
  return { ...game, players };
}

const tools = {
  url,
  until,
  openDevice,
  openGame,
  join,
  startGame,
  restartServer: async () => {
    if (runningApp) throw new Error('A scenario restarts only its own server: run it without APP');
    await stop(server);
    await startServer();
  },
};
export type LiveTools = typeof tools;

let failure: unknown;
try {
  await startServer();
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
await Promise.all([browser.close(), stop(server)]);
process.exit(failure ? 1 : 0);
