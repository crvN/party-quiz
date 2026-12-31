import type { InPhase, TvView } from '@party-quiz/game';

type Props = { view: InPhase<TvView, 'round'> };

export function Round({ view }: Props) {
  return <h1 className="text-[7cqw] font-bold">{view.roundName}</h1>;
}
