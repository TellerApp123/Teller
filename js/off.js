// Fragt Produkte bei Open Food Facts ab und rechnet sie in unser Eintragsformat um.
// Gesendet wird nur der Barcode, sonst nichts.
import { makeEntry } from './nutrition.js';

const API_URL = 'https://world.openfoodfacts.org/api/v2/product/';
const FIELDS = 'product_name_de,product_name,generic_name,nutriments,serving_quantity,serving_quantity_unit,product_quantity,product_quantity_unit';
const SMALL_PACK = 250; // bis zu dieser Größe isst man eine Packung meist ganz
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

/** Mikronährstoffe: [Feldname ohne "_100g", Anzeigename, Einheit für die Anzeige] */
const MICRO_FIELDS = [
  ['vitamin-a', 'Vitamin A', 'µg'],
  ['vitamin-b1', 'Vitamin B1', 'mg'],
  ['vitamin-b2', 'Vitamin B2', 'mg'],
  ['vitamin-pp', 'Niacin (B3)', 'mg'],
  ['pantothenic-acid', 'Pantothensäure (B5)', 'mg'],
  ['vitamin-b6', 'Vitamin B6', 'mg'],
  ['biotin', 'Biotin (B7)', 'µg'],
  ['vitamin-b9', 'Folsäure (B9)', 'µg'],
  ['vitamin-b12', 'Vitamin B12', 'µg'],
  ['vitamin-c', 'Vitamin C', 'mg'],
  ['vitamin-d', 'Vitamin D', 'µg'],
  ['vitamin-e', 'Vitamin E', 'mg'],
  ['vitamin-k', 'Vitamin K', 'µg'],
  ['calcium', 'Calcium', 'mg'],
  ['iron', 'Eisen', 'mg'],
  ['iodine', 'Jod', 'µg'],
  ['potassium', 'Kalium', 'mg'],
  ['copper', 'Kupfer', 'mg'],
  ['magnesium', 'Magnesium', 'mg'],
  ['manganese', 'Mangan', 'mg'],
  ['phosphorus', 'Phosphor', 'mg'],
  ['selenium', 'Selen', 'µg'],
  ['zinc', 'Zink', 'mg'],
];

/** Open Food Facts liefert Mikronährstoffe in Gramm. Damit wird umgerechnet. */
const UNITS_PER_GRAM = { mg: 1000, 'µg': 1000000 };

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

/** Vitamine und Mineralstoffe pro 100 g. Nicht angegebene werden weggelassen. */
function readMicros(nutriments) {
  const micros = [];
  for (const [field, name, unit] of MICRO_FIELDS) {
    const grams = numberOrNull(nutriments[field + '_100g']);
    if (grams === null) continue;
    // toPrecision entfernt Rechenreste wie 0,30000000000000004
    micros.push({ n: name, v: Number((grams * UNITS_PER_GRAM[unit]).toPrecision(6)), u: unit });
  }
  return micros;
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
  // Portion und Packung in g oder ml. Bei Getränken gelten die Nährwerte pro 100 ml, also zählt 1 ml wie 1 g.
  const serving = numberOrNull(product.serving_quantity);
  const pack = numberOrNull(product.product_quantity);
  const isDrink = [product.serving_quantity_unit, product.product_quantity_unit].includes('ml');
  const einheiten = [];
  if (serving) einheiten.push({ n: 'Portion', g: serving });
  if (pack && pack !== serving) einheiten.push({ n: 'Packung', g: pack });
  const startsWithUnit = serving || (pack && pack <= SMALL_PACK);
  return makeEntry({
    name,
    per100,
    g: startsWithUnit ? undefined : 100,
    einheiten,
    ml: isDrink ? 1 : undefined,
    mikro: readMicros(nutriments),
    src: 'off',
    barcode,
  });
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
