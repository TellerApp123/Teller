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
