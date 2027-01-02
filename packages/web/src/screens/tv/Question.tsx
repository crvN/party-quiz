import type { InPhase, TvView } from '@party-quiz/game';
import { useTimeLeft } from './useTimeLeft';

type Props = { view: InPhase<TvView, 'question' | 'answer'> };

/** The name, the answer and the time have places of their own, so the question never jumps. */
export function Question({ view }: Props) {
  const { categoryName, price, text } = view;

  return (
    <>
      <div className="flex max-w-full flex-1 flex-col items-center justify-center gap-[2cqw]">
        <p className="max-w-full text-center break-words text-slate-300">
          {categoryName}, <span className="font-bold text-amber-300">{price}</span>
        </p>
        <h1
          className={`max-w-full text-center leading-tight font-bold break-words ${textSize(text)}`}
        >
          {text}
        </h1>
        <div className="flex min-h-[9cqw] max-w-full items-center text-center text-[4cqw] leading-tight font-bold">
          {view.phase === 'answer' ? (
            <p className="max-w-full break-words text-emerald-400">{view.answer}</p>
          ) : (
            view.answering && (
              <p className="max-w-full break-words text-amber-300">Відповідає {view.answering}</p>
            )
          )}
        </div>
      </div>
      <div className="h-[5cqw] w-full">{view.phase === 'question' && <TimeBar view={view} />}</div>
    </>
  );
}

/** Time for the answer is yellow, like everything about the attempt. */
function TimeBar({ view }: { view: InPhase<TvView, 'question'> }) {
  const timeLeft = useTimeLeft(view);
  const percentLeft = (timeLeft / view.timeLimit) * 100;

  return (
    <div className="flex h-full items-center gap-[2cqw]">
      <div
        role="progressbar"
        aria-label="Час"
        aria-valuenow={Math.round(percentLeft)}
        className="h-[2cqw] flex-1 overflow-hidden rounded-full bg-slate-800"
      >
        <div
          className={`h-full rounded-full transition-[width] duration-100 ease-linear ${view.answering ? 'bg-amber-300' : 'bg-indigo-500'}`}
          style={{ width: `${percentLeft}%` }}
        />
      </div>
      <p
        role="timer"
        className={`w-[6cqw] text-right text-[5cqw] leading-none font-bold tabular-nums ${view.answering ? 'text-amber-300' : ''}`}
      >
        {Math.ceil(timeLeft / 1000)}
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
