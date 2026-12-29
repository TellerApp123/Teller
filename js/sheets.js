// Die Fenster, die von unten hochfahren („Sheets“): Detailansicht, Ziele, manuelle Eingabe.
// Sie speichern nichts selbst, sondern melden Änderungen über Callback-Funktionen an app.js.
import { $, esc, num, fmt } from './util.js';
import { DETAIL_ROWS, scaled, makeEntry } from './nutrition.js';
import { mealOptions } from './render.js';

// ---------- Grundfunktionen ----------

export function openSheet(html) {
  $('sheet').innerHTML = html;
  $('modal').hidden = false;
  $('sheet').querySelector('input,button')?.focus();
}

export function closeSheet() {
  $('modal').hidden = true;
}

/** Einmal beim Start aufrufen: Schließen per Klick daneben, „Abbrechen“ oder Escape. */
export function initSheets() {
  $('modal').addEventListener('click', (e) => {
    if (e.target.id === 'modal' || e.target.hasAttribute('data-close')) closeSheet();
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !$('modal').hidden) closeSheet();
  });
}

// ---------- Detailansicht ----------

const SOURCE_LABELS = {
  manual: 'Manuell eingetragen',
  off: 'Open Food Facts',
  label: 'Vom Etikett gelesen (Prototyp)',
  ai: 'Geschätzt von Claude (Prototyp)',
};

function nutrientRows(entry) {
  const v = scaled(entry);
  return DETAIL_ROWS.map(([key, label, unit, decimals, sub]) =>
    `<tr${sub ? ' class="sub"' : ''}><td>${label}</td><td>${fmt(v[key], decimals)} ${unit}</td></tr>`).join('');
}

function microRows(entry) {
  return entry.mikro.map((m) =>
    `<tr><td>${esc(m.n)}</td><td>${fmt((m.v * num(entry.g)) / 100, 1)} ${esc(m.u)}</td></tr>`).join('');
}

/**
 * callbacks.onSave({ g, meal }) – Menge oder Mahlzeit geändert
 * callbacks.onDelete()         – Eintrag löschen
 */
export function openDetail(entry, { onSave, onDelete }) {
  const source = [SOURCE_LABELS[entry.src] || '', entry.menge, entry.barcode ? 'EAN ' + entry.barcode : '']
    .filter(Boolean).map(esc).join(' · ');
  const hasMicros = entry.mikro?.length > 0;

  openSheet(`<h2>${esc(entry.name)}</h2><p class="src">${source}</p>
    <div class="grid2"><label>Menge (g)<input id="dG" inputmode="decimal" value="${fmt(entry.g, 1)}"></label><label>Mahlzeit<select id="dMeal">${mealOptions(entry.meal)}</select></label></div>
    <table id="dTab">${nutrientRows(entry)}</table>
    ${hasMicros ? `<h3>Mikronährstoffe</h3><table id="dMik">${microRows(entry)}</table>` : ''}
    <div class="acts"><button class="del" id="dDel">Löschen</button><button class="ghost" data-close>Abbrechen</button><button class="pri" id="dSave">Speichern</button></div>`);

  // Beim Tippen der Menge die Tabellen sofort neu berechnen (noch ohne zu speichern).
  $('dG').addEventListener('input', () => {
    const preview = { ...entry, g: num($('dG').value) };
    $('dTab').innerHTML = nutrientRows(preview);
    if (hasMicros) $('dMik').innerHTML = microRows(preview);
  });
  $('dSave').onclick = () => {
    onSave({ g: num($('dG').value) || entry.g, meal: $('dMeal').value });
    closeSheet();
  };
  $('dDel').onclick = () => {
    onDelete();
    closeSheet();
  };
}

// ---------- Tagesziele ----------

const GOAL_FIELDS = [['kcal', 'Kalorien (kcal)'], ['protein', 'Protein (g)'], ['kh', 'Kohlenhydrate (g)'], ['fett', 'Fett (g)']];

/** onSave(newGoals) wird mit den neuen Zielen aufgerufen. */
export function openGoals(goals, onSave) {
  openSheet(`<h2>Tagesziele</h2><p class="src">Deine Ziele gelten für jeden Tag.</p>
    <div class="grid2">${GOAL_FIELDS.map(([key, label]) => `<label>${label}<input id="g_${key}" inputmode="numeric" value="${goals[key]}"></label>`).join('')}</div>
    <p class="src" id="gHint" style="margin-top:12px"></p>
    <div class="controls"><button class="ghost" id="gFromMac">kcal aus Makros übernehmen</button><button class="ghost" id="gSplit">Makros aus kcal verteilen (30/45/25 %)</button></div>
    <div class="acts"><button class="ghost" data-close>Abbrechen</button><button class="pri" id="gSave">Speichern</button></div>`);

  // 1 g Protein oder Kohlenhydrate ≈ 4 kcal, 1 g Fett ≈ 9 kcal
  const kcalFromMacros = () => num($('g_protein').value) * 4 + num($('g_kh').value) * 4 + num($('g_fett').value) * 9;
  const showHint = () => {
    const fromMacros = kcalFromMacros();
    const diff = Math.round(fromMacros - num($('g_kcal').value));
    $('gHint').textContent = `Deine Makros ergeben zusammen ${fmt(fromMacros)} kcal` +
      (Math.abs(diff) > 50 ? ` – ${fmt(Math.abs(diff))} kcal ${diff > 0 ? 'mehr' : 'weniger'} als dein Kalorienziel.` : ' – passt zu deinem Kalorienziel.');
  };
  $('sheet').addEventListener('input', showHint);
  showHint();

  $('gFromMac').onclick = () => {
    $('g_kcal').value = Math.round(kcalFromMacros());
    showHint();
  };
  $('gSplit').onclick = () => {
    const kcal = num($('g_kcal').value);
    $('g_protein').value = Math.round((kcal * 0.3) / 4);
    $('g_kh').value = Math.round((kcal * 0.45) / 4);
    $('g_fett').value = Math.round((kcal * 0.25) / 9);
    showHint();
  };
  $('gSave').onclick = () => {
    const newGoals = { ...goals };
    for (const [key] of GOAL_FIELDS) newGoals[key] = num($('g_' + key).value) || goals[key];
    onSave(newGoals);
    closeSheet();
  };
}

// ---------- Manuell eintragen ----------

const MANUAL_FIELDS = [
  ['g', 'Gegessen (g)'], ['kcal', 'kcal / 100 g'],
  ['protein', 'Protein / 100 g'], ['kh', 'Kohlenhydrate / 100 g'],
  ['zucker', 'davon Zucker / 100 g'], ['fett', 'Fett / 100 g'],
  ['gfs', 'ges. Fettsäuren / 100 g'], ['bst', 'Ballaststoffe / 100 g'],
  ['salz', 'Salz / 100 g'],
];

/** onAdd(entry) bekommt den fertigen Eintrag für die Vorschau. */
export function openManual(onAdd) {
  openSheet(`<h2>Manuell eintragen</h2><p class="src">Werte pro 100 g, z. B. von der Verpackung.</p>
    <label class="fld">Name<input id="mN" placeholder="z. B. Skyr natur"></label>
    <div class="grid2" style="margin-top:10px">${MANUAL_FIELDS.map(([key, label]) => `<label>${label}<input id="m_${key}" inputmode="decimal"></label>`).join('')}</div>
    <div class="acts"><button class="ghost" data-close>Abbrechen</button><button class="pri" id="mAdd">Zur Vorschau</button></div>`);

  $('mAdd').onclick = () => {
    const per100 = {};
    for (const [key] of MANUAL_FIELDS) if (key !== 'g') per100[key] = $('m_' + key).value;
    onAdd(makeEntry({ name: $('mN').value.trim(), g: $('m_g').value, per100, src: 'manual' }));
    closeSheet();
  };
}

// ---------- Barcode eintippen ----------

/**
 * lookup(barcode) – schlägt nach und liefert einen Eintrag (oder wirft einen Fehler mit Text)
 * onFound(entry)  – bekommt den gefundenen Eintrag für die Vorschau
 */
export function openBarcode(lookup, onFound) {
  openSheet(`<h2>Barcode eintippen</h2><p class="src">Die Ziffern stehen unter den Strichen auf der Packung.</p>
    <form id="bForm">
      <label class="fld">Barcode<input id="bCode" inputmode="numeric" autocomplete="off" placeholder="z. B. 3017620422003"></label>
      <p class="status" id="bStatus" role="status"></p>
      <div class="acts"><button type="button" class="ghost" data-close>Abbrechen</button><button class="pri" id="bGo">Nachschlagen</button></div>
    </form>
    <p class="src">Daten von Open Food Facts. Es wird nur der Barcode gesendet.</p>`);

  const form = $('bForm');
  const status = $('bStatus');
  const button = $('bGo');

  form.onsubmit = async (event) => {
    event.preventDefault(); // sonst lädt der Browser die Seite neu
    button.disabled = true;
    status.className = 'status';
    status.textContent = 'Suche läuft …';

    let entry = null;
    let message = '';
    try {
      entry = await lookup($('bCode').value);
    } catch (error) {
      message = error.message;
    }

    // Wurde das Fenster inzwischen geschlossen, das Ergebnis verwerfen.
    if (!form.isConnected || $('modal').hidden) return;
    if (entry) {
      closeSheet();
      onFound(entry);
      return;
    }
    status.className = 'status err';
    status.textContent = message;
    button.disabled = false;
  };
}
