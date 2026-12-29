// Speichern und Laden. Nur diese Datei greift auf localStorage zu (siehe CLAUDE.md).
// localStorage ist ein kleiner Speicher im Browser: Er hält Text unter einem Namen,
// auch wenn man die Seite schließt. Wir speichern dort JSON.

const PREFIX = 'teller:';

export const DEFAULT_GOALS = { kcal: 2200, protein: 140, kh: 240, fett: 75 };

function read(key) {
  try {
    return JSON.parse(localStorage.getItem(PREFIX + key));
  } catch {
    return null; // kaputter Inhalt oder Speicher gesperrt → so tun, als wäre nichts da
  }
}

/** Gibt true zurück, wenn das Speichern geklappt hat. */
function write(key, value) {
  try {
    localStorage.setItem(PREFIX + key, JSON.stringify(value));
    return true;
  } catch {
    return false; // z. B. Speicher voll oder privates Surfen
  }
}

// ---------- Ziele ----------

export function loadGoals() {
  const saved = read('settings');
  return { ...DEFAULT_GOALS, ...(saved?.goals || {}) };
}

export function saveGoals(goals) {
  return write('settings', { goals });
}

// ---------- Tage ----------
// Jeder Tag liegt unter "teller:d2026-11-30" als { entries: [...] }.
// Einmal gelesene Tage merken wir uns im Zwischenspeicher dayCache.

const dayCache = {};

/** Einträge eines Tages (Liste wird direkt verändert und dann mit saveDay gespeichert). */
export function getDay(key) {
  if (!dayCache[key]) {
    const saved = read('d' + key);
    dayCache[key] = Array.isArray(saved?.entries) ? saved.entries : [];
  }
  return dayCache[key];
}

export function setDay(key, entries) {
  dayCache[key] = entries;
}

export function saveDay(key) {
  return write('d' + key, { entries: getDay(key) });
}

// ---------- Zuletzt gegessen ----------

/** Alle gespeicherten Tage, der neueste zuerst, z. B. ["2026-12-29", "2026-12-28"] */
function savedDayKeys() {
  const dayPattern = new RegExp(`^${PREFIX}d(\\d{4}-\\d{2}-\\d{2})$`);
  try {
    return Object.keys(localStorage)
      .map((key) => key.match(dayPattern)?.[1])
      .filter(Boolean)
      .sort()
      .reverse();
  } catch {
    return []; // Speicher gesperrt
  }
}

/**
 * Die zuletzt eingetragenen Lebensmittel, jedes nur einmal und mit der letzten Menge.
 * Dafür braucht es keinen eigenen Speicher: Wir lesen einfach die vorhandenen Tage.
 */
export function recentEntries(limit) {
  const found = new Map();
  for (const day of savedDayKeys()) {
    // slice() kopiert die Liste, damit reverse() nicht den gespeicherten Tag umdreht
    for (const entry of getDay(day).slice().reverse()) {
      const sameFood = entry.barcode || String(entry.name).trim().toLowerCase();
      if (!found.has(sameFood)) found.set(sameFood, entry);
      if (found.size >= limit) return [...found.values()];
    }
  }
  return [...found.values()];
}

// ---------- Datensicherung ----------

const DAY_KEY = /^\d{4}-\d{2}-\d{2}$/;
const MEAL_KEYS = ['fruehstueck', 'mittag', 'abend', 'snack'];

/** Fehler, dessen Text man direkt in der App anzeigen kann. */
export class BackupError extends Error {}

/** Alle Ziele und Einträge als ein Objekt, bereit zum Speichern in einer Datei. */
export function createBackup() {
  const days = {};
  for (const key of savedDayKeys()) {
    const entries = getDay(key);
    if (entries.length) days[key] = entries;
  }
  return { app: 'teller', version: 1, erstellt: new Date().toISOString(), goals: loadGoals(), days };
}

/** Anzahl der Tage und Einträge in einer Sicherung */
export function countBackup({ days }) {
  const lists = Object.values(days);
  return { days: lists.length, entries: lists.reduce((sum, list) => sum + list.length, 0) };
}

const isObject = (x) => typeof x === 'object' && x !== null && !Array.isArray(x);

/** Ist das ein brauchbarer Eintrag? Eine Datei könnte beschädigt oder verändert sein. */
function isValidEntry(entry) {
  return isObject(entry) && typeof entry.id === 'string' && typeof entry.name === 'string' &&
    Number.isFinite(entry.g) && MEAL_KEYS.includes(entry.meal) && isObject(entry.per100) &&
    (entry.mikro === undefined || (Array.isArray(entry.mikro) && entry.mikro.every(isObject))) &&
    (entry.einheiten === undefined || (Array.isArray(entry.einheiten) &&
      entry.einheiten.every((unit) => isObject(unit) && typeof unit.n === 'string' && Number.isFinite(unit.g)))) &&
    (entry.ml === undefined || entry.ml > 0);
}

/**
 * Sicherung einspielen. Es wird nur ergänzt: Was schon da ist, bleibt unverändert.
 * Gibt { added, skipped, goalsRestored } zurück oder wirft einen BackupError.
 */
export function restoreBackup(backup) {
  if (!isObject(backup) || backup.app !== 'teller' || !isObject(backup.days)) {
    throw new BackupError('Das ist keine Sicherung von Teller.');
  }
  if (backup.version !== 1) throw new BackupError('Diese Sicherung stammt aus einer neueren Teller-Version. Lade die App neu und versuch es noch einmal.');

  let added = 0;
  let skipped = 0; // unbrauchbare Einträge
  const before = new Map(); // zum Zurücknehmen, falls der Speicher voll ist

  for (const [key, entries] of Object.entries(backup.days)) {
    if (!DAY_KEY.test(key) || !Array.isArray(entries)) {
      skipped++;
      continue;
    }
    const current = getDay(key);
    const knownIds = new Set(current.map((entry) => entry.id));
    const missing = [];
    for (const entry of entries) {
      if (!isValidEntry(entry)) {
        skipped++;
      } else if (!knownIds.has(entry.id)) {
        knownIds.add(entry.id);
        missing.push({ ...entry, mikro: entry.mikro || [] });
      }
    }
    if (!missing.length) continue;

    before.set(key, current);
    setDay(key, [...current, ...missing]);
    if (!saveDay(key)) {
      for (const [oldKey, oldEntries] of before) {
        setDay(oldKey, oldEntries);
        saveDay(oldKey);
      }
      throw new BackupError('Der Speicher reicht nicht aus. Es wurde nichts verändert.');
    }
    added += missing.length;
  }

  // Ziele nur übernehmen, wenn hier noch keine eingestellt sind.
  let goalsRestored = false;
  if (!read('settings')?.goals && isObject(backup.goals)) {
    const goals = { ...DEFAULT_GOALS };
    for (const key of Object.keys(goals)) if (backup.goals[key] > 0) goals[key] = Number(backup.goals[key]);
    goalsRestored = saveGoals(goals);
  }
  return { added, skipped, goalsRestored };
}

/** Zeitpunkt der letzten Sicherung (Date) oder null */
export function lastBackupDate() {
  const date = new Date(read('backup')?.am ?? NaN);
  return Number.isNaN(date.getTime()) ? null : date;
}

export const rememberBackup = () => write('backup', { am: new Date().toISOString() });
