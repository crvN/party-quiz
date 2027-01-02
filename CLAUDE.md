# Party quiz

A real-time web quiz for a group of friends in one room. The TV shows the game; the host and the players control it from their phones.

A game has several rounds. Each round has categories with questions of different prices, and a score can go below zero. In the final, everyone answers one text question and bets points they have won. The full idea is in `README.md`.

## Tech stack

- Everywhere: TypeScript, Node.js, pnpm workspaces (run pnpm through `corepack`)
- Server: NestJS, Socket.IO
- Web: React, React Router, Vite, Tailwind CSS
- Checks: Vitest, Testing Library, ESLint
- Hosting: Render, deployed from `main`

Versions are in the `package.json` files. Ask before adding a dependency the user has not approved.

## Commands

Run from the repository root: the packages have no scripts of their own.

```sh
# Whole project
corepack pnpm install
corepack pnpm run dev
corepack pnpm run check    # types, linter, all tests
corepack pnpm run build
corepack pnpm run start    # the built app
corepack pnpm run players 1562 3    # add 3 players to room 1562 of a running game, until stopped
corepack pnpm run live <scenario>   # act out a game in headless Chrome
corepack pnpm run screens [words]   # find text that does not fit on /dev, picture the states with any of the "words" in the name

# Server (tests use the built `game`: after changing it, run `corepack pnpm exec tsc -b` first)
corepack pnpm exec vitest run --project server

# Game rules
corepack pnpm exec vitest run --project game

# Client
corepack pnpm exec vite packages/web
corepack pnpm exec vitest run --project web

# One test file
corepack pnpm exec vitest run <path>
```

## Development

1. Use the Node.js version from `.node-version`.
2. Install dependencies: `corepack pnpm install`.
3. Start everything: `corepack pnpm run dev`.
4. Open `http://localhost:5173/tv`, `/host` and `/play`, or `/dev` for every screen state side by side.

- The client runs on port 5173 and passes socket traffic and `/games` to the server on port 3000.
- A change in the server code, or in `game` code it imports, restarts the server and erases the current game. A change in `web` only updates the page.
- For work on the UI alone, start just the client and use `/dev`: it needs no server.
- If port 5173 already answers, use that client: Vite refuses to start a second one. Run your own built server on another port: `PORT=3140`.
- If port 5173 or 3000 answers, the user's `dev` is running: `check`, `build` and `live` rewrite the `dist` it watches and can erase its game, so ask first. To compare with `main`, build it in a copy outside the repository.
- For a real phone open the TV by the `Network` address that Vite prints, not by `localhost`: the QR codes lead to the address of the TV.
- Tabs of one browser are the same player in a room. For more players use `players` or a private window.
- To see the app as in production, run `build`, then `start`, and open `http://localhost:3000`.
- To see a change work in the browser, write a scenario for `live` in a temporary folder: `packages/server/src/dev/live.ts` starts with an example. With `APP=http://localhost:5173` it plays in the running `dev`.
- To run several scenarios at once, build once, then start each with its own port: `PORT=3141 node packages/server/src/dev/live.ts <scenario>`.
- Before calling work done, run `check`, and `screens` if a screen has changed.

## Project layout

- `packages/game`: game rules and shared types, with no framework imports.
- `packages/server`: runs the game, sends each screen its own view and serves the built frontend.
- `packages/web`: one app with three screens. It draws the view from the server.
- `question-sets`: `demo.md` shows the file format. Git ignores every other file there, so keep real sets in it.

## Documentation

- Before changing `packages/server` or `packages/web`, read the `CLAUDE.md` in it.
- `README.md`: the idea of the game, how to run it and how it is deployed. Read "Деплой" before changing `render.yaml`.
- The spec, tickets, glossary and architecture decisions are kept outside this repository. `CLAUDE.local.md` says where; if you do not have that file, ask the user.

## Tests

- Test behaviour, not implementation. Delete a test that cannot fail for a real reason.
- Write the test first and see it fail before writing the code.
- Every test passes on its own, with fresh state.
- Time only through fake timers; never wait for real time.
- Do not hide an incomplete mock behind a type cast.

## Conventions

- Conversation in Ukrainian; code, identifiers and commit messages in English.
- Text on the screens is in Ukrainian, with the apostrophe `ʼ` (U+02BC), as in `звʼязок`.
- Write code a person can read top to bottom: named functions with explicit return types, not large nested objects in a `return`. `packages/game/src/game.ts` is the example.
- Keep tasks to 30 minutes or less.
- Push, create a GitHub repository or open a pull request only when asked. Use the `crvN` account.
- Never commit personal data or secrets: this repository is public.
