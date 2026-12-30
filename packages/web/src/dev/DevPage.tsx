import { ConnectionProvider } from '../connection/ConnectionProvider';
import { createFakeConnection } from '../connection/fakeConnection';
import { HostScreen } from '../screens/host/HostScreen';
import { PlayScreen } from '../screens/play/PlayScreen';
import { TvScreen } from '../screens/tv/TvScreen';

const screens = [
  { name: 'tv', Screen: TvScreen, size: 'h-90 w-160' },
  { name: 'host', Screen: HostScreen, size: 'h-160 w-80' },
  { name: 'play', Screen: PlayScreen, size: 'h-160 w-80' },
];

const states = [
  { name: 'online', connection: createFakeConnection(true) },
  { name: 'offline', connection: createFakeConnection(false) },
];

/** Every state of every screen side by side. Exists only during development. */
export default function DevPage() {
  return (
    <div className="flex flex-wrap items-start gap-6 p-6">
      {screens.flatMap(({ name, Screen, size }) =>
        states.map((state) => (
          <figure key={`${name}-${state.name}`}>
            <figcaption className="mb-2 font-mono text-sm">
              {name}: {state.name}
            </figcaption>
            <div className={`overflow-auto rounded border border-slate-600 ${size}`}>
              <ConnectionProvider connection={state.connection}>
                <Screen />
              </ConnectionProvider>
            </div>
          </figure>
        )),
      )}
    </div>
  );
}
