import { useEffect, type ReactElement } from 'react';
import { useLocation } from 'react-router';
import type { HostView } from '@party-quiz/game';
import { useGame } from '@/connection/ConnectionProvider';
import { PhoneLayout } from '@/shared/PhoneLayout';
import { useRequest } from '@/shared/useRequest';
import { JoinHost } from './JoinHost';
import { Round } from './Round';
import { StartableLobby } from './StartableLobby';

export function HostScreen() {
  const { online, view, joinHost, startGame, resume } = useGame();
  const { state: joining, follow } = useRequest();
  // The key comes after #, which browsers never send to a server, so it stays out of logs.
  const hostKey = useLocation().hash.slice(1);

  useEffect(() => resume('host', hostKey), [resume, hostKey]);

  // The return type makes a forgotten phase fail the type check.
  const drawPhase = (view: HostView): ReactElement => {
    switch (view.phase) {
      case 'lobby':
        return <StartableLobby view={view} online={online} startGame={startGame} />;
      case 'round':
        return <Round view={view} />;
    }
  };

  return (
    <PhoneLayout online={online}>
      {view?.screen === 'host' ? (
        drawPhase(view)
      ) : (
        <JoinHost
          online={online}
          invited={hostKey !== ''}
          joining={joining}
          onJoin={() => follow(joinHost(hostKey))}
        />
      )}
    </PhoneLayout>
  );
}
