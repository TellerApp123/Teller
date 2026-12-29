// Verschlüsselt die Sicherung mit einem Passwort. Genutzt wird nur, was der Browser selbst
// mitbringt (Web Crypto). Ohne das Passwort kann niemand die Datei lesen, auch wir nicht.
import { BackupError } from './store.js';

// So oft wird das Passwort durchgerechnet. Das kostet dich einen kurzen Moment,
// macht aber das massenhafte Ausprobieren von Passwörtern sehr langsam.
const ROUNDS = 600000;
const MAX_ROUNDS = 5000000; // Schutz vor veränderten Dateien, die das Handy lahmlegen würden

const toBase64 = (bytes) => {
  let text = '';
  for (const byte of bytes) text += String.fromCharCode(byte);
  return btoa(text);
};
const fromBase64 = (text) => Uint8Array.from(atob(text), (char) => char.charCodeAt(0));

/** Macht aus dem Passwort einen Schlüssel. salt = Zufallswert, damit jede Datei anders aussieht. */
async function makeKey(password, salt, rounds) {
  const raw = await crypto.subtle.importKey('raw', new TextEncoder().encode(password.normalize('NFC')), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: rounds }, raw,
    { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
}

/** Beliebiges Objekt → verschlüsseltes Objekt für die Datei */
export async function encryptBackup(backup, password) {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const key = await makeKey(password, salt, ROUNDS);
  const data = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, new TextEncoder().encode(JSON.stringify(backup)));
  return { app: 'teller', version: 2, runden: ROUNDS, salt: toBase64(salt), iv: toBase64(iv), daten: toBase64(new Uint8Array(data)) };
}

export const isEncrypted = (file) => file?.app === 'teller' && file.version === 2;

/** Gegenstück zu encryptBackup(). Wirft einen BackupError, wenn das Passwort nicht passt. */
export async function decryptBackup(file, password) {
  if (!password) throw new BackupError('Gib zuerst das Passwort dieser Sicherung ein.');
  try {
    if (!Number.isInteger(file.runden) || file.runden < 1 || file.runden > MAX_ROUNDS) throw new Error('runden');
    const key = await makeKey(password, fromBase64(file.salt), file.runden);
    const data = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: fromBase64(file.iv) }, key, fromBase64(file.daten));
    return JSON.parse(new TextDecoder().decode(data));
  } catch {
    throw new BackupError('Das Passwort passt nicht, oder die Datei ist beschädigt.');
  }
}
