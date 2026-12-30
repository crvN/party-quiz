import type { ReactNode } from 'react';
import { createGame, type TvView } from '@party-quiz/game';
import { ConnectionProvider } from '@/connection/ConnectionProvider';
import { createFakeConnection } from '@/connection/fakeConnection';
import { HostScreen } from '@/screens/host/HostScreen';
import { PlayScreen } from '@/screens/play/PlayScreen';
import { StartScreen, type Upload } from '@/screens/tv/StartScreen';
import { TvLayout } from '@/screens/tv/TvLayout';
import { TvScreen } from '@/screens/tv/TvScreen';

const questionSet = `# Раунд 1
## Кіно
100: Як звали корабель, на якому пливли Джек і Роуз?
= Титанік
# Фінал
Натяк: Космос
Питання: Яка планета найменша?
= Меркурій`;

function open(source: string) {
  const result = createGame(source, '4821');
  return result.ok
    ? { view: result.game.tvView(), errors: [] }
    : { view: null, errors: result.errors };
}

const lobby = open(questionSet).view;
const { errors } = open(questionSet.replace('= Титанік\n', '').replace('Натяк: Космос\n', ''));

const connected = (screen: ReactNode, online: boolean, view: TvView | null = null) => (
  <ConnectionProvider connection={createFakeConnection(online, { view })}>
    {screen}
  </ConnectionProvider>
);

const uploading = (upload: Upload) => (
  <TvLayout online>
    <StartScreen online upload={upload} />
  </TvLayout>
);

const tv = 'h-90 w-160';
const phone = 'h-160 w-80';

const states = [
  { name: 'tv: online', size: tv, content: connected(<TvScreen />, true) },
  { name: 'tv: offline', size: tv, content: connected(<TvScreen />, false) },
  { name: 'tv: lobby', size: tv, content: connected(<TvScreen />, true, lobby) },
  { name: 'tv: sending the file', size: tv, content: uploading('sending') },
  { name: 'tv: upload failed', size: tv, content: uploading('failed') },
  { name: 'tv: mistakes in the file', size: tv, content: uploading({ errors }) },
  { name: 'host: online', size: phone, content: connected(<HostScreen />, true) },
  { name: 'host: offline', size: phone, content: connected(<HostScreen />, false) },
  { name: 'play: online', size: phone, content: connected(<PlayScreen />, true) },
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
