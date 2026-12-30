import { resolve } from 'node:path';
import { createApp } from './app.js';

const webRoot = resolve(import.meta.dirname, '../../web/dist');
const port = Number(process.env.PORT ?? 3000);

const app = await createApp(webRoot);
await app.listen(port);
console.log(`Party quiz is listening on port ${port}`);
