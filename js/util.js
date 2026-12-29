// Kleine Helfer, die überall gebraucht werden.

/** Element über seine id holen: $('status') statt document.getElementById('status') */
export const $ = (id) => document.getElementById(id);

/** Text sicher machen, bevor er ins HTML kommt (verhindert, dass z. B. "<b>" als HTML wirkt). */
export const esc = (s) =>
  String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

/** Eingabe in eine Zahl ≥ 0 umwandeln. Akzeptiert deutsches Komma: "12,5" → 12.5 */
export const num = (x) => Math.max(0, Number(String(x ?? '').replace(',', '.')) || 0);

/** Zahl deutsch formatieren: fmt(1234.5, 1) → "1.234,5" */
export const fmt = (v, decimals = 0) =>
  Number(v || 0).toLocaleString('de-DE', { maximumFractionDigits: decimals });

/**
 * Zahl für ein Eingabefeld: "1500,5" ohne Tausenderpunkt.
 * Mit Punkt würde num() aus "1.500" beim Einlesen 1,5 machen.
 */
export const fmtInput = (v) =>
  Number(v || 0).toLocaleString('de-DE', { maximumFractionDigits: 3, useGrouping: false });

/** Datum → Schlüssel "2026-11-30" (so heißen die gespeicherten Tage) */
export const dateKey = (d) =>
  d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');

/** Heute 12:00 Uhr. Mittags rechnen vermeidet Fehler bei der Zeitumstellung. */
export function todayNoon() {
  const d = new Date();
  d.setHours(12, 0, 0, 0);
  return d;
}

/** Zufällige, eindeutige id für einen Eintrag */
export const makeId = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36);
