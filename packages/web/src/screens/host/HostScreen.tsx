import { useEffect } from 'react';
import { useLocation } from 'react-router';
import { useGame } from '@/connection/ConnectionProvider';
import { PhoneLayout } from '@/shared/PhoneLayout';
import { useJoining } from '@/shared/useJoining';
import { JoinHost } from './JoinHost';
import { Lobby } from './Lobby';

export function HostScreen() {
  const { online, view, joinHost, resume } = useGame();
  const { joining, follow } = useJoining();
  // The key comes after #, which browsers never send to a server, so it stays out of logs.
  const hostKey = useLocation().hash.slice(1);

  useEffect(() => resume('host', hostKey), [resume, hostKey]);

  return (
    <PhoneLayout online={online}>
      {view?.screen === 'host' ? (
        <Lobby view={view} />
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
