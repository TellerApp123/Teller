// Übliche Stückgewichte und Portionen für die Lebensmittel aus der Textsuche.
// Die Datenbank kennt nur Werte pro 100 g. Die Gewichte hier sind gerundete Richtwerte
// für den essbaren Teil (Banane ohne Schale) und dürfen gern angepasst werden.
//
// Aufbau einer Regel: [Muster, [[Einheit, Gramm], ...], Gramm pro ml (nur bei Getränken)]
// Die erste passende Regel gilt, und ihre erste Einheit wird vorgeschlagen.
// Bei Getränken steht die Größe in ml statt in Gramm.
// Muster vergleichen mit dem vereinfachten Namen: klein, ä→a, ö→o, ü→u, ß→ss.

const SPOON = [['Esslöffel', 15], ['Teelöffel', 5]];
const SPREAD = [['Esslöffel', 20], ['Teelöffel', 10]];
const COFFEE = [['Tasse', 150], ['Becher', 300]];
const DRINK = [['Glas', 200], ['Flasche', 500]];

/** Getränke und andere Flüssigkeiten: Größen in ml */
const LIQUID_RULES = [
  [/pulver|konzentrat|eis$|sirup$|im eigenen saft/, null], // sind selbst keine Getränke
  [/^(natives )?\S*ol(\/\S*)?( |$)(?!.*(margarine|fett))/, [['Esslöffel', 10], ['Teelöffel', 4]], 0.92, 'Q'],
  [/^espresso/, [['Tasse', 40]], 1, 'N'],
  [/^sekt/, [['Glas', 100]], 1, 'N'],
  [/kaffee|tee \(|tee-|cappuccino|latte|\(getrank\)/, COFFEE, 1, 'N'],
  [/cola|limonade|ginger|energy/, [['Glas', 200], ['Dose', 330], ['Flasche', 500]], 1.04, 'N'],
  [/./, DRINK, 1, 'N'],
  [/bier|weizen|pils|radler|kolsch|lager|export|bock|weisse|\bmalz/, [['Flasche', 500], ['Glas', 300], ['Dose', 330]], 1, 'P'],
  [/cocktail|bowle|punsch|gluhwein|schorle/, [['Glas', 200]], 1, 'P'],
  [/sekt|schaumwein|perlwein|champagner/, [['Glas', 100]], 1, 'P'],
  [/portwein|sherry|madeira|wermut|likor/, [['Glas', 50]], 1, 'P'],
  [/wein|rotling|federweiss|most/, [['Glas', 200], ['Flasche', 750]], 1, 'P'],
  [/./, [['Schnapsglas', 20]], 0.95, 'P'],
  [/^(h-)?(voll|roh|ziegen|schaf|stuten|butter)?milch( |$|\/)|kefir|trinkjoghurt|molke$|milchmischgetrank/, [['Glas', 200], ['Tasse', 150], ['Schuss', 30]], 1.03, 'M'],
  [/^kondens|kaffeesahne/, SPOON, 1.05, 'M'],
  [/^(schlag)?sahne |^kaffeesahne/, [['Esslöffel', 15], ['Becher', 200]], 1, 'M'],
  [/saft\b|saft\/|nektar(?!ine)/, DRINK, 1.04, 'FG'],
  [/^\S*drink/, [['Glas', 200], ['Schuss', 30]], 1.03, 'CH'],
  [/^kokosmilch/, [['Dose', 400], ['Esslöffel', 15]], 1, 'H'],
  [/essig|sojasauce/, SPOON, 1.02, 'R'],
];

/** Verarbeitet heißt: Das Stückgewicht der frischen Frucht passt nicht mehr. */
const PROCESSED = /getrocknet|pulver|konserve|abgetropft|kompott|mus\b|mark\b|chips|creme|gerieben/;

/** Frisches Obst und Gemüse nach Stück (Name beginnt mit …) */
const PIECES = [
  [/^banane/, [['Stück', 120]]],
  [/^(apfel|birne) /, [['Stück', 150]]],
  [/^(orange|blutorange) /, [['Stück', 150]]],
  [/^(mandarine|clementine|tangerine)/, [['Stück', 50]]],
  [/^(pfirsich|nektarine)/, [['Stück', 115]]],
  [/^aprikose/, [['Stück', 40]]],
  [/^(pflaume|zwetschge)/, [['Stück', 30]]],
  [/^kiwi/, [['Stück', 70]]],
  [/^avocado/, [['Stück', 150]]],
  [/^mango /, [['Stück', 250]]],
  [/^(papaya|kaki)/, [['Stück', 180]]],
  [/^grapefruit|^pampelmuse/, [['Stück', 200]]],
  [/^zitrone/, [['Stück', 60]]],
  [/^limette/, [['Stück', 40]]],
  [/^feige/, [['Stück', 50]]],
  [/^dattel/, [['Stück', 15]]],
  [/^kochbanane/, [['Stück', 180]]],
  [/^ananas/, [['Scheibe', 80], ['Portion', 150]]],
  [/melone/, [['Portion', 200], ['Scheibe', 150]]],
  [/^erdbeere/, [['Portion', 125], ['Stück', 12]]],
  [/beere|kirsche|weintraube/, [['Portion', 125], ['Handvoll', 80]]],
  [/^tomate /, [['Stück', 80]]],
  [/^gurke/, [['Stück', 400], ['Portion', 100]]],
  [/^gemusepaprika/, [['Stück', 150]]],
  [/^karotte/, [['Stück', 80]]],
  [/^(speise)?zwiebel/, [['Stück', 80]]],
  [/^(schalotte|perlzwiebel|silberzwiebel)/, [['Stück', 20]]],
  [/^fruhlingszwiebel/, [['Stück', 15]]],
  [/^knoblauch/, [['Zehe', 3]]],
  [/^zucchini/, [['Stück', 200]]],
  [/^aubergine/, [['Stück', 250]]],
  [/^kohlrabi/, [['Stück', 200]]],
  [/^radieschen/, [['Stück', 10], ['Portion', 80]]],
  [/^spargel/, [['Portion', 250], ['Stange', 50]]],
  [/^zuckermais/, [['Portion', 150]]],
  [/^kartoffel (un)?geschalt/, [['Stück', 90], ['Portion', 200]]],
  [/^batate/, [['Stück', 200]]],
  [/^champignon/, [['Portion', 100], ['Stück', 15]]],
];

/** Alles andere, sortiert nach dem ersten Buchstaben des Datenbank-Codes (Lebensmittelgruppe) */
const GROUP_RULES = {
  B: [ // Brot
    [/brotchen/, [['Stück', 60]]],
    [/brezel|laugengeback/, [['Stück', 80]]],
    [/croissant/, [['Stück', 60]]],
    [/toast/, [['Scheibe', 25]]],
    [/knacke|knusper|zwieback/, [['Scheibe', 10]]],
    [/baguette/, [['Scheibe', 20], ['Portion', 60]]],
    [/./, [['Scheibe', 50]]],
  ],
  C: [ // Getreide
    [/reiswaffel|maiswaffel/, [['Stück', 8]]],
    [/mehl|griess|kleie|starke|schrot/, [['Esslöffel', 10], ['Portion', 50]]],
    [/gekocht|gedampft|gedunstet|brei/, [['Portion', 180], ['Esslöffel', 20]]],
    [/flocken|musli/, [['Portion', 50], ['Esslöffel', 10]]],
    [/cerealien|cornflakes|gepufft|popcorn/, [['Portion', 30]]],
    [/./, [['Portion', 60]]],
  ],
  D: [ // Gebäck
    [/teig.* roh$|masse, roh$/, [['Portion', 100]]],
    [/keks|platzchen|makrone|zimtstern|spritzgeback|heidesand/, [['Stück', 10]]],
    [/zwieback/, [['Scheibe', 10]]],
    [/croissant|donut|berliner|krapfen|plunder/, [['Stück', 65]]],
    [/salzstangen|cracker/, [['Handvoll', 25]]],
    [/./, [['Stück', 100]]],
  ],
  E: [ // Eier und Nudeln
    [/eigelb/, [['Stück', 18]]],
    [/eiklar/, [['Stück', 35]]],
    [/pulver|getrocknet$/, [['Esslöffel', 10]]],
    [/^huhnerei/, [['Stück', 55]]],
    [/^wachtelei/, [['Stück', 10]]],
    [/^(enten|puten)ei/, [['Stück', 75]]],
    [/^ganseei/, [['Stück', 140]]],
    [/knodel|kloss/, [['Stück', 90]]],
    [/gekocht/, [['Portion', 230]]],
    [/./, [['Portion', 100]]],
  ],
  F: [[/getrocknet|chips|rosine|korinthe/, [['Portion', 25], ['Esslöffel', 10]]], [/./, [['Portion', 125]]]],
  G: [
    [/pulver|getrocknet/, [['Teelöffel', 2], ['Esslöffel', 5]]],
    [/petersilie|schnittlauch|basilikum|dill|kresse|barlauch/, [['Esslöffel', 5]]],
    [/salat|rucola|lowenzahn/, [['Portion', 50]]],
    [/./, [['Portion', 150]]],
  ],
  H: [ // Hülsenfrüchte, Nüsse, Soja
    [/mus\b|tahin|pulver|mehl|creme/, SPOON],
    [/samen/, [['Esslöffel', 10], ['Teelöffel', 4]]],
    [/joghurt/, [['Becher', 150]]],
    [/aufschnitt/, [['Scheibe', 20]]],
    [/^tofu|seitan|tempeh|bratling/, [['Portion', 125], ['Packung', 200]]],
    [/gekocht|konserve|gedunstet|spross|keimling/, [['Portion', 150], ['Esslöffel', 20]]],
    [/^walnuss$/, [['Handvoll', 25], ['Stück', 5]]],
    [/nuss|mandel|pistazie|cashew|kern|marone/, [['Handvoll', 25], ['Esslöffel', 10]]],
    [/./, [['Portion', 60]]],
  ],
  K: [
    [/pulver|starke|trocken|getrocknet/, [['Esslöffel', 10], ['Portion', 30]]],
    [/chips|sticks/, [['Handvoll', 25], ['Packung', 175]]],
    [/krokette/, [['Stück', 25], ['Portion', 150]]],
    [/pilz|pfifferling|truffel/, [['Portion', 100]]],
    [/./, [['Portion', 200]]],
  ],
  M: [ // Milchprodukte
    [/pulver/, [['Esslöffel', 10]]],
    [/joghurt|dickmilch|sauermilch|skyr/, [['Becher', 150], ['Esslöffel', 25]]],
    [/quark|korniger frischkase/, [['Portion', 150], ['Esslöffel', 30], ['Packung', 250]]],
    [/mozzarella/, [['Kugel', 125]]],
    [/parmesan|hartkase/, [['Esslöffel', 10], ['Portion', 30]]],
    [/feta|salzlake/, [['Portion', 50], ['Packung', 200]]],
    [/rahm|schmand|creme|sahne/, [['Esslöffel', 20], ['Becher', 200]]],
    [/frischkase|streich/, [['Esslöffel', 20], ['Portion', 30]]],
    [/pudding|dessert/, [['Becher', 150]]],
    [/./, [['Scheibe', 30]]],
  ],
  N: [[/./, [['Teelöffel', 3], ['Esslöffel', 8]]]], // Pulver, die Getränke stehen oben
  Q: [[/mayonnaise|salatcreme|remoulade|tahin/, SPOON], [/./, [['Portion', 10], ['Teelöffel', 5], ['Esslöffel', 12]]]],
  R: [
    [/salz|pulver|getrocknet/, [['Teelöffel', 4]]],
    [/ketchup|senf/, SPOON],
    [/sosse|sauce/, [['Portion', 60], ['Esslöffel', 15]]],
    [/./, [['Teelöffel', 5], ['Esslöffel', 15]]],
  ],
  S: [ // Süßes
    [/speiseeis|eis\b|sorbet/, [['Kugel', 50], ['Portion', 100]]],
    [/riegel/, [['Stück', 45]]],
    [/praline|konfekt/, [['Stück', 12]]],
    [/bonbon|karamell|toffee/, [['Stück', 5]]],
    [/nougat-creme|invert|honig|sirup|konfiture|marmelade|gelee|kraut|krem|dicksaft/, SPREAD],
    [/schokolade/, [['Rippe', 17], ['Tafel', 100]]],
    [/zucker|suss/, [['Teelöffel', 4], ['Esslöffel', 12]]],
    [/./, [['Handvoll', 25]]],
  ],
  T: [ // Fisch
    [/stabchen/, [['Stück', 30]]],
    [/gerauchert|graved|rogen|kaviar/, [['Portion', 50]]],
    [/konserve/, [['Dose', 150]]],
    [/./, [['Portion', 150]]],
  ],
  W: [ // Wurst
    [/schinkenwurst|jagdwurst|fleischwurst|gelbwurst|mortadella|bierschinken|lyoner/, [['Scheibe', 20]]],
    [/leberkase|fleischkase/, [['Scheibe', 100]]],
    [/leberwurst|teewurst|mettwurst|streich|pastete/, [['Portion', 30]]],
    [/salami|cervelat/, [['Scheibe', 7]]],
    [/wiener|wurstchen|cabanossi/, [['Stück', 70]]],
    [/bratwurst|bockwurst|knacker|weisswurst|currywurst|knackwurst/, [['Stück', 100]]],
    [/./, [['Scheibe', 20]]],
  ],
  X: [ // Gerichte (X und Y)
    [/^spiegelei gebraten$|^spiegelei gebraten in/, [['Stück', 50]]],
    [/suppe|eintopf|bruhe/, [['Teller', 300]]],
    [/doner|burrito/, [['Stück', 350]]],
    [/burger|sandwich/, [['Stück', 200]]],
    [/brotchen/, [['Stück', 120]]],
    [/pizza/, [['Stück', 350]]],
    [/frikadelle|schnitzel|pfannkuchen|roulade/, [['Stück', 130]]],
    [/dressing|dip\b|sauce$|sosse$|^\S*sauce /, [['Portion', 60], ['Esslöffel', 15]]],
    [/eis( |$)/, [['Kugel', 50]]],
    [/ruhrei|omelett|mus( |$)|salat|kompott|pudding|creme|quark|joghurt|grutze/, [['Portion', 150]]],
    [/./, [['Portion', 250]]],
  ],
  other: [[/./, [['Portion', 150]]]], // Fleisch und Geflügel
};

const toUnits = (sizes, gramsPerMl = 1) =>
  sizes.map(([n, size]) => ({ n, g: Math.round(size * gramsPerMl * 100) / 100 }));

/**
 * Passende Einheiten zu einem Lebensmittel.
 * simpleName: vereinfachter Name, group: erster Buchstabe des Datenbank-Codes
 */
export function portionsFor(simpleName, group) {
  const liquid = LIQUID_RULES.find(([pattern, , , groups]) => (!groups || groups.includes(group)) && pattern.test(simpleName));
  if (liquid?.[1]) return { einheiten: toUnits(liquid[1], liquid[2]), ml: liquid[2] };

  const isFresh = 'FGK'.includes(group) && (!PROCESSED.test(simpleName) || simpleName.startsWith('dattel'));
  const piece = isFresh && PIECES.find(([pattern]) => pattern.test(simpleName));
  if (piece) return { einheiten: toUnits(piece[1]) };

  const rules = GROUP_RULES[group === 'Y' ? 'X' : group] || GROUP_RULES.other;
  return { einheiten: toUnits(rules.find(([pattern]) => pattern.test(simpleName))[1]) };
}
