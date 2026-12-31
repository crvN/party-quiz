import type { HostQuestion } from '@party-quiz/game';
import { BigButton } from '@/shared/BigButton';
import type { RequestState } from '@/shared/useRequest';
import { QuestionCard } from './QuestionCard';

type Props = {
  question: HostQuestion;
  online: boolean;
  request: RequestState;
  onLeave?: () => void;
};

export function ShownAnswer({ question, online, request, onLeave }: Props) {
  return (
    <QuestionCard title="Відповідь на телевізорі" question={question} request={request}>
      <BigButton disabled={!online || request === 'sending'} onClick={onLeave}>
        До дошки
      </BigButton>
      {/* As tall as «Закрити питання», which a double tap would otherwise turn into «До дошки». */}
      <div className="h-18" />
    </QuestionCard>
  );
}
