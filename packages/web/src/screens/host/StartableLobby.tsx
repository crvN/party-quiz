import type { HostView, InPhase, Reply } from '@party-quiz/game';
import { useRequest } from '@/shared/useRequest';
import { Lobby } from './Lobby';

type Props = {
  view: InPhase<HostView, 'lobby'>;
  online: boolean;
  startGame: () => Promise<Reply>;
};

/** Holds the request to start, so that a failed one is forgotten together with its lobby. */
export function StartableLobby({ view, online, startGame }: Props) {
  const { state, follow } = useRequest();

  return (
    <Lobby view={view} online={online} starting={state} onStart={() => follow(startGame())} />
  );
}
