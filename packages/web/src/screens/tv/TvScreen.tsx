import { useGame } from '@/connection/ConnectionProvider';
import { ConnectionStatus } from '@/shared/ConnectionStatus';
import { Lobby } from './Lobby';
import { NewGame } from './NewGame';

export function TvScreen() {
  const { online, view, openGame } = useGame();

  // Sizes follow the width of the screen, so the TV stays readable from a distance.
  return (
    <div className="@container h-full">
      <main className="flex h-full flex-col items-center justify-center gap-[2cqw] p-[3cqw] text-[3cqw]">
        {view ? <Lobby view={view} /> : <NewGame online={online} openGame={openGame} />}
        <ConnectionStatus online={online} />
      </main>
    </div>
  );
}
