# Web

The browser draws what the server sends. It holds no game rules and needs no state library.

## State

- Screens read server data through `useGame()`. Use `useState` only for what the server does not know, such as an unsent answer.
- Show the result of an action only after the server confirms it: the server alone decides who pressed first.
- Keep the state of a request in a small wrapper and pass it to the component that draws it, as `StartableLobby` does for `Lobby`: then `/dev` can show sending and refused.
- Time can change the view with no action on this phone. A refusal kept above the part that changes must be forgotten then too: see `PlayableQuestion`.
- Create the connection once in `main.tsx` and pass it through `ConnectionProvider`, so each test can have its own.
- A phone returns to a game only by the invite in its address: `/host#<key>` or `/play?code=<code>`. Keep the address in step with the game.

## Architecture

Imports go strictly one way, left to right. A layer may skip layers, but never imports from its left:

```text
main.tsx → App.tsx → AppRoutes.tsx → dev → screens → shared | connection → @party-quiz/game (types only)
```

Tests and `src/dev` may also run the `game` rules, to build real views.

- `main.tsx`: creates the connection, wraps the app in `BrowserRouter` and starts it.
- `App.tsx`: what all screens have in common. It holds no routes.
- `AppRoutes.tsx`: routing. All routes are declared here with React Router: `/tv`, `/host`, `/play`, `/dev` (development only) and the "not found" page. Add new routes only here.
- `src/dev`: the `/dev` page with every state of every screen. Add each new state there. `sampleGame.ts` opens a real lobby or a started game for this page and for tests.
- `src/screens/tv`, `host`, `play`: one folder per screen. Screens do not import each other.
- `src/shared`: components and hooks used by several screens. They take props and do not import `connection`.
- `src/connection`: the real connection, the key of this phone saved in `localStorage`, and `createFakeConnection`. When `Connection` changes, change both. It does not import `shared`.

## Styles

- Tailwind classes, no component library.
- The TV is read from a distance: size it in `cqw`. The host and play screens are for phones: make buttons easy to tap.
- A button that leads to another screen leaves its place empty there, so a double tap does nothing more: see `QuestionCard`. When someone else, or the time, can change the screen between two taps, a button that appears in a used place starts inactive: see `useSettled`. Check it with `doubleTap` in a `live` scenario.

## Code

- Import with `./` inside the same folder and below, and with `@/` (`src`) for everything else. Never use `../`.
- Relative and `@/` imports have no file extension.
- The app must also work over plain HTTP on a home network, where browsers lack `crypto.randomUUID` and Wake Lock. `localhost` hides this: it counts as secure.

## Tests

- Render UI with a fake connection. Only `connection.test.ts` uses a real socket.
- With a faked `setTimeout`, `findBy` never returns. Wait for an answer with `await act(async () => {})` and then use `getBy`: see `stopTime` in `HostScreen.test.tsx`.
- Query the UI by role, then label, then text; test ids come last.
