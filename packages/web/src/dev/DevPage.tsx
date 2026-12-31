import type { ReactNode } from 'react';
import {
  createGame,
  type HostView,
  type PlayerView,
  type TvView,
  type View,
} from '@party-quiz/game';
import { ConnectionProvider } from '@/connection/ConnectionProvider';
import { createFakeConnection } from '@/connection/fakeConnection';
import { HostScreen } from '@/screens/host/HostScreen';
import { JoinHost } from '@/screens/host/JoinHost';
import { Lobby as HostLobby } from '@/screens/host/Lobby';
import { JoinPlayer } from '@/screens/play/JoinPlayer';
import { PlayScreen } from '@/screens/play/PlayScreen';
import { StartScreen, type Upload } from '@/screens/tv/StartScreen';
import { TvLayout } from '@/screens/tv/TvLayout';
import { TvScreen } from '@/screens/tv/TvScreen';
import { PhoneLayout } from '@/shared/PhoneLayout';
import type { RequestState } from '@/shared/useRequest';
import { access, openLobby, questionSet } from './sampleGame';

function mistakesIn(source: string) {
  const result = createGame(source, access);
  return result.ok ? [] : result.errors;
}

/** A game that the host and the given players have joined, and the views of its screens. */
function gameWith(...names: string[]) {
  const game = openLobby();
  game.joinHost();
  const [first] = names.map((name) => {
    const result = game.joinPlayer(name);
    if (!result.ok) throw new Error(`${name}: ${result.reason}`);
    return result.player;
  });
  const views = () => ({
    tv: game.tvView(),
    host: game.hostView(),
    play: first?.view() ?? null,
  });
  return { game, views };
}

const emptyLobby = gameWith().views();
// The most players a game takes, some with the longest name.
const fullGame = gameWith(
  'Оля',
  'Тарас',
  'Анастасія-Марія-Юлія',
  'Ніна',
  'Богдан',
  'Соломія',
  'Юрко',
  'Анастасія-Вікторія',
  'Ґеник',
  'Їжак',
);
// Taken before the start, which moves every screen to the round.
const fullLobby = fullGame.views();
fullGame.game.start();
const round = fullGame.views();
const errors = mistakesIn(questionSet.replace('= Титанік\n', '').replace('Натяк: Космос\n', ''));

const connected = (screen: ReactNode, online: boolean, view: View | null = null) => (
  <ConnectionProvider connection={createFakeConnection(online, { view })}>
    {screen}
  </ConnectionProvider>
);

const uploading = (upload: Upload) => (
  <TvLayout online>
    <StartScreen online upload={upload} />
  </TvLayout>
);

const refusedHost: RequestState = {
  refused: 'Це посилання не діє. Відскануйте QR-код хоста на телевізорі.',
};
const refusedPlayer: RequestState = {
  refused: 'Гри з таким кодом немає. Перевірте код на телевізорі.',
};

const refusedStart: RequestState = { refused: 'Сервер не відповідає. Спробуйте ще раз.' };

const joiningHost = (joining: RequestState) => (
  <PhoneLayout online>
    <JoinHost online invited joining={joining} />
  </PhoneLayout>
);

const startingGame = (starting: RequestState) => (
  <PhoneLayout online>
    {fullLobby.host.phase === 'lobby' && (
      <HostLobby view={fullLobby.host} online starting={starting} />
    )}
  </PhoneLayout>
);

const joiningPlayer = (roomCode: string, joining: RequestState) => (
  <PhoneLayout online>
    <JoinPlayer online roomCode={roomCode} joining={joining} />
  </PhoneLayout>
);

const tv = 'h-90 w-160';
const phone = 'h-160 w-80';

/** What every phase looks like. The types make a forgotten phase fail the type check. */
const phases: {
  tv: Record<TvView['phase'], View>;
  host: Record<HostView['phase'], View>;
  play: Record<PlayerView['phase'], View | null>;
} = {
  tv: { lobby: fullLobby.tv, round: round.tv },
  host: { lobby: fullLobby.host, round: round.host },
  play: { lobby: fullLobby.play, round: round.play },
};

const drawPhases = (name: string, size: string, screen: ReactNode, views: Record<string, View | null>) =>
  Object.entries(views).map(([phase, view]) => ({
    name: `${name}: ${phase}`,
    size,
    content: connected(screen, true, view),
  }));

const states = [
  { name: 'tv: online', size: tv, content: connected(<TvScreen />, true) },
  { name: 'tv: offline', size: tv, content: connected(<TvScreen />, false) },
  { name: 'tv: waiting for the host', size: tv, content: connected(<TvScreen />, true, openLobby().tvView()) },
  { name: 'tv: empty lobby', size: tv, content: connected(<TvScreen />, true, emptyLobby.tv) },
  ...drawPhases('tv', tv, <TvScreen />, phases.tv),
  { name: 'tv: sending the file', size: tv, content: uploading('sending') },
  { name: 'tv: upload failed', size: tv, content: uploading('failed') },
  { name: 'tv: mistakes in the file', size: tv, content: uploading({ errors }) },
  { name: 'host: online, no link', size: phone, content: connected(<HostScreen />, true) },
  { name: 'host: joining by the link', size: phone, content: joiningHost('idle') },
  { name: 'host: sending', size: phone, content: joiningHost('sending') },
  { name: 'host: refused', size: phone, content: joiningHost(refusedHost) },
  { name: 'host: empty lobby', size: phone, content: connected(<HostScreen />, true, emptyLobby.host) },
  ...drawPhases('host', phone, <HostScreen />, phases.host),
  { name: 'host: starting', size: phone, content: startingGame('sending') },
  { name: 'host: start refused', size: phone, content: startingGame(refusedStart) },
  { name: 'host: offline', size: phone, content: connected(<HostScreen />, false) },
  { name: 'play: online', size: phone, content: connected(<PlayScreen />, true) },
  { name: 'play: joining by the QR code', size: phone, content: joiningPlayer('4821', 'idle') },
  { name: 'play: sending', size: phone, content: joiningPlayer('4821', 'sending') },
  { name: 'play: refused', size: phone, content: joiningPlayer('0000', refusedPlayer) },
  ...drawPhases('play', phone, <PlayScreen />, phases.play),
  { name: 'play: offline', size: phone, content: connected(<PlayScreen />, false) },
];

/** Every state of every screen side by side. Exists only during development. */
export default function DevPage() {
  return (
    <div className="flex flex-wrap items-start gap-6 p-6">
      {states.map(({ name, size, content }) => (
        <figure key={name}>
          <figcaption className="mb-2 font-mono text-sm">{name}</figcaption>
          <div className={`overflow-auto rounded border border-slate-600 ${size}`}>{content}</div>
        </figure>
      ))}
    </div>
  );
}
