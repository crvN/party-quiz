/** Whom the lobby is waiting for. Everyone sees the TV, so the host's key leaves it after use. */
export type Invite = { to: 'host'; hostKey: string } | { to: 'players'; roomCode: string };

/** Everything the TV may show. Everyone in the room sees it, so it never holds an answer. */
export type TvView = {
  screen: 'tv';
  phase: 'lobby';
  invite: Invite;
  roundCount: number;
  /** Questions of the rounds, without the final. */
  questionCount: number;
  /** Names, in the order of joining. */
  players: string[];
};

/** Everything the phone of the host may show. */
export type HostView = {
  screen: 'host';
  phase: 'lobby';
  roomCode: string;
  players: string[];
};

/** Everything the phone of one player may show. */
export type PlayerView = {
  screen: 'play';
  phase: 'lobby';
  name: string;
};

export type View = TvView | HostView | PlayerView;
