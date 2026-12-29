// Startpunkt der App: hält den aktuellen Zustand und verbindet Knöpfe mit Funktionen.
import { $, num, fmt, dateKey, todayNoon } from './util.js';
import { MEALS, copyEntry } from './nutrition.js';
import { loadGoals, saveGoals, getDay, setDay, saveDay, recentEntries } from './store.js';
import { renderDay, renderRecent, renderPreview, updatePreviewLine, setStatus, mealOptions } from './render.js';
import { initSheets, openDetail, openGoals, openManual, openScanner, openSearch } from './sheets.js';
import { fetchProduct } from './off.js';

// ---------- Zustand ----------
const state = {
  day: todayNoon(),   // welcher Tag gerade angezeigt wird
  goals: loadGoals(), // Tagesziele
  preview: [],        // Lebensmittel, die noch nicht eingetragen sind
  showAllRecent: false, // „Zuletzt gegessen“ aufgeklappt?
};

const RECENT_LIMIT = 30; // höchstens so viele Lebensmittel unter „Zuletzt gegessen“

const currentKey = () => dateKey(state.day);

const mealName = (meal) => MEALS.find(([key]) => key === meal)[1];

/** Tagesansicht und „Zuletzt gegessen“ neu zeichnen. */
function refresh() {
  renderDay(state.day, getDay(currentKey()), state.goals);
  renderRecent(recentEntries(RECENT_LIMIT), state.showAllRecent);
}

/** Tag speichern und bei einem Fehler Bescheid geben. */
function persistDay(key) {
  if (saveDay(key)) return true;
  setStatus('Speichern hat nicht geklappt – ist der Browser im privaten Modus?', true);
  return false;
}

/** Je nach Uhrzeit die passende Mahlzeit vorauswählen. */
function defaultMeal() {
  const now = new Date();
  const hour = now.getHours() + now.getMinutes() / 60;
  if (hour < 10.5) return 'fruehstueck';
  if (hour < 15) return 'mittag';
  if (hour < 17.5) return 'snack';
  return 'abend';
}

// ---------- Tage wechseln ----------
function changeDay(delta) {
  state.day = new Date(state.day.getTime() + delta * 864e5);
  refresh();
}
$('prevD').onclick = () => changeDay(-1);
$('nextD').onclick = () => changeDay(1);

// ---------- Ziele ----------
$('goalsBtn').onclick = $('goalsBtn2').onclick = () =>
  openGoals(state.goals, (newGoals) => {
    state.goals = newGoals;
    if (!saveGoals(newGoals)) setStatus('Ziele konnten nicht gespeichert werden.', true);
    refresh();
  });

// ---------- Eintragen über die Vorschau ----------
function addToPreview(entry) {
  state.preview.push(entry);
  renderPreview(state.preview);
  setStatus('Prüfe die Menge und füge es dann hinzu.');
  // Auf dem Handy liegt die Vorschau sonst außerhalb des sichtbaren Bereichs.
  $('prev').lastElementChild.scrollIntoView({ block: 'center' });
}

$('mealSel').innerHTML = mealOptions(defaultMeal());
const startManual = () => openManual(addToPreview);
const startScan = () => openScanner(fetchProduct, addToPreview);
const startSearch = () => openSearch({ onFound: addToPreview, onScan: startScan, onManual: startManual });
$('findBtn').onclick = startSearch;
$('scanBtn').onclick = startScan;
$('manBtn').onclick = startManual;

// ✕ in der Vorschau
$('prev').addEventListener('click', (e) => {
  const index = e.target.dataset.rm;
  if (index === undefined) return;
  state.preview.splice(Number(index), 1);
  renderPreview(state.preview);
});
// Menge in der Vorschau ändern
$('prev').addEventListener('input', (e) => {
  const index = e.target.dataset.g;
  if (index === undefined) return;
  state.preview[index].g = num(e.target.value);
  state.preview[index].menge = ''; // „1 Portion“ stimmt nach dem Ändern nicht mehr
  updatePreviewLine(index, state.preview[index]);
});

$('prevCancel').onclick = () => {
  state.preview = [];
  renderPreview(state.preview);
  setStatus('');
};

$('prevAdd').onclick = () => {
  const key = currentKey();
  const meal = $('mealSel').value;
  const entries = getDay(key);
  for (const entry of state.preview) {
    entry.meal = meal;
    entries.push(entry);
  }
  state.preview = [];
  renderPreview(state.preview);
  const saved = persistDay(key);
  refresh();
  if (saved) setStatus(`Eingetragen bei ${mealName(meal)}.`);
};

// ---------- Zuletzt gegessen ----------
$('recentList').addEventListener('click', (e) => {
  const button = e.target.closest('[data-recent]');
  const entry = button && recentEntries(RECENT_LIMIT).find((x) => x.id === button.dataset.recent);
  if (!entry) return;
  const key = currentKey();
  const meal = $('mealSel').value;
  getDay(key).push(copyEntry(entry, meal));
  const saved = persistDay(key);
  refresh();
  if (saved) setStatus(`${entry.name} (${fmt(entry.g)} g) eingetragen bei ${mealName(meal)}.`);
});

$('recentMore').onclick = () => {
  state.showAllRecent = !state.showAllRecent;
  refresh();
};

// ---------- Mahlzeiten-Liste: „+“ und Antippen eines Eintrags ----------
$('meals').addEventListener('click', (e) => {
  const addButton = e.target.closest('[data-addmeal]');
  const entryButton = e.target.closest('[data-ent]');

  if (addButton) {
    $('mealSel').value = addButton.dataset.addmeal;
    startSearch(); // von dort geht es auch zu Scanner und manueller Eingabe
  } else if (entryButton) {
    const key = currentKey();
    const entry = getDay(key).find((x) => x.id === entryButton.dataset.ent);
    if (!entry) return;
    openDetail(entry, {
      onSave({ g, meal }) {
        if (g !== entry.g) entry.menge = ''; // „1 Portion“ stimmt dann nicht mehr
        entry.g = g;
        entry.meal = meal;
        persistDay(key);
        refresh();
      },
      onDelete() {
        setDay(key, getDay(key).filter((x) => x.id !== entry.id));
        persistDay(key);
        refresh();
      },
    });
  }
});

// ---------- Zurück in die App ----------
// Auf dem iPhone bleibt die App im Hintergrund oft tagelang offen. Kommt man zurück,
// sollen „Heute“ und die vorgeschlagene Mahlzeit wieder stimmen.
const LONG_PAUSE_MS = 30 * 60 * 1000; // 30 Minuten
let today = dateKey(todayNoon());
let hiddenSince = Date.now();

document.addEventListener('visibilitychange', () => {
  if (document.hidden) {
    hiddenSince = Date.now();
    return;
  }
  const newToday = dateKey(todayNoon());
  if (newToday !== today) {
    if (currentKey() === today) state.day = todayNoon(); // wer „Heute“ ansah, sieht wieder heute
    today = newToday;
    refresh();
  }
  const wasLongAway = Date.now() - hiddenSince > LONG_PAUSE_MS;
  if (wasLongAway && !state.preview.length) $('mealSel').value = defaultMeal();
});

// ---------- Start ----------
initSheets();
refresh();

// Service Worker anmelden, damit Teller auch ohne Internet startet (siehe sw.js).
// Klappt das nicht, läuft die App trotzdem, nur eben nicht offline.
// Erst nach dem Laden der Seite, damit der Start dadurch nicht langsamer wird.
window.addEventListener('load', () => {
  navigator.serviceWorker?.register('sw.js').catch(() => {});
});
