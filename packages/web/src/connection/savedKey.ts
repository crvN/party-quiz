export type Role = 'host' | 'player';

/** The part of localStorage used here. */
export type KeyStorage = Pick<Storage, 'getItem' | 'setItem'>;

/** The key of this phone, and the invite from the TV that it was given for. */
type SavedKey = { key: string; invite: string };

const nameOf = (role: Role) => `party-quiz:${role}`;

export function saveKey(storage: KeyStorage, role: Role, saved: SavedKey) {
  try {
    storage.setItem(nameOf(role), JSON.stringify(saved));
  } catch {
    // The browser forbids storage: the game still works until the page is closed.
  }
}

/** Finds the key for the invite, or the last key when the page was opened without one. */
export function findKey(storage: KeyStorage, role: Role, invite: string): string | null {
  try {
    const saved: SavedKey | null = JSON.parse(storage.getItem(nameOf(role)) ?? 'null');
    return saved && (!invite || saved.invite === invite) ? saved.key : null;
  } catch {
    return null;
  }
}
