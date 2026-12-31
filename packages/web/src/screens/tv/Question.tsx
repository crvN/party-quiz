import type { InPhase, TvView } from '@party-quiz/game';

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
      {/* The place of the answer is there from the start, so the question does not jump. */}
      <div className="flex min-h-[9cqw] max-w-full items-center">
        {view.phase === 'answer' && (
          <p className="max-w-full text-center text-[4cqw] leading-tight font-bold break-words text-emerald-400">
            {view.answer}
          </p>
        )}
      </div>
    </>
  );
}

/** A long question gets smaller letters, so that it fits the screen. */
function textSize(text: string): string {
  if (text.length <= 100) return 'text-[5cqw]';
  if (text.length <= 220) return 'text-[3.6cqw]';
  return 'text-[2.6cqw]';
}
