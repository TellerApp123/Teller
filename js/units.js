// Mengen und Einheiten: „½ Stück“, „1 Glas“, „250 ml“ …
//
// Gerechnet wird in der ganzen App nur mit entry.g (Gramm). Die Einheit ist die freundliche
// Anzeige dazu. Ein Eintrag kann dafür diese Felder haben (bei alten Einträgen fehlen sie):
//   einheiten: [{ n: 'Stück', g: 120 }]  zur Auswahl, mit Gewicht in Gramm
//   einheit:   'Stück'                   gewählte Einheit, fehlt bei Gramm oder ml
//   anzahl:    0.5                       wie viele davon
//   ml:        1.03                      nur bei Getränken: so viel Gramm wiegt 1 ml
import { num, fmt, fmtInput, esc } from './util.js';

/** Schnellwahl-Knöpfe: [Anzahl, Aufschrift] */
const QUICK_AMOUNTS = [[0.25, '¼'], [1 / 3, '⅓'], [0.5, '½'], [0.75, '¾'], [1, '1'], [2, '2']];
const FRACTIONS = [[0.25, '¼'], [1 / 3, '⅓'], [0.5, '½'], [2 / 3, '⅔'], [0.75, '¾']];

const PLURALS = {
  Scheibe: 'Scheiben', Glas: 'Gläser', Portion: 'Portionen', Packung: 'Packungen', Tasse: 'Tassen',
  Flasche: 'Flaschen', Dose: 'Dosen', 'Große Dose': 'Große Dosen', Kugel: 'Kugeln', Zehe: 'Zehen', Stange: 'Stangen', Rippe: 'Rippen', Tafel: 'Tafeln',
};

const isClose = (a, b) => Math.abs(a - b) < 0.005;

/** Grundeinheit: Gramm, bei Getränken Milliliter */
const baseUnit = (entry) => (entry.ml ? { n: 'ml', g: entry.ml } : { n: 'g', g: 1 });

/** Alle wählbaren Einheiten. Kennt ein Eintrag keine, gilt seine jetzige Menge als eine Portion. */
function unitsOf(entry) {
  const own = entry.einheiten?.length ? entry.einheiten : [{ n: 'Portion', g: num(entry.g) || 100 }];
  return [...own, baseUnit(entry)];
}

const currentUnit = (entry) => unitsOf(entry).find((unit) => unit.n === entry.einheit) || baseUnit(entry);

const currentCount = (entry) => (entry.einheit ? num(entry.anzahl) : num(entry.g) / baseUnit(entry).g);

/** 0.5 → "½", 1.5 → "1½", 2.2 → "2,2" */
function countText(count) {
  const whole = Math.floor(count);
  const fraction = FRACTIONS.find(([value]) => isClose(count - whole, value));
  return fraction ? (whole || '') + fraction[1] : fmt(count, 2);
}

/** Gewicht oder Volumen als Text: "120 g" oder "200 ml" */
const sizeText = (entry, grams) => {
  const base = baseUnit(entry);
  return `${fmt(grams / base.g, grams < 10 ? 1 : 0)} ${base.n}`;
};

/** Menge eines Eintrags, z. B. "½ Stück · 60 g" oder "250 ml" */
export function amountText(entry) {
  return [entry.menge, sizeText(entry, num(entry.g))].filter(Boolean).join(' · ');
}

/** Menge setzen. Rechnet das Gewicht aus und merkt sich die Einheit. */
export function setAmount(entry, count, unitName) {
  const units = unitsOf(entry);
  const unit = units.find((u) => u.n === unitName) || baseUnit(entry);
  entry.einheiten = units.slice(0, -1); // Portion alter Einträge festhalten, bevor sich das Gewicht ändert
  entry.g = Math.round(count * unit.g * 100) / 100;
  if (unit.n === baseUnit(entry).n) {
    delete entry.einheit;
    delete entry.anzahl;
    entry.menge = '';
  } else {
    entry.einheit = unit.n;
    entry.anzahl = count;
    entry.menge = `${countText(count)} ${count > 1 && !isClose(count, 1) ? PLURALS[unit.n] || unit.n : unit.n}`;
  }
}

/** Eingabe lesen. Versteht auch Brüche: "1/2" oder "1 1/2" */
function parseCount(text) {
  const match = String(text).trim().match(/^(?:(\d+)\s+)?(\d+)\s*\/\s*(\d+)$/);
  if (match && Number(match[3])) return Number(match[1] || 0) + match[2] / match[3];
  return num(text);
}

// ---------- Mengen-Auswahl (Vorschau und Detailansicht) ----------

/**
 * Zeichnet Zahl, Einheit und Schnellwahl in das Element box.
 * Ändert entry direkt und ruft danach onChange() auf.
 */
export function showAmountPicker(box, entry, onChange) {
  const options = unitsOf(entry).map((unit) => {
    const isBase = unit.n === baseUnit(entry).n;
    const label = isBase ? (unit.n === 'g' ? 'Gramm' : 'ml') : `${unit.n} (${sizeText(entry, unit.g)})`;
    return `<option value="${esc(unit.n)}"${unit.n === currentUnit(entry).n ? ' selected' : ''}>${esc(label)}</option>`;
  }).join('');
  box.innerHTML = `<div class="amount">
      <input inputmode="decimal" aria-label="Menge" value="${fmtInput(currentCount(entry))}">
      <select aria-label="Einheit">${options}</select></div>
    <div class="quick">${QUICK_AMOUNTS.map(([count, label]) => `<button type="button" data-count="${count}">${label}</button>`).join('')}</div>`;

  const input = box.querySelector('input');
  const select = box.querySelector('select');
  const quick = box.querySelector('.quick');

  const showQuick = () => {
    quick.hidden = !entry.einheit; // „½ Gramm“ braucht niemand
    for (const button of quick.children) {
      button.setAttribute('aria-pressed', isClose(Number(button.dataset.count), currentCount(entry)));
    }
  };
  const change = (count) => {
    setAmount(entry, count, select.value);
    showQuick();
    onChange();
  };

  input.addEventListener('input', () => change(parseCount(input.value)));
  select.addEventListener('change', () => {
    // Zu Gramm/ml: dieselbe Menge umrechnen. Zu Stück, Glas …: mit 1 anfangen.
    const base = baseUnit(entry);
    const count = select.value === base.n ? Math.round(num(entry.g) / base.g) : 1;
    input.value = fmtInput(count);
    change(count);
  });
  quick.addEventListener('click', (e) => {
    const count = Number(e.target.dataset.count);
    if (!count) return;
    input.value = fmtInput(count);
    change(count);
  });
  showQuick();
}
