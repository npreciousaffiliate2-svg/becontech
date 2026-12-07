import QRCode from 'qrcode';

export type VerifiableDocumentType = 'receipt' | 'student' | 'admission' | 'transcript' | 'certificate';

export function buildDocumentVerifyUrl(params: {
  type: VerifiableDocumentType;
  ref: string;
  hash?: string | null;
  origin?: string;
}): string {
  const base =
    params.origin ||
    (typeof window !== 'undefined' && window.location?.origin
      ? window.location.origin
      : 'https://onecampusos.com');
  const url = new URL('/verify', base);
  url.searchParams.set('type', params.type);
  url.searchParams.set('ref', params.ref.trim());
  if (params.hash && params.hash.trim()) {
    url.searchParams.set('hash', params.hash.trim());
  }
  return url.toString();
}

/**
 * Synchronously generates a standards-compliant ISO/IEC 18004 QR Code SVG string
 * (error correction level M, high-contrast dark modules on white quiet zone).
 * Safe to embed directly inside React components and synchronous print HTML templates.
 */
export function generateQrSvgSync(
  value: string,
  options?: { size?: number; darkColor?: string; lightColor?: string; margin?: number }
): string {
  const size = options?.size ?? 96;
  const darkColor = options?.darkColor ?? '#0f172a';
  const lightColor = options?.lightColor ?? '#ffffff';
  const margin = options?.margin ?? 2;

  const qr = QRCode.create(value || 'https://onecampusos.com/verify', {
    errorCorrectionLevel: 'M',
  });
  const count = qr.modules.size;
  const data = qr.modules.data;
  const viewSize = count + margin * 2;

  let pathParts: string[] = [];
  for (let r = 0; r < count; r++) {
    for (let c = 0; c < count; c++) {
      if (data[r * count + c]) {
        pathParts.push(`M${c + margin},${r + margin}h1v1h-1z`);
      }
    }
  }

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${viewSize} ${viewSize}" shape-rendering="crispEdges" role="img" aria-label="Verification QR Code"><rect width="100%" height="100%" fill="${lightColor}"/><path d="${pathParts.join('')}" fill="${darkColor}"/></svg>`;
}
