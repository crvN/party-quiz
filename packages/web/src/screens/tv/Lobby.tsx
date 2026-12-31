import type { InPhase, TvView } from '@party-quiz/game';
import { InviteQr } from './InviteQr';

type Props = { view: InPhase<TvView, 'lobby'> };

export function Lobby({ view }: Props) {
  const { invite, players } = view;

  return (
    <>
      {invite.to === 'host' ? (
        <>
          <h1>Хост, відскануйте код</h1>
          <InviteQr title="QR-код хоста" path={`/host#${invite.hostKey}`} />
        </>
      ) : (
        <div className="flex items-center gap-[4cqw]">
          <InviteQr title="QR-код гравців" path={`/play?code=${invite.roomCode}`} />
          <div>
            <h1>Код кімнати</h1>
            <p className="text-[12cqw] leading-none font-bold tracking-widest">{invite.roomCode}</p>
            <p className="text-[2cqw] text-slate-300">{window.location.host}/play</p>
          </div>
        </div>
      )}
      {players.length > 0 && (
        <ul aria-label="Гравці" className="flex flex-wrap justify-center gap-x-[3cqw]">
          {/* Players are only added at the end, so the position identifies one. */}
          {players.map((name, index) => (
            <li key={index}>{name}</li>
          ))}
        </ul>
      )}
      <div className="flex gap-[4cqw] text-[2cqw] text-slate-300">
        <p>Раундів: {view.roundCount}</p>
        <p>Питань: {view.questionCount}</p>
      </div>
    </>
  );
}
