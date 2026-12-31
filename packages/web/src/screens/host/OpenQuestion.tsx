import type { HostQuestion } from '@party-quiz/game';
import { BigButton } from '@/shared/BigButton';
import type { RequestState } from '@/shared/useRequest';
import { QuestionCard } from './QuestionCard';

type Props = {
  question: HostQuestion;
  online: boolean;
  request: RequestState;
  onReturn?: () => void;
  onClose?: () => void;
};

/**
 * The button that shows the answer to everyone stands lower than «Відкрити» did, so a double
 * tap on that one cannot press it.
 */
export function OpenQuestion({ question, online, request, onReturn, onClose }: Props) {
  const disabled = !online || request === 'sending';

  return (
    <QuestionCard title="Питання на телевізорі" question={question} request={request}>
      <BigButton secondary disabled={disabled} onClick={onReturn}>
        Повернути на дошку
      </BigButton>
      <BigButton disabled={disabled} onClick={onClose}>
        Закрити питання
      </BigButton>
    </QuestionCard>
  );
}
