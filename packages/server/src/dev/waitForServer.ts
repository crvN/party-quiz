// Holds the client of `dev` back until the server answers: an open page connects at once, and
// Vite would print an error for every try. Without a server the client still starts, for /dev.
import { until } from './processes.ts';

const url = 'http://localhost:3000/health';

await until('the server answers', async () => (await fetch(url)).ok).catch(() => {
  console.error(`${url} does not answer: only /dev works without the server`);
});
