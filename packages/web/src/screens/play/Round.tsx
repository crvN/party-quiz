import type { InPhase, PlayerView } from '@party-quiz/game';

type Props = { view: InPhase<PlayerView, 'round'> };

export function Round({ view }: Props) {
  return (
    <>
      <h1 className="max-w-full text-4xl font-bold break-words">{view.name}</h1>
      <p className="max-w-full break-words">{view.roundName}</p>
    </>
  );
}
