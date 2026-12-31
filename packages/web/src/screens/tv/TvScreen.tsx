import type { ReactElement } from 'react';
import type { TvView } from '@party-quiz/game';
import { useGame } from '@/connection/ConnectionProvider';
import { Lobby } from './Lobby';
import { NewGame } from './NewGame';
import { Round } from './Round';
import { TvLayout } from './TvLayout';

/** The return type makes a forgotten phase fail the type check. */
function drawPhase(view: TvView): ReactElement {
  switch (view.phase) {
    case 'lobby':
      return <Lobby view={view} />;
    case 'round':
      return <Round view={view} />;
  }
}

export function TvScreen() {
  const { online, view, openGame } = useGame();

  return (
    <TvLayout online={online}>
      {view?.screen === 'tv' ? drawPhase(view) : <NewGame online={online} openGame={openGame} />}
    </TvLayout>
  );
}
