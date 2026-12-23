import { renderUnicodeCompact } from "uqr";

/** A QR code to print in the terminal's own text color, with no background. */
export const qrCode = (text: string) =>
  renderUnicodeCompact(text, { border: 2, invert: true });
