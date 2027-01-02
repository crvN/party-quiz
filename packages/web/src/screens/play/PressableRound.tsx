import { useState } from 'react';
import type { InPhase, PlayerView } from '@party-quiz/game';
import type { Connection } from '@/connection/connection';
import { useRequest } from '@/shared/useRequest';
import { Round } from './Round';

type Props = { view: InPhase<PlayerView, 'round'>; online: boolean } & Pick<Connection, 'press'>;

export function PressableRound({ view, online, press }: Props) {
  const { state, follow } = useRequest();
  const [pressedIn, setPressedIn] = useState<PlayerView | null>(null);
  // Any newer view already tells what came of the press, so the old request no longer matters.
  const pressing = pressedIn === view ? state : 'idle';

  const pressNow = () => {
    if (view.status.kind !== 'open') return;
    setPressedIn(view);
    void follow(press(view.status.questionId));
  };

  return <Round view={view} online={online} pressing={pressing} onPress={pressNow} />;
}
