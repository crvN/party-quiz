import type { ChangeEventHandler } from 'react';
import type { QuestionSetError } from '@party-quiz/game';
import { QuestionSetErrors } from './QuestionSetErrors';

/** What has happened to the last chosen file. */
export type Upload = 'idle' | 'sending' | 'failed' | { errors: QuestionSetError[] };

type Props = { online: boolean; upload: Upload; onChange?: ChangeEventHandler<HTMLInputElement> };

export function StartScreen({ online, upload, onChange }: Props) {
  const disabled = !online || upload === 'sending';

  return (
    <>
      <h1 className="text-[7cqw] font-bold">Party Quiz</h1>
      <label
        className={`rounded-[1cqw] bg-emerald-600 px-[4cqw] py-[1.5cqw] font-bold focus-within:outline-[0.4cqw] focus-within:outline-offset-[0.4cqw] focus-within:outline-white ${
          disabled ? 'opacity-50' : 'cursor-pointer hover:bg-emerald-500'
        }`}
      >
        Нова гра
        <input
          type="file"
          accept=".md,.txt"
          className="sr-only"
          disabled={disabled}
          onChange={onChange}
        />
      </label>
      {upload === 'failed' && (
        <p role="alert" className="text-amber-300">
          Не вдалося завантажити файл. Спробуйте ще раз.
        </p>
      )}
      {typeof upload === 'object' && <QuestionSetErrors errors={upload.errors} />}
    </>
  );
}
