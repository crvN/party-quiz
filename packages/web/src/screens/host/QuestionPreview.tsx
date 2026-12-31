import type { HostQuestion } from '@party-quiz/game';
import { BigButton } from '@/shared/BigButton';
import type { RequestState } from '@/shared/useRequest';
import { QuestionCard } from './QuestionCard';

type Props = {
  question: HostQuestion;
  online: boolean;
  opening: RequestState;
  onOpen?: () => void;
  onBack?: () => void;
};

export function QuestionPreview({ question, online, opening, onOpen, onBack }: Props) {
  return (
    <QuestionCard title="Бачите лише ви" question={question} request={opening}>
      <BigButton disabled={!online || opening === 'sending'} onClick={onOpen}>
        Відкрити
      </BigButton>
      <BigButton secondary onClick={onBack}>
        Назад
      </BigButton>
    </QuestionCard>
  );
}
