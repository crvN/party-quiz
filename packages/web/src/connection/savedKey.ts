export type Role = 'host' | 'player';

/** The part of localStorage used here. */
export type KeyStorage = Pick<Storage, 'getItem' | 'setItem'>;

/** The key of this phone, and what it joins with: the host's key from the TV or a room code. */
type SavedKey = { key: string; invite: string };

const nameOf = (role: Role) => `party-quiz:${role}`;

/** Finds the key this phone made for the invite. */
export function findKey(storage: KeyStorage, role: Role, invite: string): string | null {
  try {
    const saved: SavedKey | null = JSON.parse(storage.getItem(nameOf(role)) ?? 'null');
    return saved?.invite === invite ? saved.key : null;
  } catch {
    return null;
  }
}

/** Makes a secret key for the invite and saves it. */
export function createKey(storage: KeyStorage, role: Role, invite: string): string {
  // Not randomUUID: browsers have it only over HTTPS, and a laptop at home serves plain HTTP.
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  const key = Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('');
  try {
    storage.setItem(nameOf(role), JSON.stringify({ key, invite } satisfies SavedKey));
  } catch {
    // The browser forbids storage: the game still works until the page is closed.
  }
  return key;
}
