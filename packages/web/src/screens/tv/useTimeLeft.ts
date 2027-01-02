import { useEffect, useState } from 'react';
import type { InPhase, TvView } from '@party-quiz/game';

type TimedView = InPhase<TvView, 'question'>;

/**
 * Milliseconds left, counted down from the time in the last view. At zero it only waits: the
 * server ends the time.
 * Every view starts the count again, even with the same time in it.
 */
export function useTimeLeft(view: TimedView): number {
  const [passed, setPassed] = useState({ view, milliseconds: 0 });

  useEffect(() => {
    const start = performance.now();
    const timer = setInterval(
      () => setPassed({ view, milliseconds: performance.now() - start }),
      100,
    );
    return () => clearInterval(timer);
  }, [view]);

  // Right after a new view arrives, the count still belongs to the previous one.
  const milliseconds = passed.view === view ? passed.milliseconds : 0;
  return Math.max(0, view.timeLeft - milliseconds);
}
