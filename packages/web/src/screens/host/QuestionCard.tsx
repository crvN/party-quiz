import type { ReactNode } from 'react';
import type { HostQuestion } from '@party-quiz/game';
import { Refusal } from '@/shared/Refusal';
import type { RequestState } from '@/shared/useRequest';

type Props = {
  /** Who sees the question now. */
  title: string;
  question: HostQuestion;
  request: RequestState;
  /** What the host can do with it: up to 3 rows of buttons, or empty elements in their place. */
  children: ReactNode;
};

/**
 * Everything about one question: only the host may see it.
 *
 * The buttons have 3 rows that stay the same from the preview to the answer. A button that
 * leads to the next screen has nothing in its row there, so a double tap does nothing more.
 * An attempt can begin at any moment, so «Закрити питання» has nothing in its row there either,
 * and the verdicts, which share the first row, wait for a moment: see `JudgeableAttempt`.
 * The time of the question can run out at any moment too, so «До дошки» or «До рахунку», which
 * takes the row of «Повернути на дошку», waits in the same way.
 */
export function QuestionCard({ title, question, request, children }: Props) {
  const { categoryName, price, text, answer, note } = question;

  return (
    <>
      <p className="text-slate-300">{title}</p>
      <p className="max-w-full break-words">
        {categoryName}, <span className="font-bold text-amber-300">{price}</span>
      </p>
      <h1 className="max-w-full text-2xl font-bold break-words">{text}</h1>
      <dl className="flex max-w-full flex-col gap-2 break-words">
        <div>
          <dt className="text-base text-slate-300">Відповідь</dt>
          <dd className="text-2xl font-bold text-emerald-400">{answer}</dd>
        </div>
        {note && (
          <div>
            <dt className="text-base text-slate-300">Нотатка</dt>
            <dd>{note}</dd>
          </div>
        )}
      </dl>
      <div className="grid min-h-66 w-full max-w-sm grid-rows-[repeat(3,minmax(min-content,1fr))] gap-6">
        {children}
      </div>
      <Refusal request={request} />
    </>
  );
}
