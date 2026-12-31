import { useEffect, type ReactElement } from 'react';
import { useSearchParams } from 'react-router';
import type { PlayerView } from '@party-quiz/game';
import { useGame } from '@/connection/ConnectionProvider';
import { PhoneLayout } from '@/shared/PhoneLayout';
import { useRequest } from '@/shared/useRequest';
import { JoinPlayer } from './JoinPlayer';
import { Lobby } from './Lobby';
import { Round } from './Round';

/** The return type makes a forgotten phase fail the type check. */
function drawPhase(view: PlayerView): ReactElement {
  switch (view.phase) {
    case 'lobby':
      return <Lobby view={view} />;
    case 'round':
      return <Round view={view} />;
  }
}

export function PlayScreen() {
  const { online, view, joinPlayer, resume } = useGame();
  const { state: joining, follow } = useRequest();
  const [searchParams, setSearchParams] = useSearchParams();
  const invitedTo = searchParams.get('code') ?? '';

  useEffect(() => resume('player', invitedTo), [resume, invitedTo]);

  const join = (roomCode: string, name: string) => {
    // A reload finds the way back by the code in the address.
    setSearchParams({ code: roomCode }, { replace: true });
    void follow(joinPlayer(roomCode, name));
  };

  return (
    <PhoneLayout online={online}>
      {view?.screen === 'play' ? (
        drawPhase(view)
      ) : (
        <JoinPlayer
          online={online}
          roomCode={invitedTo}
          joining={joining}
          onJoin={join}
        />
      )}
    </PhoneLayout>
  );
}
