// Startpunkt der App: hält den aktuellen Zustand und verbindet Knöpfe mit Funktionen.
import { $, num, dateKey, todayNoon } from './util.js';
import { MEALS } from './nutrition.js';
import { loadGoals, saveGoals, getDay, setDay, saveDay } from './store.js';
import { renderDay, renderPreview, updatePreviewLine, setStatus, mealOptions } from './render.js';
import { initSheets, openDetail, openGoals, openManual, openScanner } from './sheets.js';
import { fetchProduct } from './off.js';

// ---------- Zustand ----------
const state = {
  day: todayNoon(),   // welcher Tag gerade angezeigt wird
  goals: loadGoals(), // Tagesziele
  preview: [],        // Lebensmittel, die noch nicht eingetragen sind
};

const currentKey = () => dateKey(state.day);

/** Tagesansicht neu zeichnen. */
function refresh() {
  renderDay(state.day, getDay(currentKey()), state.goals);
}

/** Tag speichern und bei einem Fehler Bescheid geben. */
function persistDay(key) {
  if (!saveDay(key)) setStatus('Speichern hat nicht geklappt – ist der Browser im privaten Modus?', true);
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
$('manBtn').onclick = () => openManual(addToPreview);
$('scanBtn').onclick = () => openScanner(fetchProduct, addToPreview);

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
  persistDay(key);
  refresh();
  setStatus('Eingetragen bei ' + MEALS.find(([k]) => k === meal)[1] + '.');
};

// ---------- Mahlzeiten-Liste: „+“ und Antippen eines Eintrags ----------
$('meals').addEventListener('click', (e) => {
  const addButton = e.target.closest('[data-addmeal]');
  const entryButton = e.target.closest('[data-ent]');

  if (addButton) {
    $('mealSel').value = addButton.dataset.addmeal;
    openManual(addToPreview);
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

// ---------- Start ----------
initSheets();
refresh();
