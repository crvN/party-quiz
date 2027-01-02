import type { HostQuestion } from '@party-quiz/game';
import { BigButton } from '@/shared/BigButton';
import type { RequestState } from '@/shared/useRequest';
import { QuestionCard } from './QuestionCard';

type Props = {
  question: HostQuestion;
  /** After the last question the scores come instead of the board. */
  lastInRound: boolean;
  /** False for a moment after the answer appears, while a tap may be meant for the question. */
  settled: boolean;
  online: boolean;
  request: RequestState;
  onLeave?: () => void;
};

export function ShownAnswer({ question, lastInRound, settled, online, request, onLeave }: Props) {
  return (
    <QuestionCard title="Відповідь на телевізорі" question={question} request={request}>
      <div />
      <BigButton disabled={!online || !settled || request === 'sending'} onClick={onLeave}>
        {lastInRound ? 'До рахунку' : 'До дошки'}
      </BigButton>
    </QuestionCard>
  );
}
