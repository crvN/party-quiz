import { useState } from 'react';

/** What has happened to the last request to join. */
export type Joining = 'idle' | 'sending' | { refused: string };

type Result = { ok: true } | { ok: false; reason: string };

/** Follows a request to join. After a success it stays "sending" until the view replaces the form. */
export function useJoining() {
  const [joining, setJoining] = useState<Joining>('idle');

  const follow = async (request: Promise<Result>) => {
    setJoining('sending');
    try {
      const result = await request;
      if (!result.ok) setJoining({ refused: result.reason });
    } catch {
      setJoining({ refused: 'Сервер не відповідає. Спробуйте ще раз.' });
    }
  };

  return { joining, follow };
}
