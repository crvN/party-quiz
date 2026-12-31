import { AppRoutes } from './AppRoutes';
import { useGame } from './connection/ConnectionProvider';
import { useWakeLock } from './shared/useWakeLock';

export function App() {
  const { view } = useGame();
  useWakeLock(view !== null);

  return <AppRoutes />;
}
