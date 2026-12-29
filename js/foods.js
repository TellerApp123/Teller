// Textsuche nach Lebensmitteln mit Durchschnittswerten, z. B. „Haferflocken“.
// Die Daten (daten/bls-4.0.json) sind ein Auszug aus dem Bundeslebensmittelschlüssel des
// Max Rubner-Instituts. Gesucht wird nur auf dem Gerät, der Suchbegriff wird nirgendwohin gesendet.
import { NUTRIENT_KEYS, makeEntry } from './nutrition.js';
import { portionsFor } from './portions.js';
import { EXTRA_FOODS } from './extra-foods.js';

const DATA_URL = 'daten/bls-4.0.json';

/**
 * Reihenfolge der Mikronährstoffe in der Datei: [Anzeigename, Einheit].
 * Muss zu MICROS in werkzeuge/bls_umwandeln.py passen! (Die Makros stehen dort wie in NUTRIENT_KEYS.)
 */
const MICROS = [
  ['Vitamin A', 'µg'], ['Vitamin B1', 'mg'], ['Vitamin B2', 'mg'], ['Niacin (B3)', 'mg'],
  ['Pantothensäure (B5)', 'mg'], ['Vitamin B6', 'mg'], ['Biotin (B7)', 'µg'], ['Folsäure (B9)', 'µg'],
  ['Vitamin B12', 'µg'], ['Vitamin C', 'mg'], ['Vitamin D', 'µg'], ['Vitamin E', 'mg'], ['Vitamin K', 'µg'],
  ['Calcium', 'mg'], ['Eisen', 'mg'], ['Jod', 'µg'], ['Kalium', 'mg'], ['Kupfer', 'mg'],
  ['Magnesium', 'mg'], ['Mangan', 'mg'], ['Phosphor', 'mg'], ['Zink', 'mg'],
];

/** Alltagswörter, die in der Datenbank anders heißen (kleingeschrieben, ä→a, ö→o, ü→u, ß→ss). */
const SYNONYMS = {
  nudel: 'teigwaren', nudeln: 'teigwaren', pasta: 'teigwaren', spaghetti: 'teigwaren', penne: 'teigwaren',
  ei: 'huhnerei', eier: 'huhnerei', eiweiss: 'eiklar',
  huhn: 'hahnchen', huhnchen: 'hahnchen', huhnerbrust: 'hahnchenbrust', putenbrust: 'putebrust',
  hack: 'hackfleisch', faschiertes: 'hackfleisch', rinderhack: 'rindhackfleisch',
  rinderhackfleisch: 'rindhackfleisch', schweinehack: 'schweinhackfleisch',
  shrimps: 'garnele', bulette: 'frikadelle', buletten: 'frikadelle',
  brokkoli: 'broccoli', apfelsine: 'orange', blaubeere: 'heidelbeere', blaubeeren: 'heidelbeere',
  huttenkase: 'kornigerfrischkase', naturjoghurt: 'joghurt', sprudel: 'mineralwasser',
  hafermilch: 'haferdrink', sojamilch: 'sojadrink', mandelmilch: 'mandeldrink', haferbrei: 'porridge',
  semmel: 'brotchen', semmeln: 'brotchen', graubrot: 'mischbrot', cola: 'colagetrank',
  gummibarchen: 'fruchtgummi', eiweisspulver: 'proteinpulver', eiweissriegel: 'proteinriegel',
  eiweissshake: 'proteinpulver', proteinshake: 'proteinpulver', molkenprotein: 'whey',
  zwiebel: 'speisezwiebel', zwiebeln: 'speisezwiebel', mandel: 'mandelsuss', mandeln: 'mandelsuss', bier: 'pilsnerbier',
  quark: 'speisequark', paprika: 'gemusepaprika', eis: 'speiseeis', wasser: 'trinkwasser',
};

/** Zutaten zum Backen und Kochen. Wer „Reis“ sucht, meint selten Reismehl. */
const POWDERS = ['mehl', 'griess', 'kleie', 'starke', 'pulver'];

/** Vereinheitlichen, damit „Äpfel“ auch „Apfel“ findet. */
const simplify = (text) =>
  text.toLowerCase().replaceAll('ß', 'ss').normalize('NFD').replace(/[\u0300-\u036f]/g, '');

const splitWords = (text) => simplify(text).split(/[^a-z0-9]+/).filter(Boolean);

// ---------- Laden ----------

let loading = null; // merkt sich die Liste, damit sie nur einmal geladen wird

/** Lebensmittel-Liste laden (erst beim ersten Öffnen der Suche). */
export function loadFoods() {
  loading ??= fetch(DATA_URL)
    .then((response) => {
      if (!response.ok) throw new Error('HTTP ' + response.status);
      return response.json();
    })
    .then((data) => [...data.lebensmittel.map(prepareFood), ...EXTRA_FOODS.map(prepareExtra)])
    .catch((error) => {
      loading = null; // beim nächsten Öffnen noch einmal versuchen
      throw error;
    });
  return loading;
}

/** Einen Datensatz für die Suche vorbereiten. */
function prepareFood([code, name, macros, micros]) {
  // Alle Wörter aneinandergehängt: So findet „haferflocken“ auch „Hafer Flocken“.
  let joined = '';
  const starts = new Set(); // Stellen, an denen ein Wort beginnt …
  const ends = new Set(); // … und an denen es endet
  const words = splitWords(name);
  // Ein Wort vor einem Bindestrich ist noch nicht zu Ende: „Quark-Plunder“ ist kein Quark.
  const beforeHyphen = new Set([...simplify(name).matchAll(/([a-z0-9]+)-(?=[a-z])/g)].map((match) => match[1]));
  for (const word of words) {
    starts.add(joined.length);
    joined += word;
    if (!beforeHyphen.has(word)) ends.add(joined.length);
  }
  const simpleName = simplify(name);
  const isDish = code[0] === 'X' || code[0] === 'Y'; // fertige Gerichte
  const isPowder = words.some((word) => POWDERS.includes(word));
  return { name, macros, micros, joined, starts, ends, isDish, isPowder, src: 'bls', simpleName, group: code[0] };
}

/** Von Hand ergänztes Lebensmittel (js/extra-foods.js) für die Suche vorbereiten. */
function prepareExtra({ name, macros, einheiten, ml }) {
  return { ...prepareFood(['-', name, macros, []]), isPowder: false, src: 'typ', portions: { einheiten, ml } };
}

// ---------- Suchen ----------

/** Wie gut passt ein Suchwort? 0 = perfekt, größer = schlechter, Infinity = gar nicht. */
function matchWord(food, word) {
  let best = Infinity;
  for (let at = food.joined.indexOf(word); at >= 0; at = food.joined.indexOf(word, at + 1)) {
    const end = at + word.length;
    const startsWord = food.starts.has(at);
    const endsWord = food.ends.has(end);
    let points;
    if (startsWord) {
      points = (at === 0 ? 0 : 3) + (endsWord ? 0 : 4);
    } else {
      // Mitten im Wort zählt nur, wenn der Treffer nicht über eine Wortgrenze reicht.
      // Sonst fände „tee“ zum Beispiel „Tomate Eintopf“.
      let crosses = false;
      for (let i = at + 1; i < end; i++) if (food.starts.has(i)) crosses = true;
      if (crosses || word.length < 3) continue;
      // Hinten steht, was es ist: Vollkornbrot ist ein Brot, Brotaufstrich nicht.
      points = endsWord ? 2 : 9;
    }
    best = Math.min(best, points);
  }
  return best;
}

/** Suchwort plus Varianten: anderer Name und Einzahl („bananen“ → „banane“). */
function wordVariants(word) {
  const variants = [[word, 0]];
  if (Object.hasOwn(SYNONYMS, word)) variants.push([SYNONYMS[word], 0]);
  for (const ending of ['n', 'en', 'e', 's']) {
    if (word.endsWith(ending) && word.length - ending.length >= 4) variants.push([word.slice(0, -ending.length), 1]);
  }
  return variants;
}

/** Passende Lebensmittel, die besten zuerst. Jedes eingegebene Wort muss vorkommen. */
export function searchFoods(foods, query, limit) {
  const typed = splitWords(query);
  const words = typed.map(wordVariants);
  const wantsPowder = typed.some((word) => POWDERS.some((powder) => word.endsWith(powder)));
  if (!words.length) return [];
  const hits = [];
  for (const food of foods) {
    let points = food.isDish ? 4 : 0; // Grundzutaten vor fertigen Gerichten
    if (food.isPowder && !wantsPowder) points += 4;
    for (const variants of words) {
      points += Math.min(...variants.map(([word, extra]) => matchWord(food, word) + extra));
    }
    if (points === Infinity) continue;
    if (food.joined === typed.join('')) points -= 6; // heißt genau so, z. B. „Hamburger“
    hits.push({ food, points: points + food.name.length / 20 }); // kurze Namen sind meist das Grundprodukt
  }
  return hits.sort((a, b) => a.points - b.points).slice(0, limit).map((hit) => hit.food);
}

// ---------- Umwandeln ----------

/** Lebensmittel → Eintrag im Teller-Format */
export function foodToEntry(food) {
  return makeEntry({
    name: food.name,
    per100: Object.fromEntries(NUTRIENT_KEYS.map((key, i) => [key, food.macros[i]])),
    mikro: MICROS.map(([n, u], i) => ({ n, v: food.micros[i], u })).filter((micro) => micro.v != null),
    src: food.src,
    ...(food.portions || portionsFor(food.simpleName, food.group)),
  });
}
