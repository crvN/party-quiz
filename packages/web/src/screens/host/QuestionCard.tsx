import type { ReactNode } from 'react';
import type { HostQuestion } from '@party-quiz/game';
import { Refusal } from '@/shared/Refusal';
import type { RequestState } from '@/shared/useRequest';

type Props = {
  /** Who sees the question now. */
  title: string;
  question: HostQuestion;
  request: RequestState;
  /** What the host can do with it. */
  children: ReactNode;
};

/** Everything about one question: only the host may see it. */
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
      {children}
      <Refusal request={request} />
    </>
  );
}
