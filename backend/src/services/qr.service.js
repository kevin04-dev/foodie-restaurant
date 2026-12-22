// QR code generation for dine-in table ordering. The encoded URL points at the
// storefront table page which carries the table's unguessable QR token.
import crypto from "crypto";
import QRCode from "qrcode";

export function newTableToken() {
  return crypto.randomBytes(12).toString("hex");
}

export function tableUrl(baseUrl, slug, token) {
  const base = (
    baseUrl ||
    process.env.CLIENT_URL?.split(",")[0] ||
    "http://localhost:5173"
  ).replace(/\/$/, "");
  return `${base}/t/${slug}/${token}`;
}

// Returns a data-URL PNG suitable for <img src> and for download.
export async function tableQrDataUrl(url) {
  return QRCode.toDataURL(url, {
    width: 512,
    margin: 1,
    color: { dark: "#0b0b0d", light: "#ffffff" },
    errorCorrectionLevel: "M",
  });
}

export async function tableQrPngBuffer(url) {
  return QRCode.toBuffer(url, {
    width: 512,
    margin: 1,
    errorCorrectionLevel: "M",
  });
}
