import type { PlayerView } from '@party-quiz/game';

type Props = { view: PlayerView };

export function Lobby({ view }: Props) {
  return (
    <>
      <h1 className="max-w-full text-4xl font-bold break-words">{view.name}</h1>
      <p>Ви в грі. Чекаємо на початок.</p>
    </>
  );
}
