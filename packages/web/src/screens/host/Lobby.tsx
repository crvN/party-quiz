import type { HostView, InPhase, Reply } from '@party-quiz/game';
import { BigButton } from '@/shared/BigButton';
import { Refusal } from '@/shared/Refusal';
import { useRequest } from '@/shared/useRequest';

type Props = {
  view: InPhase<HostView, 'lobby'>;
  online: boolean;
  onStart: () => Promise<Reply>;
};

export function Lobby({ view, online, onStart }: Props) {
  const { state: starting, follow } = useRequest();

  return (
    <>
      <h1 className="text-4xl font-bold">Лобі {view.roomCode}</h1>
      <h2 id="host-players" className="text-slate-300">
        Гравці
      </h2>
      {view.players.length === 0 ? (
        <p>Поки нікого</p>
      ) : (
        <ul aria-labelledby="host-players" className="flex flex-col gap-2 text-2xl">
          {/* Players are only added at the end, so the position identifies one. */}
          {view.players.map((name, index) => (
            <li key={index}>{name}</li>
          ))}
        </ul>
      )}
      <BigButton
        disabled={!online || view.startRefusal !== null || starting === 'sending'}
        onClick={() => follow(onStart())}
      >
        Почати гру
      </BigButton>
      {view.startRefusal && <p className="text-slate-300">{view.startRefusal}</p>}
      <Refusal request={starting} />
    </>
  );
}
