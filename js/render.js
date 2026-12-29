// Zeichnet die Oberfläche: Tagesübersicht, Mahlzeiten und Vorschau-Liste.
import { $, esc, fmt } from './util.js';
import { amountText, showAmountPicker } from './units.js';
import { MEALS, MACROS, scaled, total, macroLine, missingNutrients } from './nutrition.js';

/** Hinweiszeile unter den Eintragen-Knöpfen. isError färbt sie rot. */
export function setStatus(text, isError = false) {
  const el = $('status');
  el.textContent = text || '';
  el.className = 'status' + (isError ? ' err' : '');
}

/** Zeile am Seitenende: wann zuletzt gesichert wurde (date ist null, wenn noch nie) */
export function renderBackupInfo(date) {
  $('backupInfo').textContent = 'Letzte Sicherung: ' +
    (date ? date.toLocaleDateString('de-DE', { day: 'numeric', month: 'long', year: 'numeric' }) : 'noch keine');
}

/** <option>-Liste für die Mahlzeit-Auswahl */
export const mealOptions = (selected) =>
  MEALS.map(([key, label]) => `<option value="${key}"${key === selected ? ' selected' : ''}>${label}</option>`).join('');

/** "Heute", "Gestern", "Morgen" oder z. B. "Mo., 1. Dez." */
function dayLabel(day) {
  const today = new Date();
  today.setHours(12, 0, 0, 0);
  const diff = Math.round((day - today) / 864e5); // 864e5 = Millisekunden pro Tag
  if (diff === 0) return 'Heute';
  if (diff === -1) return 'Gestern';
  if (diff === 1) return 'Morgen';
  return day.toLocaleDateString('de-DE', { weekday: 'short', day: 'numeric', month: 'short' });
}

/** Ganze Tagesansicht neu zeichnen. */
export function renderDay(day, entries, goals) {
  const sum = total(entries);
  $('dlabel').textContent = dayLabel(day);

  // Kalorien-Ring: Der Bogen ist so lang wie der Anteil am Tagesziel.
  const left = goals.kcal - sum.kcal;
  const fraction = Math.min(1, sum.kcal / (goals.kcal || 1));
  const circumference = 2 * Math.PI * 52;
  $('ringArc').setAttribute('stroke-dasharray', `${fraction * circumference} ${circumference}`);
  $('ringArc').setAttribute('stroke', left < 0 ? 'var(--warn)' : 'var(--leaf)');
  $('kLeft').textContent = fmt(Math.abs(left));
  $('kSub').textContent = (left < 0 ? 'kcal drüber' : 'kcal übrig') + ` · ${fmt(sum.kcal)} / ${fmt(goals.kcal)}`;

  // Makro-Balken
  $('bars').innerHTML = MACROS.map(([key, label, color]) => {
    const goal = goals[key] || 1;
    const percent = Math.min(100, (sum[key] / goal) * 100);
    return `<div class="bar"><div class="lab"><span><i class="dot" style="background:${color}"></i>${label}</span><span>${fmt(sum[key])} / ${fmt(goal)} g</span></div><div class="track"><i style="width:${percent}%;background:${color}"></i></div></div>`;
  }).join('');

  $('extras').innerHTML = [['zucker', 'Zucker'], ['bst', 'Ballaststoffe'], ['gfs', 'ges. Fett'], ['salz', 'Salz']]
    .map(([key, label]) => `<span>${label} <b>${fmt(sum[key], key === 'salz' ? 1 : 0)} g</b></span>`)
    .join('');

  // Mahlzeiten mit ihren Einträgen
  $('meals').innerHTML = MEALS.map(([meal, label]) => {
    const mealEntries = entries.filter((e) => e.meal === meal);
    const mealSum = total(mealEntries);
    const list = mealEntries.length
      ? `<div class="mmac">P ${fmt(mealSum.protein)} g · K ${fmt(mealSum.kh)} g · F ${fmt(mealSum.fett)} g</div>` +
        mealEntries.map((e) => entryRow(e)).join('')
      : `<p class="empty">Noch nichts eingetragen.</p>`;
    return `<section class="card meal"><div class="mhead"><h3>${label}</h3><span class="kc">${fmt(mealSum.kcal)} kcal</span><button data-addmeal="${meal}" aria-label="${label} hinzufügen">+</button></div>${list}</section>`;
  }).join('');
}

function entryRow(entry) {
  const v = scaled(entry);
  return `<button class="ent" data-ent="${esc(entry.id)}"><span>${esc(entry.name)}<small>${esc(amountText(entry))}</small></span><span class="kc">${fmt(v.kcal)} kcal</span></button>`;
}

const RECENT_SHORT = 3; // so viele stehen da, bevor man auf „Mehr anzeigen“ tippt

/** Liste „Zuletzt gegessen“. showAll zeigt alle statt nur der ersten. */
export function renderRecent(recent, showAll) {
  $('recent').hidden = !recent.length;
  const visible = showAll ? recent : recent.slice(0, RECENT_SHORT);
  $('recentList').innerHTML = visible.map((entry) => `<button class="ent" data-recent="${esc(entry.id)}" aria-label="${esc(entry.name)} eintragen">
    <span>${esc(entry.name)}<small>${esc(amountText(entry))} · ${fmt(scaled(entry).kcal)} kcal</small></span><span class="plus" aria-hidden="true">+</span></button>`).join('');
  $('recentMore').hidden = recent.length <= RECENT_SHORT;
  $('recentMore').textContent = showAll ? 'Weniger anzeigen' : 'Mehr anzeigen';
}

/** Hinweis in der Vorschau, wenn Werte fehlen (sie zählen sonst unbemerkt als 0). */
function missingHint(entry) {
  const missing = missingNutrients(entry);
  return missing.length ? `<span class="miss">Unbekannt, zählt als 0: ${esc(missing.join(', '))}</span>` : '';
}

/** Vorschau: Lebensmittel, die noch nicht eingetragen sind (Menge kann noch geändert werden). */
export function renderPreview(preview) {
  $('prev').innerHTML = preview.map((e, i) => `<div class="pitem"><span class="nm">${esc(e.name)}</span><button class="x" data-rm="${i}" aria-label="Entfernen">✕</button>
    <div class="picker" id="pa${i}"></div>
    <span class="mac" id="pm${i}"></span>${missingHint(e)}</div>`).join('');
  preview.forEach((entry, i) => {
    // Beim Ändern der Menge nur die Textzeile erneuern, sonst verliert das Eingabefeld den Cursor.
    const showLine = () => { $('pm' + i).textContent = `${amountText(entry)} · ${macroLine(scaled(entry))}`; };
    showAmountPicker($('pa' + i), entry, showLine);
    showLine();
  });
  $('prevActs').hidden = !preview.length;
}
