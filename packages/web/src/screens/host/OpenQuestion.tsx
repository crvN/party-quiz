import type { HostQuestion } from '@party-quiz/game';
import { BigButton } from '@/shared/BigButton';
import type { RequestState } from '@/shared/useRequest';
import { QuestionCard } from './QuestionCard';

type Props = {
  question: HostQuestion;
  canReturn: boolean;
  online: boolean;
  request: RequestState;
  onReturn?: () => void;
  onClose?: () => void;
};

export function OpenQuestion({ question, canReturn, online, request, onReturn, onClose }: Props) {
  const disabled = !online || request === 'sending';

  return (
    <QuestionCard title="Питання на телевізорі" question={question} request={request}>
      <div />
      {canReturn ? (
        <BigButton secondary disabled={disabled} onClick={onReturn}>
          Повернути на дошку
        </BigButton>
      ) : (
        <div />
      )}
      <BigButton disabled={disabled} onClick={onClose}>
        Закрити питання
      </BigButton>
    </QuestionCard>
  );
}
