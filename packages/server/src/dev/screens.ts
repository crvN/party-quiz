// Opens /dev in headless Chrome and looks for text that does not fit its place in any state.
//
//   corepack pnpm run screens                           checks every state
//   corepack pnpm run screens host/Attempt "tv: scores" also saves pictures of the states with
//                                                       any of these in the name, side by side
//
// It uses the client of a running `dev`, or starts its own for a moment.
import { spawn, type ChildProcess } from 'node:child_process';
import { mkdtemp, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { startChrome } from './chrome.ts';
import { stop, until } from './processes.ts';

const repo = resolve(import.meta.dirname, '../../../..');
const url = 'http://localhost:5173/dev';
const wanted = process.argv.slice(2);
const pageWidth = 1800;
/** More states in one picture would be too small to read. */
const statesInPicture = 10;

type State = { name: string; problems: string[] };

/** Runs in the page, so it uses nothing from this file. */
const findStates = `[...document.querySelectorAll('figure')].map((figure) => {
  const name = figure.querySelector('figcaption').innerText;
  const frame = figure.querySelector('figcaption').nextElementSibling;
  const problems = [];

  for (const element of [frame, ...frame.querySelectorAll('*')]) {
    const text = (element.innerText ?? '').replace(/\\s+/g, ' ').trim();
    if (text && element.clientWidth > 0 && element.scrollWidth > element.clientWidth + 1)
      problems.push('too wide: ' + text.slice(0, 40));
    // An element that hides what does not fit can shrink to nothing without a trace.
    const hides = element !== frame && getComputedStyle(element).overflowY !== 'visible';
    if (text && hides && element.scrollHeight > element.clientHeight + 1)
      problems.push('cut in height: ' + text.slice(0, 40));
  }
  // A phone scrolls down, but nobody can scroll the TV.
  if (name.startsWith('tv') && frame.scrollHeight > frame.clientHeight + 1)
    problems.push('too tall for the TV');

  const texts = document.createTreeWalker(frame, NodeFilter.SHOW_TEXT);
  while (texts.nextNode()) {
    for (const { 0: word, index } of texts.currentNode.data.matchAll(/[^\\s-]+-?/g)) {
      const range = document.createRange();
      range.setStart(texts.currentNode, index);
      range.setEnd(texts.currentNode, index + word.length);
      const lines = new Set([...range.getClientRects()].map(({ top }) => Math.round(top)));
      if (lines.size > 1) problems.push('broken word: ' + word);
    }
  }

  return { name, problems: [...new Set(problems)] };
})`;

// Without scroll bars, as on a phone.
const chrome = await startChrome('--hide-scrollbars');
const client = (await isClientRunning()) ? undefined : startClient();

function isClientRunning(): Promise<boolean> {
  return fetch(url).then(
    ({ ok }) => ok,
    () => false,
  );
}

function startClient(): ChildProcess {
  const vite = join(repo, 'node_modules/vite/bin/vite.js');
  return spawn(process.execPath, [vite, 'packages/web', '--strictPort'], {
    cwd: repo,
    stdio: ['ignore', 'ignore', 'inherit'],
  });
}

async function checkStates(): Promise<State[]> {
  await until('the client starts', isClientRunning);
  const page = await chrome.openPage(pageWidth, 1000);
  await chrome.send('Page.navigate', { url }, page);
  const states = await until('the page draws its states', async () => {
    const { result } = await chrome.send(
      'Runtime.evaluate',
      { expression: `document.fonts.ready.then(() => ${findStates})`, awaitPromise: true, returnByValue: true },
      page,
    );
    const found = result.value as State[] | undefined;
    return found?.length ? found : null;
  });
  if (wanted.length > 0) await savePictures(page, states.map(({ name }) => name));
  return states;
}

async function savePictures(page: string, allNames: string[]): Promise<void> {
  for (const words of wanted) {
    if (!allNames.some((name) => name.includes(words))) console.log(`No state has «${words}» in its name`);
  }
  const names = allNames.filter((name) => wanted.some((words) => name.includes(words)));
  const folder = await mkdtemp(join(tmpdir(), 'party-quiz-screens-'));

  for (let first = 0; first < names.length; first += statesInPicture) {
    const height = await showOnly(page, names.slice(first, first + statesInPicture));
    const { data } = await chrome.send(
      'Page.captureScreenshot',
      { clip: { x: 0, y: 0, width: pageWidth, height, scale: 1 }, captureBeyondViewport: true },
      page,
    );
    const file = join(folder, `${first / statesInPicture + 1}.png`);
    await writeFile(file, Buffer.from(data, 'base64'));
    console.log(file);
  }
}

/** Leaves only these states on the page, and returns the height they take. */
async function showOnly(page: string, names: string[]): Promise<number> {
  const expression = `(() => {
    const figures = [...document.querySelectorAll('figure')];
    for (const figure of figures) {
      const name = figure.querySelector('figcaption').innerText;
      figure.style.display = ${JSON.stringify(names)}.includes(name) ? '' : 'none';
    }
    return Math.ceil(figures[0].parentElement.getBoundingClientRect().height);
  })()`;
  const { result } = await chrome.send('Runtime.evaluate', { expression, returnByValue: true }, page);
  return result.value;
}

try {
  const states = await checkStates();
  const broken = states.filter(({ problems }) => problems.length > 0);
  for (const { name, problems } of broken) console.error(`${name}\n  ${problems.join('\n  ')}`);
  console.log(`${states.length} states, ${broken.length} with text that does not fit`);
  process.exitCode = broken.length > 0 ? 1 : 0;
} catch (error) {
  console.error(error);
  process.exitCode = 1;
}
await Promise.all([chrome.close(), stop(client)]);
process.exit();
