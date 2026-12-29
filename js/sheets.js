// Die Fenster, die von unten hochfahren („Sheets“): Detailansicht, Ziele, manuelle Eingabe.
// Sie speichern nichts selbst, sondern melden Änderungen über Callback-Funktionen an app.js.
import { $, esc, num, fmt } from './util.js';
import { DETAIL_ROWS, scaled, makeEntry, macroLine, missingNutrients } from './nutrition.js';
import { loadFoods, searchFoods, foodToEntry } from './foods.js';
import { mealOptions } from './render.js';
import { amountText, showAmountPicker } from './units.js';
import { createScanner } from './scanner.js';

// ---------- Grundfunktionen ----------

let runOnClose = null; // Aufräumen beim Schließen, z. B. Kamera ausschalten

function cleanUp() {
  runOnClose?.();
  runOnClose = null;
}

/** onClose (optional) läuft, sobald das Fenster geschlossen oder durch ein anderes ersetzt wird. */
export function openSheet(html, { className = '', onClose = null } = {}) {
  cleanUp();
  runOnClose = onClose;
  $('sheet').className = ('sheet ' + className).trim();
  $('sheet').innerHTML = html;
  $('modal').hidden = false;
  $('sheet').scrollTop = 0;
  // Erstes Eingabefeld auswählen. Gibt es keins, das Fenster selbst, nicht etwa den Knopf „Löschen“.
  ($('sheet').querySelector('input') || $('sheet')).focus();
}

export function closeSheet() {
  $('modal').hidden = true;
  cleanUp();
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
  bls: 'Durchschnittswerte, BLS 4.0 (Max Rubner-Institut)',
  typ: 'Typische Werte, je nach Marke anders',
  label: 'Vom Etikett gelesen (Prototyp)',
  ai: 'Geschätzt von Claude (Prototyp)',
};

function nutrientRows(entry) {
  const v = scaled(entry);
  return DETAIL_ROWS.map(([key, label, unit, decimals, sub]) => {
    const unknown = entry.per100?.[key] == null; // null heißt „unbekannt“, nicht 0
    const value = unknown ? '–' : `${fmt(v[key], decimals)} ${unit}`;
    return `<tr${sub ? ' class="sub"' : ''}><td>${label}</td><td>${value}</td></tr>`;
  }).join('');
}

function microRows(entry) {
  return entry.mikro.map((m) => {
    const amount = (m.v * num(entry.g)) / 100;
    // Kleine Mengen brauchen mehr Nachkommastellen, sonst stünde dort 0.
    return `<tr><td>${esc(m.n)}</td><td>${fmt(amount, amount < 1 ? 3 : 1)} ${esc(m.u)}</td></tr>`;
  }).join('');
}

/**
 * callbacks.onSave(entry) – bekommt eine geänderte Kopie (andere Menge oder Mahlzeit)
 * callbacks.onDelete()         – Eintrag löschen
 */
export function openDetail(entry, { onSave, onDelete }) {
  const source = [SOURCE_LABELS[entry.src] || '', entry.barcode ? 'EAN ' + entry.barcode : '']
    .filter(Boolean).map(esc).join(' · ');
  const hasMicros = entry.mikro?.length > 0;

  openSheet(`<h2>${esc(entry.name)}</h2><p class="src">${source}</p>
    <div class="picker" id="dAmount"></div><p class="src" id="dSize" style="margin:6px 0 12px"></p>
    <div class="grid2"><label>Mahlzeit<select id="dMeal">${mealOptions(entry.meal)}</select></label></div>
    <table id="dTab">${nutrientRows(entry)}</table>
    ${missingNutrients(entry).length ? '<p class="src" style="margin-top:8px">– heißt: Wert unbekannt, zählt in der Summe als 0.</p>' : ''}
    ${hasMicros ? `<h3>Mikronährstoffe</h3><table id="dMik">${microRows(entry)}</table>` : ''}
    <div class="acts"><button class="del" id="dDel">Löschen</button><button class="ghost" data-close>Abbrechen</button><button class="pri" id="dSave">Speichern</button></div>`);

  // Beim Tippen der Menge die Tabellen sofort neu berechnen (noch ohne zu speichern).
  const draft = structuredClone(entry);
  const showValues = () => {
    $('dSize').textContent = amountText(draft);
    $('dTab').innerHTML = nutrientRows(draft);
    if (hasMicros) $('dMik').innerHTML = microRows(draft);
  };
  showAmountPicker($('dAmount'), draft, showValues);
  showValues();
  $('dSave').onclick = () => {
    const changed = draft.g ? draft : structuredClone(entry); // leere Menge: alte behalten
    onSave({ ...changed, meal: $('dMeal').value });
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

// ---------- Lebensmittel suchen ----------

const SEARCH_LIMIT = 40; // mehr Treffer liest niemand durch

/**
 * onFound(entry) – bekommt das ausgewählte Lebensmittel für die Vorschau
 * onScan(), onManual() – falls man lieber scannt oder selbst eintippt
 */
export function openSearch({ onFound, onScan, onManual }) {
  openSheet(`<div class="fhead"><h2>Lebensmittel suchen</h2><button class="x" data-close aria-label="Schließen">✕</button></div>
    <input id="fText" type="search" enterkeyhint="search" autocomplete="off" autocorrect="off" aria-label="Lebensmittel" placeholder="z. B. Haferflocken">
    <p class="status" id="fStatus" role="status"></p>
    <div class="fhits" id="fHits"></div>
    <div class="acts"><button class="ghost" id="fScan">Barcode scannen</button><button class="ghost" id="fManual">Manuell</button></div>
    <p class="src">Durchschnittswerte: Max Rubner-Institut, <a href="https://blsdb.de" target="_blank" rel="noopener">Bundeslebensmittelschlüssel 4.0</a>, <a href="https://creativecommons.org/licenses/by/4.0/deed.de" target="_blank" rel="noopener">CC BY 4.0</a>, gekürzt und gerundet. Ergänzt mit Werten aus Open Food Facts.</p>`, { className: 'find' });

  const input = $('fText');
  const list = $('fHits');
  const status = $('fStatus');
  let hits = [];
  input.focus();

  async function search() {
    status.className = 'status';
    let foods;
    try {
      foods = await loadFoods();
    } catch {
      if (!input.isConnected) return;
      status.className = 'status err';
      status.textContent = 'Die Lebensmittel-Liste konnte nicht geladen werden. Prüfe dein Internet und tippe dann weiter.';
      return;
    }
    if (!input.isConnected) return; // Fenster inzwischen geschlossen

    const query = input.value.trim(); // erst jetzt lesen: beim Laden wurde evtl. weitergetippt
    hits = query.length < 2 ? [] : searchFoods(foods, query, SEARCH_LIMIT);
    list.innerHTML = hits.map((food, i) => {
      const entry = foodToEntry(food);
      return `<button class="ent" data-hit="${i}"><span>${esc(food.name)}<small>${esc(amountText(entry))} · ${macroLine(scaled(entry))}</small></span></button>`;
    }).join('');
    list.scrollTop = 0;

    if (query.length < 2) status.textContent = 'Tippe ein, was du gegessen hast.';
    else if (!hits.length) status.textContent = 'Nichts gefunden. Versuch ein allgemeineres Wort. Markenprodukte findest du über den Barcode.';
    else status.textContent = 'Übliche Mengen als Richtwert. Deine stellst du gleich ein.';
  }

  input.addEventListener('input', search);
  input.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') input.blur(); // Tastatur einklappen
  });
  // Beim Scrollen die iPhone-Tastatur einklappen, sie verdeckt sonst die untere Hälfte der Liste.
  list.addEventListener('touchmove', () => input.blur(), { passive: true });
  list.addEventListener('click', (e) => {
    const button = e.target.closest('[data-hit]');
    if (!button) return;
    closeSheet();
    onFound(foodToEntry(hits[button.dataset.hit]));
  });
  $('fScan').onclick = onScan;
  $('fManual').onclick = onManual;
  search(); // lädt die Liste schon, während man noch tippt
}

// ---------- Datensicherung ----------

/**
 * counts: { days, entries } – so viel steht in der Sicherung
 * onExport(password)       – legt die Datei an, liefert einen Text für die Anzeige
 * onImport(file, password) – spielt eine Datei ein, liefert einen Text oder wirft einen Fehler mit Text
 */
const MIN_PASSWORD = 8;

export function openBackup(counts, { onExport, onImport }) {
  openSheet(`<h2>Daten sichern</h2>
    <p class="src">Gerade gespeichert: ${fmt(counts.entries)} ${counts.entries === 1 ? 'Eintrag' : 'Einträge'} an ${fmt(counts.days)} ${counts.days === 1 ? 'Tag' : 'Tagen'} und deine Ziele.</p>
    <label class="fld">Passwort (mindestens ${MIN_PASSWORD} Zeichen)<input type="password" id="xPass" autocomplete="new-password"></label>
    <label class="fld">Passwort wiederholen<input type="password" id="xPass2" autocomplete="new-password"></label>
    <button class="pri wide" id="xExport">Sicherung erstellen</button>
    <p class="src" style="margin-top:8px">Die Datei ist verschlüsselt und lässt sich nur mit diesem Passwort öffnen. <b>Vergisst du es, ist die Sicherung verloren.</b> Merk es dir gut, am besten in deiner Passwort-App.</p>
    <p class="src" style="margin-top:8px">Auf dem iPhone wählst du danach „In Dateien sichern“. Am besten in iCloud Drive, dann ist sie auch bei einem neuen iPhone noch da.</p>
    <h2 class="next">Wiederherstellen</h2>
    <label class="fld">Passwort der Sicherung<input type="password" id="xOldPass" autocomplete="current-password"></label>
    <button class="ghost wide" id="xImport">Datei auswählen</button>
    <p class="src" style="margin-top:8px">Ergänzt nur, was fehlt. Vorhandene Einträge und Ziele bleiben, wie sie sind.</p>
    <input type="file" id="xFile" accept=".json,application/json" hidden>
    <p class="status" id="xStatus" role="status"></p>
    <div class="acts"><button class="ghost" data-close>Schließen</button></div>`);
  $('sheet').focus(); // sonst klappt auf dem iPhone sofort die Tastatur auf

  const status = $('xStatus');
  async function run(action) {
    status.className = 'status';
    status.textContent = '';
    try {
      const text = await action();
      if (status.isConnected) status.textContent = text;
    } catch (error) {
      if (!status.isConnected) return;
      status.className = 'status err';
      status.textContent = error.message;
    }
    status.scrollIntoView({ block: 'center' }); // die Meldung steht sonst unter dem Bildschirmrand
  }

  $('xExport').onclick = () => run(async () => {
    const password = $('xPass').value;
    if (password.length < MIN_PASSWORD) throw new Error(`Das Passwort braucht mindestens ${MIN_PASSWORD} Zeichen.`);
    if (password !== $('xPass2').value) throw new Error('Die beiden Passwörter sind nicht gleich.');
    return onExport(password);
  });
  $('xImport').onclick = () => $('xFile').click();
  $('xFile').onchange = () => {
    const file = $('xFile').files[0];
    $('xFile').value = ''; // damit man dieselbe Datei noch einmal wählen kann
    if (file) run(() => onImport(file, $('xOldPass').value));
  };
}

// ---------- Manuell eintragen ----------

const MANUAL_FIELDS = [
  ['g', 'Eine Portion (g oder ml)'], ['kcal', 'Kalorien (kcal)'],
  ['protein', 'Protein (g)'], ['kh', 'Kohlenhydrate (g)'],
  ['zucker', 'davon Zucker (g)'], ['fett', 'Fett (g)'],
  ['gfs', 'ges. Fettsäuren (g)'], ['bst', 'Ballaststoffe (g)'],
  ['salz', 'Salz (g)'],
];

/** onAdd(entry) bekommt den fertigen Eintrag für die Vorschau. */
export function openManual(onAdd) {
  openSheet(`<h2>Manuell eintragen</h2><p class="src">Nährwerte pro 100 g oder 100 ml, so wie auf der Verpackung.</p>
    <label class="fld">Name<input id="mN" placeholder="z. B. Skyr natur"></label>
    <label class="fld" style="margin-top:10px">Art<select id="mKind"><option value="g">Essen (Gramm)</option><option value="ml">Getränk (Milliliter)</option></select></label>
    <div class="grid2" style="margin-top:10px">${MANUAL_FIELDS.map(([key, label]) => `<label>${label}<input id="m_${key}" inputmode="decimal"></label>`).join('')}</div>
    <div class="acts"><button class="ghost" data-close>Abbrechen</button><button class="pri" id="mAdd">Zur Vorschau</button></div>`);

  $('mAdd').onclick = () => {
    const per100 = {};
    for (const [key] of MANUAL_FIELDS) if (key !== 'g') per100[key] = $('m_' + key).value;
    onAdd(makeEntry({
      name: $('mN').value.trim(),
      per100,
      einheiten: [{ n: 'Portion', g: num($('m_g').value) || 100 }],
      ml: $('mKind').value === 'ml' ? 1 : undefined, // die Werte gelten pro 100 ml
    }));
    closeSheet();
  };
}

// ---------- Barcode scannen ----------

/** lookup und onFound: siehe openBarcode */
export function openScanner(lookup, onFound) {
  let scanner = null;

  openSheet(`<h2>Barcode scannen</h2>
    <div class="cam" id="cBox"><video id="cVideo" playsinline muted></video><div class="frame"></div></div>
    <p class="status" id="cStatus" role="status"></p>
    <div class="acts"><button class="ghost" data-close>Abbrechen</button><button class="ghost" id="cType">Barcode eintippen</button><button class="pri" id="cAgain" hidden>Nochmal scannen</button></div>`, {
    className: 'scan',
    onClose() {
      scanner?.stop();
      document.removeEventListener('visibilitychange', pauseWhenHidden);
    },
  });

  const box = $('cBox');
  const status = $('cStatus');
  const showStatus = (text, isError = false) => {
    status.textContent = text;
    status.className = 'status' + (isError ? ' err' : '');
  };

  // Wechselt man die App oder sperrt das iPhone, geht die Kamera aus.
  function pauseWhenHidden() {
    const isScanning = $('cAgain').hidden && !box.classList.contains('hit');
    if (!document.hidden || !isScanning) return;
    scanner.stop();
    showStatus('Kamera pausiert.');
    $('cAgain').hidden = false;
  }
  document.addEventListener('visibilitychange', pauseWhenHidden);

  async function scan() {
    $('cAgain').hidden = true;
    box.classList.remove('hit');
    showStatus('Halte den Barcode in den Rahmen.');
    scanner = createScanner($('cVideo'), () =>
      showStatus('Noch nichts erkannt. Halte den Barcode waagerecht, bei gutem Licht und mit etwas mehr Abstand.'));
    try {
      const barcode = await scanner.start();
      if (!barcode) return; // abgebrochen

      box.classList.add('hit');
      navigator.vibrate?.(80); // das iPhone kennt vibrate nicht, daher das „?.“
      showStatus(`${barcode} erkannt. Suche läuft …`);
      const entry = await lookup(barcode);

      // Wurde das Fenster inzwischen geschlossen, das Ergebnis verwerfen.
      if (!box.isConnected || $('modal').hidden) return;
      closeSheet();
      onFound(entry);
    } catch (error) {
      if (!box.isConnected) return;
      showStatus(error.message, true);
      $('cAgain').hidden = false;
    }
  }

  $('cAgain').onclick = scan;
  $('cType').onclick = () => openBarcode(lookup, onFound);
  scan();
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
