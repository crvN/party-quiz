import { useEffect } from 'react';
import { useSearchParams } from 'react-router';
import { useGame } from '@/connection/ConnectionProvider';
import { PhoneLayout } from '@/shared/PhoneLayout';
import { useJoining } from '@/shared/useJoining';
import { JoinPlayer } from './JoinPlayer';
import { Lobby } from './Lobby';

export function PlayScreen() {
  const { online, view, joinPlayer, resume } = useGame();
  const { joining, follow } = useJoining();
  const [searchParams] = useSearchParams();
  const invitedTo = searchParams.get('code') ?? '';

  useEffect(() => resume('player', invitedTo), [resume, invitedTo]);

  return (
    <PhoneLayout online={online}>
      {view?.screen === 'play' ? (
        <Lobby view={view} />
      ) : (
        <JoinPlayer
          online={online}
          roomCode={invitedTo}
          joining={joining}
          onJoin={(roomCode, name) => follow(joinPlayer(roomCode, name))}
        />
      )}
    </PhoneLayout>
  );
}
