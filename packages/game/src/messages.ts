/** The server's answer to a phone that wants to join. The reason is for people, in Ukrainian. */
export type JoinReply = { ok: true } | { ok: false; reason: string };
