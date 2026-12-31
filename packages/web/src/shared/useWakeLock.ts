import { useEffect } from 'react';

/**
 * Keeps the screen on while active, where the browser can do it: only over HTTPS, and not when
 * the battery is low. Without it the game works the same, but the screen may go dark.
 */
export function useWakeLock(active: boolean) {
  useEffect(() => {
    // Plain HTTP on a home network has no Wake Lock, whatever the types say.
    if (!active || !('wakeLock' in navigator)) return;

    let lock: WakeLockSentinel | null = null;
    let asking = false;
    let askAgain = false;
    let stopped = false;

    const ask = async () => {
      if (asking) {
        askAgain = true;
        return;
      }
      if (stopped || document.visibilityState !== 'visible' || (lock && !lock.released)) return;
      asking = true;
      askAgain = false;
      try {
        lock = await navigator.wakeLock.request('screen');
        if (stopped) await lock.release();
      } catch {
        // Refused: the next tap or return to the page asks again.
      } finally {
        asking = false;
      }
      if (askAgain) void ask();
    };

    void ask();
    // The browser drops the lock when the page is hidden.
    document.addEventListener('visibilitychange', ask);
    // Some browsers allow it only after a tap. Not click: iPhones may skip it on plain text.
    document.addEventListener('pointerup', ask);
    return () => {
      stopped = true;
      document.removeEventListener('visibilitychange', ask);
      document.removeEventListener('pointerup', ask);
      void lock?.release();
    };
  }, [active]);
}
