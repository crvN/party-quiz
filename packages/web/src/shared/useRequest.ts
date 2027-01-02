import { useState } from 'react';
import type { Reply } from '@party-quiz/game';

/** What has happened to the last request to the server. */
export type RequestState = 'idle' | 'sending' | { refused: string };

/** Follows the requests of one kind, such as joining. */
export function useRequest() {
  const [state, setState] = useState<RequestState>('idle');

  const follow = async (request: Promise<Reply>) => {
    setState('sending');
    try {
      const reply = await request;
      setState(reply.ok ? 'idle' : { refused: reply.reason });
    } catch {
      setState({ refused: 'Сервер не відповідає. Спробуйте ще раз.' });
    }
  };

  /** Hides an old refusal once it no longer matters. */
  const forget = () => setState('idle');

  return { state, follow, forget };
}
