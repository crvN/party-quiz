import type { HostView } from '@party-quiz/game';

type Props = { view: HostView };

export function Lobby({ view }: Props) {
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
    </>
  );
}
