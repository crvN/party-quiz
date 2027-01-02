import type { HostView, InPhase } from '@party-quiz/game';
import { BigButton } from '@/shared/BigButton';
import { Refusal } from '@/shared/Refusal';
import type { RequestState } from '@/shared/useRequest';

type Props = {
  view: InPhase<HostView, 'board'>;
  /** False for a moment after the confirmation appears, so a double tap does not confirm it. */
  settled: boolean;
  online: boolean;
  request: RequestState;
  onEnd?: () => void;
  onBack?: () => void;
};

/** Asks the host once more: an ended round cannot be continued. */
export function RoundEnding({ view, settled, online, request, onEnd, onBack }: Props) {
  const questions = view.categories.flatMap((category) => category.questions);
  const leftCount = questions.filter(({ played }) => !played).length;

  return (
    <>
      <p className="max-w-full break-words text-slate-300">{view.roundName}</p>
      <h1 className="text-3xl font-bold">Завершити раунд?</h1>
      <div>
        <p>Незіграних питань: {leftCount}</p>
        <p>Повернутися до них не можна.</p>
      </div>
      <BigButton danger disabled={!online || !settled || request === 'sending'} onClick={onEnd}>
        Завершити
      </BigButton>
      <BigButton secondary disabled={request === 'sending'} onClick={onBack}>
        Назад
      </BigButton>
      <Refusal request={request} />
    </>
  );
}
