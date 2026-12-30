import type { ReactNode } from 'react';
import { createGame, type View } from '@party-quiz/game';
import { ConnectionProvider } from '@/connection/ConnectionProvider';
import { createFakeConnection } from '@/connection/fakeConnection';
import { HostScreen } from '@/screens/host/HostScreen';
import { JoinHost } from '@/screens/host/JoinHost';
import { JoinPlayer } from '@/screens/play/JoinPlayer';
import { PlayScreen } from '@/screens/play/PlayScreen';
import { StartScreen, type Upload } from '@/screens/tv/StartScreen';
import { TvLayout } from '@/screens/tv/TvLayout';
import { TvScreen } from '@/screens/tv/TvScreen';
import { PhoneLayout } from '@/shared/PhoneLayout';
import type { Joining } from '@/shared/useJoining';
import { access, openLobby, questionSet } from './sampleGame';

function mistakesIn(source: string) {
  const result = createGame(source, access);
  return result.ok ? [] : result.errors;
}

/** The views of all screens once the host and the given players have joined. */
function lobbyWith(...names: string[]) {
  const game = openLobby();
  game.joinHost();
  const [first = null] = names.map((name) => {
    const result = game.joinPlayer(name);
    if (!result.ok) throw new Error(`${name}: ${result.reason}`);
    return result.player.view();
  });
  return { tv: game.tvView(), host: game.hostView(), play: first };
}

const emptyLobby = lobbyWith();
// The most players a game takes, some with the longest name.
const fullLobby = lobbyWith(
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

const refusedHost: Joining = {
  refused: 'Це посилання не діє. Відскануйте QR-код хоста на телевізорі.',
};
const refusedPlayer: Joining = {
  refused: 'Гри з таким кодом немає. Перевірте код на телевізорі.',
};

const joiningHost = (joining: Joining) => (
  <PhoneLayout online>
    <JoinHost online invited joining={joining} />
  </PhoneLayout>
);

const joiningPlayer = (roomCode: string, joining: Joining) => (
  <PhoneLayout online>
    <JoinPlayer online roomCode={roomCode} joining={joining} />
  </PhoneLayout>
);

const tv = 'h-90 w-160';
const phone = 'h-160 w-80';

const states = [
  { name: 'tv: online', size: tv, content: connected(<TvScreen />, true) },
  { name: 'tv: offline', size: tv, content: connected(<TvScreen />, false) },
  { name: 'tv: waiting for the host', size: tv, content: connected(<TvScreen />, true, openLobby().tvView()) },
  { name: 'tv: lobby', size: tv, content: connected(<TvScreen />, true, emptyLobby.tv) },
  { name: 'tv: full lobby', size: tv, content: connected(<TvScreen />, true, fullLobby.tv) },
  { name: 'tv: sending the file', size: tv, content: uploading('sending') },
  { name: 'tv: upload failed', size: tv, content: uploading('failed') },
  { name: 'tv: mistakes in the file', size: tv, content: uploading({ errors }) },
  { name: 'host: online, no link', size: phone, content: connected(<HostScreen />, true) },
  { name: 'host: joining by the link', size: phone, content: joiningHost('idle') },
  { name: 'host: sending', size: phone, content: joiningHost('sending') },
  { name: 'host: refused', size: phone, content: joiningHost(refusedHost) },
  { name: 'host: empty lobby', size: phone, content: connected(<HostScreen />, true, emptyLobby.host) },
  { name: 'host: full lobby', size: phone, content: connected(<HostScreen />, true, fullLobby.host) },
  { name: 'host: offline', size: phone, content: connected(<HostScreen />, false) },
  { name: 'play: online', size: phone, content: connected(<PlayScreen />, true) },
  { name: 'play: joining by the QR code', size: phone, content: joiningPlayer('4821', 'idle') },
  { name: 'play: sending', size: phone, content: joiningPlayer('4821', 'sending') },
  { name: 'play: refused', size: phone, content: joiningPlayer('0000', refusedPlayer) },
  { name: 'play: lobby', size: phone, content: connected(<PlayScreen />, true, fullLobby.play) },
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
