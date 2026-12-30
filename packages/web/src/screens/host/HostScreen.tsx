import { useGame } from '../../connection/ConnectionProvider';
import { ConnectionStatus } from '../../shared/ConnectionStatus';

export function HostScreen() {
  const { online } = useGame();

  return (
    <main className="flex h-full flex-col items-center justify-center gap-4 p-6 text-xl">
      <h1 className="text-4xl font-bold">Хост</h1>
      <ConnectionStatus online={online} />
    </main>
  );
}
