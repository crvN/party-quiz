import type { InPhase, TvView } from '@party-quiz/game';
import { useSecondsLeft } from './useSecondsLeft';

type Props = { view: InPhase<TvView, 'question' | 'answer'> };

export function Question({ view }: Props) {
  const { categoryName, price, text } = view;

  return (
    <>
      <p className="max-w-full text-center break-words text-slate-300">
        {categoryName}, <span className="font-bold text-amber-300">{price}</span>
      </p>
      <h1
        className={`max-w-full text-center leading-tight font-bold break-words ${textSize(text)}`}
      >
        {text}
      </h1>
      {/* The time and the answer share one place, so the question does not jump. */}
      <div className="flex min-h-[9cqw] max-w-full items-center">
        {view.phase === 'question' ? (
          <TimeLeft view={view} />
        ) : (
          <p className="max-w-full text-center text-[4cqw] leading-tight font-bold break-words text-emerald-400">
            {view.answer}
          </p>
        )}
      </div>
    </>
  );
}

/** Who answers now and for how long, or how long everyone may press. */
function TimeLeft({ view }: { view: InPhase<TvView, 'question'> }) {
  const seconds = useSecondsLeft(view);

  return (
    <div
      className={`flex max-w-full items-center gap-[2.5cqw] font-bold ${view.answering ? 'text-amber-300' : ''}`}
    >
      {view.answering && <p className="min-w-0 break-words">Відповідає {view.answering}</p>}
      <p role="timer" className="text-[7cqw] leading-none tabular-nums">
        {seconds}
      </p>
    </div>
  );
}

/** A long question gets smaller letters, so that it fits the screen. */
function textSize(text: string): string {
  if (text.length <= 100) return 'text-[5cqw]';
  if (text.length <= 220) return 'text-[3.6cqw]';
  return 'text-[2.6cqw]';
}
