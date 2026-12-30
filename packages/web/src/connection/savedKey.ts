export type Role = 'host' | 'player';

/** The part of localStorage used here. */
export type KeyStorage = Pick<Storage, 'getItem' | 'setItem'>;

/** An invite is what a phone joins with: the host's key from the TV or a room code. */
const nameOf = (role: Role, invite: string) => `party-quiz:${role}:${invite}`;

/** Finds the secret key this phone made for the invite. */
export function findKey(storage: KeyStorage, role: Role, invite: string): string | null {
  return storage.getItem(nameOf(role, invite));
}

/** Makes a secret key for the invite and saves it. */
export function createKey(storage: KeyStorage, role: Role, invite: string): string {
  // Not randomUUID: browsers have it only over HTTPS, and a laptop at home serves plain HTTP.
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  const key = Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('');
  storage.setItem(nameOf(role, invite), key);
  return key;
}
