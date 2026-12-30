import type { TvView } from '@party-quiz/game';

type Props = { view: TvView };

export function Lobby({ view }: Props) {
  return (
    <>
      <h1>Код кімнати</h1>
      <p className="text-[16cqw] leading-none font-bold tracking-widest">{view.roomCode}</p>
      <div className="flex gap-[4cqw] text-slate-300">
        <p>Раундів: {view.roundCount}</p>
        <p>Питань: {view.questionCount}</p>
      </div>
    </>
  );
}
