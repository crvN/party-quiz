import type { InPhase, TvView } from '@party-quiz/game';
import { roundOver } from '@/shared/roundOver';

type Props = { view: InPhase<TvView, 'scores'> };

/** The table of 10 players and a lost connection need all the height, so a long name is cut. */
export function Scores({ view: { roundName, nextRoundName, players } }: Props) {
  const rowSize = players.length > 6 ? 'text-[2.5cqw]' : 'py-[1cqw] text-[4.2cqw]';

  return (
    <>
      <h1 className="max-w-full shrink-0 truncate text-[3.2cqw] leading-tight font-bold">
        {roundOver(roundName)}
      </h1>
      <ol aria-label="Рахунок" className="w-[72cqw]">
        {players.map(({ place, name, score }) => (
          <li
            key={name}
            className={`flex items-center gap-[3cqw] border-t border-slate-700 leading-tight ${rowSize}`}
          >
            <span className="w-[5cqw] text-right text-slate-400 tabular-nums">{place}</span>
            <span className="min-w-0 flex-1 break-words">{name}</span>
            <span className="font-bold text-amber-300 tabular-nums">{score}</span>
          </li>
        ))}
      </ol>
      <p className="max-w-full shrink-0 truncate text-[2.4cqw] leading-tight text-slate-300">
        Далі: {nextRoundName ?? 'фінал'}
      </p>
    </>
  );
}
