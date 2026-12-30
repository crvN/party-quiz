// Adds players to a running game, for trying it out with one phone or none.
import { randomBytes } from 'node:crypto';
import type { JoinReply } from '@party-quiz/game';
import { io } from 'socket.io-client';

const [roomCode, count = '2', url = 'http://localhost:3000'] = process.argv.slice(2);
if (!roomCode || !(Number(count) > 0)) {
  console.error('Usage: corepack pnpm run players <room code> [how many] [server address]');
  process.exit(1);
}

for (let number = 1; number <= Number(count); number += 1) {
  const name = `Бот ${number}`;
  const key = randomBytes(16).toString('hex');
  const socket = io(url, { forceNew: true });
  // A new connection must ask for the view again, as a phone does.
  socket.on('connect', () => socket.emit('watch', key));

  const reply: JoinReply = await socket
    .timeout(5000)
    .emitWithAck('join-player', { roomCode, name, key })
    .catch(() => ({ ok: false, reason: `${url} does not answer` }));
  if (!reply.ok) {
    console.error(`${name}: ${reply.reason}`);
    process.exit(1);
  }
  socket.emit('watch', key);
  console.log(`${name} joined`);
}

console.log('The players stay connected until you press Ctrl+C.');
