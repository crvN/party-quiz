import type { HostAttempt, HostQuestion } from '@party-quiz/game';
import { BigButton } from '@/shared/BigButton';
import type { RequestState } from '@/shared/useRequest';
import { QuestionCard } from './QuestionCard';

type Props = {
  question: HostQuestion;
  attempt: HostAttempt;
  canReturn: boolean;
  online: boolean;
  request: RequestState;
  onCorrect?: () => void;
  onWrong?: () => void;
  onReturn?: () => void;
};

/** A player answers aloud, and the host decides whether the answer is right. */
export function Attempt(props: Props) {
  const { question, attempt, canReturn, online, request, onCorrect, onWrong, onReturn } = props;
  const disabled = !online || request === 'sending';

  return (
    <QuestionCard title={`Відповідає ${attempt.player}`} question={question} request={request}>
      <div className="grid grid-cols-2 gap-5">
        <BigButton half danger disabled={disabled} onClick={onWrong}>
          Невірно
        </BigButton>
        <BigButton half disabled={disabled} onClick={onCorrect}>
          Правильно
        </BigButton>
      </div>
      {canReturn && (
        <BigButton secondary disabled={disabled} onClick={onReturn}>
          Повернути на дошку
        </BigButton>
      )}
    </QuestionCard>
  );
}
