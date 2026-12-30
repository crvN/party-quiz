import { useState } from 'react';
import type { JoinReply } from '@party-quiz/game';

/** What has happened to the last request to join. */
export type Joining = 'idle' | 'sending' | { refused: string };

/** Follows a request to join. */
export function useJoining() {
  const [joining, setJoining] = useState<Joining>('idle');

  const follow = async (request: Promise<JoinReply>) => {
    setJoining('sending');
    try {
      const result = await request;
      setJoining(result.ok ? 'idle' : { refused: result.reason });
    } catch {
      setJoining({ refused: 'Сервер не відповідає. Спробуйте ще раз.' });
    }
  };

  return { joining, follow };
}
