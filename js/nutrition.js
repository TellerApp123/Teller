// Alles rund um Nährwerte: welche es gibt und wie man rechnet.
import { num, fmt, makeId } from './util.js';
import { setAmount } from './units.js';

/** Die vier Mahlzeiten: [Schlüssel, Anzeigename] */
export const MEALS = [
  ['fruehstueck', 'Frühstück'],
  ['mittag', 'Mittagessen'],
  ['abend', 'Abendessen'],
  ['snack', 'Snacks'],
];

/** Makros mit Farbe für die Balken: [Schlüssel, Anzeigename, Farbe] */
export const MACROS = [
  ['protein', 'Protein', 'var(--p)'],
  ['kh', 'Kohlenhydrate', 'var(--k)'],
  ['fett', 'Fett', 'var(--f)'],
];

/** Alle Nährwerte, die pro Eintrag gespeichert werden (Kurznamen nicht ändern, siehe CLAUDE.md) */
export const NUTRIENT_KEYS = ['kcal', 'protein', 'kh', 'zucker', 'fett', 'gfs', 'bst', 'salz'];

/** Zeilen der Nährwerttabelle in der Detailansicht: [Schlüssel, Name, Einheit, Nachkommastellen, eingerückt?] */
export const DETAIL_ROWS = [
  ['kcal', 'Energie', 'kcal', 0],
  ['fett', 'Fett', 'g', 1],
  ['gfs', 'davon ges. Fettsäuren', 'g', 1, true],
  ['kh', 'Kohlenhydrate', 'g', 1],
  ['zucker', 'davon Zucker', 'g', 1, true],
  ['bst', 'Ballaststoffe', 'g', 1],
  ['protein', 'Eiweiß', 'g', 1],
  ['salz', 'Salz', 'g', 2],
];

/** Nährwerte eines Eintrags für die gegessene Menge (gespeichert sind sie pro 100 g). */
export function scaled(entry) {
  const factor = num(entry.g) / 100;
  const result = {};
  for (const key of NUTRIENT_KEYS) result[key] = num(entry.per100?.[key]) * factor;
  return result;
}

/** Summe über mehrere Einträge, z. B. eine Mahlzeit oder den ganzen Tag. */
export function total(entries) {
  const sum = {};
  for (const key of NUTRIENT_KEYS) sum[key] = 0;
  for (const entry of entries) {
    const v = scaled(entry);
    for (const key of NUTRIENT_KEYS) sum[key] += v[key];
  }
  return sum;
}

/** Namen der Nährwerte, die bei einem Eintrag unbekannt sind, z. B. ["Ballaststoffe", "Salz"] */
export const missingNutrients = (entry) =>
  DETAIL_ROWS.filter(([key]) => entry.per100?.[key] === null).map(([, label]) => label.replace('davon ', ''));

/** Kurze Zeile wie "250 kcal · P 12 g · K 30 g · F 8 g" */
export const macroLine = (v) =>
  `${fmt(v.kcal)} kcal · P ${fmt(v.protein)} g · K ${fmt(v.kh)} g · F ${fmt(v.fett)} g`;

/** Kopie eines Eintrags für eine neue Mahlzeit. Das Original bleibt unabhängig davon. */
export const copyEntry = (entry, meal) => ({ ...structuredClone(entry), id: makeId(), meal });

/**
 * Neuen Eintrag im gespeicherten Format bauen.
 * per100: Nährwerte pro 100 g, mikro: [{ n: Name, v: Wert pro 100 g, u: Einheit }]
 * einheiten, ml: siehe js/units.js. Ohne Menge g gilt: 1 × die erste Einheit.
 */
export function makeEntry({ name, g, per100 = {}, mikro = [], src = 'manual', barcode, einheiten = [], ml }) {
  const clean = {};
  // null = unbekannt. Beim Rechnen zählt es als 0, bleibt aber von einer echten 0 unterscheidbar.
  for (const key of NUTRIENT_KEYS) clean[key] = per100[key] == null ? null : num(per100[key]);
  const entry = {
    id: makeId(),
    name: String(name || 'Lebensmittel').slice(0, 80),
    menge: '',
    g: num(g) || 100,
    per100: clean,
    mikro,
    src,
  };
  if (barcode) entry.barcode = String(barcode);
  if (ml) entry.ml = ml;
  if (einheiten.length) {
    entry.einheiten = einheiten;
    if (!g) setAmount(entry, 1, einheiten[0].n);
  }
  return entry;
}
