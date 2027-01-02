import { useEffect, useState } from 'react';

/** Nobody reads a new screen faster than this, but the second tap of a double one comes sooner. */
const settlingTime = 500;

/**
 * False for a moment after the screen appears. Others, or the time, can change the screen just
 * before a tap, and then the tap is meant for the previous one.
 */
export function useSettled(): boolean {
  const [settled, setSettled] = useState(false);

  useEffect(() => {
    const timer = setTimeout(() => setSettled(true), settlingTime);
    return () => clearTimeout(timer);
  }, []);

  return settled;
}
