import type { HostView, InPhase } from '@party-quiz/game';
import { BigButton } from '@/shared/BigButton';
import { Refusal } from '@/shared/Refusal';
import { roundOver } from '@/shared/roundOver';
import type { RequestState } from '@/shared/useRequest';

type Props = {
  view: InPhase<HostView, 'scores'>;
  /** False for a moment after the scores appear, while a tap may be meant for the last screen. */
  settled: boolean;
  online: boolean;
  request: RequestState;
  onNext?: () => void;
};

export function RoundScores({ view, settled, online, request, onNext }: Props) {
  const { roundName, nextRound } = view;

  return (
    <>
      <h1 className="max-w-full text-3xl font-bold break-words">{roundOver(roundName)}</h1>
      <p className="text-slate-300">Рахунок на телевізорі</p>
      {nextRound ? (
        <BigButton disabled={!online || !settled || request === 'sending'} onClick={onNext}>
          Далі: {nextRound.name}
        </BigButton>
      ) : (
        <p>Далі: фінал</p>
      )}
      <Refusal request={request} />
    </>
  );
}
