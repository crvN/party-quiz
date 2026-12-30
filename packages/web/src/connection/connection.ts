import { io } from 'socket.io-client';

/** What a screen knows about its link to the server. */
export type Connection = {
  isOnline: () => boolean;
  subscribe: (onChange: () => void) => () => void;
};

export function connectToServer(): Connection {
  const socket = io();

  return {
    isOnline: () => socket.connected,
    subscribe: (onChange) => {
      socket.on('connect', onChange);
      socket.on('disconnect', onChange);
      return () => {
        socket.off('connect', onChange);
        socket.off('disconnect', onChange);
      };
    },
  };
}
