import { lazy } from 'react';
import { Route, Routes } from 'react-router';
import { HostScreen } from './screens/host/HostScreen';
import { PlayScreen } from './screens/play/PlayScreen';
import { TvScreen } from './screens/tv/TvScreen';

// The build replaces DEV with false, which drops the page and everything it imports.
const DevPage = import.meta.env.DEV ? lazy(() => import('./dev/DevPage')) : null;

export function AppRoutes() {
  return (
    <Routes>
      <Route path="/tv" element={<TvScreen />} />
      <Route path="/host" element={<HostScreen />} />
      <Route path="/play" element={<PlayScreen />} />
      {DevPage && <Route path="/dev" element={<DevPage />} />}
      <Route path="*" element={<p className="p-6 text-xl">Такої сторінки немає</p>} />
    </Routes>
  );
}
