// Datensicherung als Datei: anlegen (Teilen-Menü oder Download) und wieder einlesen.
// Was in der Datei steht und wie sie eingespielt wird, regelt js/store.js.
import { dateKey } from './util.js';
import { BackupError } from './store.js';

/**
 * Sicherung als Datei übergeben. Gibt 'shared', 'downloaded' oder 'cancelled' zurück.
 * Muss direkt nach einem Fingertipp laufen, sonst verbietet das iPhone das Teilen-Menü.
 */
export async function saveBackupFile(backup) {
  const name = `teller-sicherung-${dateKey(new Date())}.json`;
  const file = new File([JSON.stringify(backup)], name, { type: 'application/json' });

  // Handy: Teilen-Menü mit „In Dateien sichern“. Am Computer ist ein Download praktischer.
  const isTouch = matchMedia('(pointer: coarse)').matches;
  if (isTouch && navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file] });
      return 'shared';
    } catch (error) {
      if (error.name === 'AbortError') return 'cancelled';
      // Teilen hat nicht geklappt → unten als Download versuchen
    }
  }

  const link = document.createElement('a');
  link.href = URL.createObjectURL(file);
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 60000); // Speicher später wieder freigeben
  return 'downloaded';
}

/** Ausgewählte Datei lesen. */
export async function readBackupFile(file) {
  try {
    return JSON.parse(await file.text());
  } catch {
    throw new BackupError('Diese Datei lässt sich nicht lesen. Wähle eine Datei, die mit „teller-sicherung“ beginnt.');
  }
}
