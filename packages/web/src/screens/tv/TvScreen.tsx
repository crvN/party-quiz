import { useGame } from '@/connection/ConnectionProvider';
import { Lobby } from './Lobby';
import { NewGame } from './NewGame';
import { TvLayout } from './TvLayout';

export function TvScreen() {
  const { online, view, openGame } = useGame();

  return (
    <TvLayout online={online}>
      {view?.screen === 'tv' ? <Lobby view={view} /> : <NewGame online={online} openGame={openGame} />}
    </TvLayout>
  );
}
