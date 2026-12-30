/** The server's answer to a phone that wants to join: its own key, or a reason in Ukrainian. */
export type JoinReply = { ok: true; key: string } | { ok: false; reason: string };
