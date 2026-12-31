import { createContext, use, useSyncExternalStore, type ReactNode } from 'react';
import type { Connection } from './connection';

const ConnectionContext = createContext<Connection | null>(null);

type Props = { connection: Connection; children: ReactNode };

export function ConnectionProvider({ connection, children }: Props) {
  return <ConnectionContext value={connection}>{children}</ConnectionContext>;
}

export function useGame() {
  const connection = use(ConnectionContext);
  if (!connection) throw new Error('useGame needs a ConnectionProvider above it');

  const online = useSyncExternalStore(connection.subscribe, connection.isOnline);
  const view = useSyncExternalStore(connection.subscribe, connection.getView);
  const { openGame, joinHost, joinPlayer, startGame, resume } = connection;
  return { online, view, openGame, joinHost, joinPlayer, startGame, resume };
}
