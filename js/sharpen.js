// Macht unscharfe Barcodes besser lesbar. Viele Webcams stellen auf kurze Entfernung
// nicht scharf, und die Erkennung scheitert schon an leichter Unschärfe.

const WIDTH = 1280;       // Größe des bearbeiteten Ausschnitts
const HEIGHT = 120;       // bewusst flach: das Stauchen mittelt Bildrauschen weg
const PART_WIDTH = 0.8;   // benutzter Teil des Kamerabildes (Mitte)
const PART_HEIGHT = 0.5;
const RADIUS = 3;         // wie weit benachbarte Bildpunkte berücksichtigt werden
const STRENGTH = 4;       // wie stark nachgeschärft wird

/** Gewichte einer Glockenkurve: nahe Nachbarn zählen viel, entfernte wenig. Summe = 1. */
function bellCurve(radius) {
  const weights = [];
  for (let i = -radius * 3; i <= radius * 3; i++) weights.push(Math.exp((-i * i) / (2 * radius * radius)));
  const sum = weights.reduce((a, b) => a + b, 0);
  return weights.map((w) => w / sum);
}

const WEIGHTS = bellCurve(RADIUS);
const REACH = RADIUS * 3;

let canvas = null; // wird wiederverwendet, damit nicht für jedes Bild Speicher nötig ist

/**
 * Mitte des Videobilds in Graustufen und nachgeschärft.
 * Trick: Jeder Bildpunkt wird mit seiner Umgebung verglichen und der Unterschied verstärkt.
 */
export function sharpenedCenter(video) {
  if (!canvas) {
    canvas = document.createElement('canvas');
    canvas.width = WIDTH;
    canvas.height = HEIGHT;
  }
  const context = canvas.getContext('2d', { willReadFrequently: true });
  const partWidth = video.videoWidth * PART_WIDTH;
  const partHeight = video.videoHeight * PART_HEIGHT;
  context.imageSmoothingQuality = 'high';
  context.drawImage(video, (video.videoWidth - partWidth) / 2, (video.videoHeight - partHeight) / 2,
    partWidth, partHeight, 0, 0, WIDTH, HEIGHT);

  const image = context.getImageData(0, 0, WIDTH, HEIGHT);
  const pixels = image.data; // je Bildpunkt vier Zahlen: Rot, Grün, Blau, Deckkraft
  const row = new Float32Array(WIDTH);

  for (let y = 0; y < HEIGHT; y++) {
    const start = y * WIDTH * 4;
    for (let x = 0; x < WIDTH; x++) {
      const p = start + x * 4;
      row[x] = pixels[p] * 0.3 + pixels[p + 1] * 0.59 + pixels[p + 2] * 0.11; // Helligkeit
    }
    for (let x = 0; x < WIDTH; x++) {
      let average = 0;
      for (let i = -REACH; i <= REACH; i++) {
        const neighbor = Math.min(WIDTH - 1, Math.max(0, x + i));
        average += WEIGHTS[i + REACH] * row[neighbor];
      }
      const p = start + x * 4;
      pixels[p] = pixels[p + 1] = pixels[p + 2] = row[x] + STRENGTH * (row[x] - average);
    }
  }
  context.putImageData(image, 0, 0);
  return canvas;
}
