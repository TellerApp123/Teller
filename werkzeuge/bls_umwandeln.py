"""Macht aus der großen BLS-Excel-Datei die kleine Datei daten/bls-4.0.json für Teller.

Nur nötig, wenn eine neue BLS-Version erscheint. Die App selbst braucht dieses Skript nicht.
Daten: https://blsdb.de/download (Lizenz CC BY 4.0, Max Rubner-Institut)

Aufruf:  python3 werkzeuge/bls_umwandeln.py BLS_4_0_Daten_2025_DE.xlsx daten/bls-4.0.json
"""
import json
import sys
import xml.etree.ElementTree as ET
import zipfile

NS = '{http://schemas.openxmlformats.org/spreadsheetml/2006/main}'

# (BLS-Kürzel, erwartete Einheit, Umrechnungsfaktor) in fester Reihenfolge.
# js/foods.js liest die Zahlen in genau dieser Reihenfolge!
MACROS = [
    ('ENERCC', 'kcal', 1),   # kcal
    ('PROT625', 'g', 1),     # protein
    ('CHO', 'g', 1),         # kh
    ('SUGAR', 'g', 1),       # zucker
    ('FAT', 'g', 1),         # fett
    ('FASAT', 'g', 1),       # gfs
    ('FIBT', 'g', 1),        # bst
    ('NACL', 'g', 1),        # salz
]
MICROS = [
    ('VITA', 'µg', 1),
    ('THIA', 'mg', 1),
    ('RIBF', 'mg', 1),
    ('NIA', 'mg', 1),
    ('PANTAC', 'mg', 1),
    ('VITB6', 'µg', 0.001),  # Teller zeigt B6, Kupfer und Mangan in mg
    ('BIOT', 'µg', 1),
    ('FOL', 'µg', 1),
    ('VITB12', 'µg', 1),
    ('VITC', 'mg', 1),
    ('VITD', 'µg', 1),
    ('VITE', 'mg', 1),
    ('VITK', 'µg', 1),
    ('CA', 'mg', 1),
    ('FE', 'mg', 1),
    ('ID', 'µg', 1),
    ('K', 'mg', 1),
    ('CU', 'µg', 0.001),
    ('MG', 'mg', 1),
    ('MN', 'µg', 0.001),
    ('P', 'mg', 1),
    ('ZN', 'mg', 1),
]


def column_index(cell_ref):
    """'AB12' -> 27 (Excel lässt leere Zellen weg, darum zählt die Adresse)"""
    index = 0
    for char in cell_ref:
        if not char.isalpha():
            break
        index = index * 26 + ord(char) - 64
    return index - 1


def read_rows(path):
    """Liefert jede Tabellenzeile als {Spaltennummer: Text}."""
    with zipfile.ZipFile(path) as book:
        strings = []
        for _, el in ET.iterparse(book.open('xl/sharedStrings.xml')):
            if el.tag == NS + 'si':
                strings.append(''.join(t.text or '' for t in el.iter(NS + 't')))
                el.clear()
        for _, el in ET.iterparse(book.open('xl/worksheets/sheet1.xml')):
            if el.tag != NS + 'row':
                continue
            row = {}
            for cell in el:
                value = cell.find(NS + 'v')
                if value is None or value.text is None:
                    continue
                text = strings[int(value.text)] if cell.get('t') == 's' else value.text
                row[column_index(cell.get('r'))] = text.strip()
            yield row
            el.clear()


def number(text, factor):
    """Zahl mit höchstens 4 gültigen Stellen; None, wenn kein Wert bekannt ist."""
    try:
        value = float(text.replace(',', '.')) * factor
    except (AttributeError, ValueError):
        return None
    value = float(f'{value:.4g}')
    return int(value) if value == int(value) else value


def main(source, target):
    rows = read_rows(source)
    header = next(rows)

    def find(code, unit):
        for index, title in header.items():
            if title.startswith(code + ' ') and title.endswith(f'[{unit}/100g]'):
                return index
        sys.exit(f'Spalte {code} [{unit}/100g] nicht gefunden')

    macros = [(find(code, unit), factor) for code, unit, factor in MACROS]
    micros = [(find(code, unit), factor) for code, unit, factor in MICROS]

    foods = []
    for row in rows:
        name = ' '.join(row.get(1, '').split())
        if name:
            foods.append([row[0], name,
                          [number(row.get(i), f) for i, f in macros],
                          [number(row.get(i), f) for i, f in micros]])

    data = {
        'quelle': 'Max Rubner-Institut (2025): Bundeslebensmittelschlüssel (BLS), Version 4.0. '
                  'DOI: 10.25826/Data20251217-134202-0. Lizenz CC BY 4.0. '
                  'Für Teller gekürzt, gerundet und umgerechnet.',
        'lebensmittel': foods,
    }
    with open(target, 'w', encoding='utf-8') as file:
        json.dump(data, file, ensure_ascii=False, separators=(',', ':'))
    print(len(foods), 'Lebensmittel geschrieben')


if __name__ == '__main__':
    main(*sys.argv[1:3])
