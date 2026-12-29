// Kamera starten und laufend nach Barcodes suchen.
// Die Bilder bleiben auf dem Gerät; erkannt wird direkt im Browser.
import { sharpenedCenter } from './sharpen.js';

const LIBRARY_FOLDER = '../vendor/barcode-detector-3.2.6/';
const FORMATS = ['ean_13', 'ean_8', 'upc_a']; // die üblichen Barcodes auf Lebensmitteln
const PAUSE_MS = 120;     // Pause zwischen zwei Prüfungen, schont den Akku
const READS_NEEDED = 2;   // so oft muss derselbe Code erkannt werden
const HINT_AFTER_MS = 6000; // danach gibt es einen Tipp zum Halten

/** Fehler, dessen Text man direkt in der App anzeigen kann. */
export class ScannerError extends Error {}

let detectorPromise = null;

/** Bibliothek erst beim ersten Scan laden (rund 1 MB), damit die App schnell startet. */
function loadDetector() {
  detectorPromise ??= createDetector().catch((error) => {
    detectorPromise = null; // beim nächsten Versuch neu laden
    throw error;
  });
  return detectorPromise;
}

async function createDetector() {
  const { BarcodeDetector, prepareZXingModule } = await import(LIBRARY_FOLDER + 'ponyfill.js');
  // Ohne diese Angabe würde die Bibliothek die .wasm-Datei von einem fremden Server holen.
  await prepareZXingModule({
    overrides: { locateFile: (file) => new URL(LIBRARY_FOLDER + file, import.meta.url).href },
    fireImmediately: true,
  });
  return new BarcodeDetector({ formats: FORMATS });
}

/** Technische Kamera-Fehler in verständliche Hinweise übersetzen. */
function cameraErrorText(error) {
  switch (error.name) {
    case 'NotAllowedError':
      return 'Teller darf die Kamera nicht benutzen. Erlaube sie in den Browser-Einstellungen für diese Seite oder tippe den Barcode ein.';
    case 'NotFoundError':
    case 'OverconstrainedError':
      return 'Ich finde keine Kamera. Tippe den Barcode bitte ein.';
    case 'NotReadableError':
      return 'Die Kamera wird gerade von einer anderen App benutzt. Schließ sie und versuch es noch einmal.';
    default:
      return 'Die Kamera lässt sich nicht starten. Tippe den Barcode bitte ein.';
  }
}

async function openCamera() {
  // Browser bieten die Kamera nur über https:// oder localhost an.
  if (!navigator.mediaDevices?.getUserMedia) {
    throw new ScannerError('Die Kamera funktioniert nur über eine sichere Verbindung (https). Tippe den Barcode bitte ein.');
  }
  try {
    return await navigator.mediaDevices.getUserMedia({
      audio: false,
      // "environment" = Rückkamera; gibt es keine, nimmt der Browser eine andere
      video: { facingMode: 'environment', width: { ideal: 1920 }, height: { ideal: 1080 } },
    });
  } catch (error) {
    throw new ScannerError(cameraErrorText(error));
  }
}

/**
 * Scanner für ein <video>-Element.
 * start() – wartet, bis ein Barcode erkannt ist, und gibt seine Ziffern zurück.
 *           Gibt null zurück, wenn vorher stop() aufgerufen wurde.
 * stop()  – schaltet die Kamera aus. Darf jederzeit und mehrfach aufgerufen werden.
 * onSlow() wird einmal aufgerufen, wenn nach einigen Sekunden noch nichts erkannt ist.
 */
export function createScanner(video, onSlow) {
  let stopped = false;
  let stream = null;

  function stop() {
    stopped = true;
    stream?.getTracks().forEach((track) => track.stop());
    // Nur das eigene Bild entfernen: Vielleicht läuft im selben <video> schon der nächste Scan.
    if (stream && video.srcObject === stream) video.srcObject = null;
  }

  async function start() {
    try {
      stream = await openCamera();
      if (stopped) return null; // Fenster wurde während der Kamera-Abfrage geschlossen
      video.srcObject = stream;
      // Webcams zeigen dich selbst: gespiegelt lässt sich leichter zielen. Die Erkennung
      // arbeitet mit dem Originalbild, gespiegelt wird nur die Anzeige.
      const isBackCamera = stream.getVideoTracks()[0].getSettings().facingMode === 'environment';
      video.classList.toggle('mirror', !isBackCamera);
      await video.play();

      const detector = await loadDetector();
      return await waitForBarcode(detector);
    } catch (error) {
      if (stopped) return null; // Abbrechen ist kein Fehler
      if (error instanceof ScannerError) throw error;
      throw new ScannerError('Der Scanner lässt sich nicht starten. Versuch es noch einmal oder tippe den Barcode ein.');
    } finally {
      stop(); // egal wie es endet: Kamera aus
    }
  }

  /** Erst das ganze Bild prüfen, dann die nachgeschärfte Mitte. */
  async function readBarcode(detector) {
    const [direct] = await detector.detect(video);
    if (direct) return direct.rawValue;
    if (stopped) return '';
    const [sharpened] = await detector.detect(sharpenedCenter(video));
    return sharpened?.rawValue || '';
  }

  async function waitForBarcode(detector) {
    const startedAt = Date.now();
    let hintShown = false;
    let lastCode = '';
    let reads = 0;
    while (!stopped) {
      if (video.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA) {
        const code = await readBarcode(detector);
        // Bilder ohne Treffer stören nicht; nur ein anderer Code lässt die Zählung neu beginnen.
        if (code) {
          reads = code === lastCode ? reads + 1 : 1;
          lastCode = code;
          if (reads >= READS_NEEDED && !stopped) return code;
        }
      }
      if (!hintShown && !stopped && Date.now() - startedAt > HINT_AFTER_MS) {
        hintShown = true;
        onSlow();
      }
      await new Promise((resolve) => setTimeout(resolve, PAUSE_MS));
    }
    return null;
  }

  return { start, stop };
}
