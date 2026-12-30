import { useGame } from '../../connection/ConnectionProvider';
import { ConnectionStatus } from '../../shared/ConnectionStatus';

export function TvScreen() {
  const { online } = useGame();

  // Sizes follow the width of the screen, so the TV stays readable from a distance.
  return (
    <div className="@container h-full">
      <main className="flex h-full flex-col items-center justify-center gap-[2cqw] text-[3cqw]">
        <h1 className="text-[7cqw] font-bold">Телевізор</h1>
        <ConnectionStatus online={online} />
      </main>
    </div>
  );
}
