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

const questionSet = `# Раунд 1
## Кіно
100: Як звали корабель, на якому пливли Джек і Роуз?
= Титанік
# Фінал
Натяк: Космос
Питання: Яка планета найменша?
= Меркурій`;

const access = { roomCode: '4821', hostKey: '3f0c2b1e-5d6a-4c7b-8e9f-0a1b2c3d4e5f' };

function openLobby() {
  const result = createGame(questionSet, access);
  if (!result.ok) throw new Error('The question set was rejected');
  return result.game;
}

function mistakesIn(source: string) {
  const result = createGame(source, access);
  return result.ok ? [] : result.errors;
}

/** The views of all screens once the host and the given players have joined. */
function lobbyWith(...names: string[]) {
  const game = openLobby();
  game.joinHost();
  const [first] = names.map((name) => game.joinPlayer(name));
  return { tv: game.tvView(), host: game.hostView(), play: first?.ok ? first.player.view() : null };
}

const emptyLobby = lobbyWith();
// The most players a game takes, some with the longest name.
const fullLobby = lobbyWith(
  'Оля',
  'Тарас',
  'Максиміліан-Олександр',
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

const refused: Joining = { refused: 'Гри з таким кодом немає. Перевірте код на телевізорі.' };

const joiningHost = (invited: boolean, joining: Joining) => (
  <PhoneLayout online>
    <JoinHost online invited={invited} joining={joining} />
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
  { name: 'host: joining by the link', size: phone, content: joiningHost(true, 'idle') },
  { name: 'host: refused', size: phone, content: joiningHost(true, refused) },
  { name: 'host: empty lobby', size: phone, content: connected(<HostScreen />, true, emptyLobby.host) },
  { name: 'host: full lobby', size: phone, content: connected(<HostScreen />, true, fullLobby.host) },
  { name: 'host: offline', size: phone, content: connected(<HostScreen />, false) },
  { name: 'play: online', size: phone, content: connected(<PlayScreen />, true) },
  { name: 'play: joining by the QR code', size: phone, content: joiningPlayer('4821', 'idle') },
  { name: 'play: sending', size: phone, content: joiningPlayer('4821', 'sending') },
  { name: 'play: refused', size: phone, content: joiningPlayer('0000', refused) },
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
