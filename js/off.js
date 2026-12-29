// Fragt Produkte bei Open Food Facts ab und rechnet sie in unser Eintragsformat um.
// Gesendet wird nur der Barcode, sonst nichts.
import { makeEntry } from './nutrition.js';

const API_URL = 'https://world.openfoodfacts.org/api/v2/product/';
const FIELDS = 'product_name_de,product_name,generic_name,nutriments';
const TIMEOUT_MS = 10000;
const KJ_PER_KCAL = 4.184;

/** Unser Schlüssel → Feldname bei Open Food Facts (kcal wird extra behandelt) */
const NUTRIMENT_FIELDS = {
  protein: 'proteins_100g',
  kh: 'carbohydrates_100g',
  zucker: 'sugars_100g',
  fett: 'fat_100g',
  gfs: 'saturated-fat_100g',
  bst: 'fiber_100g',
  salz: 'salt_100g',
};

/** Fehler, dessen Text man direkt in der App anzeigen kann. */
export class LookupError extends Error {}

/** Leerzeichen und Bindestriche entfernen. Gibt null zurück, wenn es kein Barcode sein kann. */
export function cleanBarcode(text) {
  const digits = String(text ?? '').replace(/[\s-]/g, '');
  return /^\d{8,14}$/.test(digits) ? digits : null;
}

/** Zahl oder null. null heißt „unbekannt“ und ist etwas anderes als 0. */
function numberOrNull(value) {
  if (value === undefined || value === null || value === '') return null;
  const number = Number(value);
  return Number.isFinite(number) && number >= 0 ? number : null;
}

/** Kalorien pro 100 g; fehlen sie, aus Kilojoule umrechnen. */
function readKcal(nutriments) {
  const kcal = numberOrNull(nutriments['energy-kcal_100g']);
  if (kcal !== null) return kcal;
  const kj = numberOrNull(nutriments['energy-kj_100g']);
  return kj === null ? null : kj / KJ_PER_KCAL;
}

/** Antwort von Open Food Facts → Eintrag im Teller-Format */
export function productToEntry(barcode, product) {
  const nutriments = product.nutriments || {};
  const per100 = { kcal: readKcal(nutriments) };
  for (const [key, field] of Object.entries(NUTRIMENT_FIELDS)) per100[key] = numberOrNull(nutriments[field]);

  if (Object.values(per100).every((value) => value === null)) {
    throw new LookupError('Das Produkt ist bekannt, aber ohne Nährwerte. Trag es bitte über „Manuell“ ein.');
  }
  const name = product.product_name_de || product.product_name || product.generic_name || 'Produkt ohne Namen';
  return makeEntry({ name, per100, src: 'off', barcode });
}

/** Produkt nachschlagen. Gibt einen Eintrag zurück oder wirft einen LookupError. */
export async function fetchProduct(input) {
  const barcode = cleanBarcode(input);
  if (!barcode) throw new LookupError('Ein Barcode hat 8 bis 14 Ziffern. Schau bitte noch einmal nach.');

  let response, data;
  try {
    // AbortSignal.timeout bricht ab, wenn der Server zu lange nicht antwortet.
    response = await fetch(`${API_URL}${barcode}.json?fields=${FIELDS}`, { signal: AbortSignal.timeout(TIMEOUT_MS) });
    // 404 bedeutet „nicht gefunden“; andere Fehlercodes sind Probleme beim Server.
    if (response.ok) data = await response.json();
  } catch {
    throw new LookupError(navigator.onLine
      ? 'Open Food Facts antwortet gerade nicht. Versuch es gleich noch einmal.'
      : 'Du bist offline. Zum Nachschlagen brauchst du Internet.');
  }

  if (response.status === 429) throw new LookupError('Zu viele Anfragen. Warte bitte eine Minute.');
  if (!response.ok && response.status !== 404) {
    throw new LookupError('Open Food Facts hat gerade ein Problem. Versuch es später noch einmal.');
  }
  if (!data?.product) {
    throw new LookupError('Dieses Produkt wurde nicht gefunden. Prüfe die Ziffern oder trag es über „Manuell“ ein.');
  }
  return productToEntry(barcode, data.product);
}
