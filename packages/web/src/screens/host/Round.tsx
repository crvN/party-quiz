import type { HostView, InPhase } from '@party-quiz/game';

type Props = { view: InPhase<HostView, 'round'> };

export function Round({ view }: Props) {
  return <h1 className="max-w-full text-4xl font-bold break-words">{view.roundName}</h1>;
}
