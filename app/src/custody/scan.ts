/** Read a QR code from a camera frame with native detection or the jsQR fallback. */

import jsQR from "jsqr";

interface DetectedBarcode {
  rawValue: string;
}

interface BarcodeDetectorLike {
  detect(source: HTMLVideoElement): Promise<DetectedBarcode[]>;
}

type BarcodeDetectorConstructor = new (options: { formats: string[] }) => BarcodeDetectorLike;
type BarcodeGlobal = typeof globalThis & { BarcodeDetector?: BarcodeDetectorConstructor };

/** Read the first QR payload in the current video frame, returning null when none is found. */
export async function scanVideoFrame(video: HTMLVideoElement): Promise<string | null> {
  if (video.videoWidth === 0 || video.videoHeight === 0) return null;
  const nativeConstructor = (globalThis as BarcodeGlobal).BarcodeDetector;
  if (nativeConstructor) return detectWithBrowser(video, nativeConstructor);
  return detectWithJsQr(video);
}

async function detectWithBrowser(
  video: HTMLVideoElement,
  constructor: BarcodeDetectorConstructor,
): Promise<string | null> {
  const detector = new constructor({ formats: ["qr_code"] });
  const results = await detector.detect(video);
  return results.find((item) => item.rawValue.startsWith("FUNDI1."))?.rawValue ?? null;
}

function detectWithJsQr(video: HTMLVideoElement): string | null {
  const canvas = document.createElement("canvas");
  canvas.width = video.videoWidth;
  canvas.height = video.videoHeight;
  const context = canvas.getContext("2d", { willReadFrequently: true });
  if (!context) return null;
  context.drawImage(video, 0, 0, canvas.width, canvas.height);
  const pixels = context.getImageData(0, 0, canvas.width, canvas.height);
  const result = jsQR(pixels.data, pixels.width, pixels.height, { inversionAttempts: "attemptBoth" });
  return result?.data.startsWith("FUNDI1.") ? result.data : null;
}
