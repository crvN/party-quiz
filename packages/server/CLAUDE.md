# Server

NestJS handles connections and delivery. Game rules live in `packages/game`, so they can be tested without a server.

## Architecture

Imports go one way:

```text
main.ts → app.ts → gateway, controllers → games.ts → @party-quiz/game
```

A player's action goes through the server like this:

```text
screen → gateway → game rules → a view for each screen → gateway → screens
```

When time alone changes a game, the game calls `onTimeUp`, and the gateway sends the views in the same way.

A new action needs the same message name in `game.gateway.ts` and in `packages/web/src/connection/connection.ts`: no type connects them.

- `main.ts`: reads the port and starts the server.
- `app.ts`: `createApp` puts the app together, for production and for tests.
- `game.gateway.ts`: receives messages, calls the game and sends the views. It holds no rules.
- `games.ts`: all games of the process. Every screen has its own secret key, which also names its Socket.IO room: the server makes the key of the TV, a phone makes its own, so repeating a lost request is safe. The key in the host's QR code is a different one and works once.
- `dev/players.ts`: a command that adds players to a running game.
- `dev/live.ts`: a command that runs a scenario in headless Chrome: TV, host and players, lost answers, a lost network, double and late taps, reloads, server restarts, screenshots. It can also use an app that already runs, such as `dev`.
- `dev/screens.ts`: a command that checks every state of `/dev` for text that does not fit. It and `live.ts` share `dev/chrome.ts`.
- `*.controller.ts`: HTTP routes, one controller per path: `/health` and `/games`, where the TV uploads a question set. A new path also needs a line in the proxy of `packages/web/vite.config.ts`. Screen routes live in `packages/web/src/AppRoutes.tsx`.

## Game state

- The game lives in the memory of one process, with no database. A restart erases it.
- After every change, send each screen its full view, not an event about the change. A reconnected screen is then correct after one message.
- Each view contains only what that screen may see. Hiding data in the UI is not enough.
- Treat every client message as untrusted: check it on the server.
- Make every client request safe to repeat: a reply can get lost, so the same request sent twice has the effect of one.
- An action on a question carries the number of that question, so one that comes too late is refused.
- Limit time in the game with `createCountdown`. At its end call the same function a person's action would, then `onTimeUp`, or the screens stay old. Keep it in its phase and stop it in `moveTo`, the only way to another phase. A repeated request neither restarts nor stops it.

## HTTP

- The server also serves the built frontend. Unknown paths return its page with status 200, so tests must check the body too.
- Render and CI use `/health`: keep its path and response.

## Code

- Relative imports end in `.js`, even in `.ts` files. In `src/dev` they end in `.ts`, because Node.js runs those files without a build.
- Tests start the real app with `createApp` on port 0 and close it with `onTestFinished`.
- Fake the time only after the screens have connected: connecting needs real time. See the test about time running out in `app.test.ts`.
