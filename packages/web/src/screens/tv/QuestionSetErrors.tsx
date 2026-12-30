import type { QuestionSetError } from '@party-quiz/game';

type Props = { errors: QuestionSetError[] };

export function QuestionSetErrors({ errors }: Props) {
  return (
    <div role="alert" className="flex min-h-0 flex-col gap-[1cqw] text-[2cqw]">
      <p className="text-amber-300">Гру не створено. Виправте файл і оберіть його ще раз:</p>
      <ul className="overflow-y-auto">
        {errors.map(({ line, reason }) => (
          <li key={`${line} ${reason}`}>
            Рядок {line}: {reason}
          </li>
        ))}
      </ul>
    </div>
  );
}
