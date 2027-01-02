import type { HostView, InPhase } from '@party-quiz/game';
import { BigButton } from '@/shared/BigButton';

type Props = {
  view: InPhase<HostView, 'board'>;
  onPick?: (questionId: number) => void;
  onEndRound?: () => void;
};

export function Board({ view, onPick, onEndRound }: Props) {
  return (
    <>
      <h1 className="max-w-full text-4xl font-bold break-words">{view.roundName}</h1>
      {/* The board of a round never changes its order, so the position identifies a category. */}
      {view.categories.map(({ name, questions }, index) => (
        <section key={index} className="w-full max-w-sm">
          <h2 className="mb-2 break-words text-slate-300">{name}</h2>
          <div className="grid grid-cols-3 gap-2">
            {questions.map(({ id, price, played }) => (
              <button
                key={id}
                aria-label={`${name}, ${price}`}
                disabled={played}
                onClick={() => onPick?.(id)}
                className="rounded-xl bg-indigo-700 py-3 text-2xl font-bold disabled:bg-slate-900 disabled:text-slate-600"
              >
                {price}
              </button>
            ))}
          </div>
        </section>
      ))}
      <BigButton secondary onClick={onEndRound}>
        Завершити раунд
      </BigButton>
    </>
  );
}
