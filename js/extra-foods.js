// Lebensmittel, die im Bundeslebensmittelschlüssel fehlen, z. B. Whey.
// Die Werte sind der Median (mittlerer Wert) aus 23 bis 60 Produkten bei Open Food Facts,
// abgefragt am 29.12.2026 (Datenbank-Lizenz: ODbL). Einzelne Marken weichen davon ab.
//
// macros wie NUTRIENT_KEYS: kcal, Protein, Kohlenhydrate, Zucker, Fett, ges. Fettsäuren, Ballaststoffe, Salz
// (pro 100 g, bei Getränken pro 100 ml)

const POWDER = [{ n: 'Messlöffel', g: 30 }, { n: 'Esslöffel', g: 10 }];
const CAN = [{ n: 'Dose', g: 250 }, { n: 'Große Dose', g: 500 }];

export const EXTRA_FOODS = [
  { name: 'Whey Proteinpulver (Molkenprotein)', macros: [378, 75, 8.5, 4.7, 4.8, 2.6, 0.9, 0.86], einheiten: POWDER },
  { name: 'Veganes Proteinpulver', macros: [381, 72, 9.3, 0.4, 6.5, 1.4, 4, 2.1], einheiten: POWDER },
  { name: 'Proteinriegel', macros: [379, 31.5, 30.5, 3.5, 16, 7.5, 6.2, 0.61], einheiten: [{ n: 'Stück', g: 50 }] },
  { name: 'Proteinpudding', macros: [81, 10, 6.2, 4.5, 1.6, 1, 0.4, 0.23], einheiten: [{ n: 'Becher', g: 200 }] },
  { name: 'Energydrink', macros: [45, 0, 11, 11, 0, 0, 0, 0.1], einheiten: CAN, ml: 1 },
  { name: 'Energydrink zuckerfrei', macros: [3, 0, 0.7, 0, 0, 0, 0, 0.16], einheiten: CAN, ml: 1 },
];
