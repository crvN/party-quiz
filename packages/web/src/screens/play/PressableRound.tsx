import type { InPhase, PlayerView } from '@party-quiz/game';
import type { Connection } from '@/connection/connection';
import { useRequest } from '@/shared/useRequest';
import { Round } from './Round';

type Props = { view: InPhase<PlayerView, 'round'>; online: boolean } & Pick<Connection, 'press'>;

/** Once the status of the player changes, the view tells what came of the press. */
export function PressableRound(props: Props) {
  // A new key forgets the request about the old status.
  return <RoundWithRequest key={props.view.status.kind} {...props} />;
}

function RoundWithRequest({ view, online, press }: Props) {
  const { state, follow } = useRequest();

  const pressNow = () => {
    if (view.status.kind !== 'open') return;
    void follow(press(view.status.questionId));
  };

  return <Round view={view} online={online} pressing={state} onPress={pressNow} />;
}
