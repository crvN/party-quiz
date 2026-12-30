import { useState, type ChangeEvent } from 'react';
import type { QuestionSetError } from '@party-quiz/game';
import type { Connection } from '@/connection/connection';
import { QuestionSetErrors } from './QuestionSetErrors';

type Upload = 'idle' | 'sending' | 'failed' | { errors: QuestionSetError[] };

type Props = { online: boolean; openGame: Connection['openGame'] };

export function NewGame({ online, openGame }: Props) {
  const [upload, setUpload] = useState<Upload>('idle');
  const disabled = !online || upload === 'sending';

  const send = async (event: ChangeEvent<HTMLInputElement>) => {
    const input = event.target;
    const file = input.files?.[0];
    if (!file) return;

    setUpload('sending');
    try {
      const result = await openGame(file);
      setUpload(result.ok ? 'idle' : { errors: result.errors });
    } catch {
      setUpload('failed');
    }
    // Without this the browser ignores choosing the same file again after it was corrected.
    input.value = '';
  };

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
          onChange={send}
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
