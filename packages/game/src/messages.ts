/** The server's answer to a request from a phone. The reason is for people, in Ukrainian. */
export type Reply = { ok: true } | { ok: false; reason: string };
