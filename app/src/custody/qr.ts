/** Render the signed-passport text form as a QR code with error correction level M. */

import QRCode from "qrcode";

const TEXT_PREFIX = "FUNDI1.";
const MAX_TEXT_LENGTH = 690;

/** Return a PNG data URL for a valid signed-passport text value. */
export async function createPassportQr(text: string): Promise<string> {
  if (!text.startsWith(TEXT_PREFIX) || text.length > MAX_TEXT_LENGTH) {
    throw new RangeError("The signed passport text is outside the QR format limit.");
  }
  return QRCode.toDataURL(text, {
    errorCorrectionLevel: "M",
    margin: 2,
    width: 384,
  });
}
