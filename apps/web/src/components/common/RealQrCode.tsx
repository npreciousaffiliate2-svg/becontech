import React, { useMemo } from 'react';
import QRCode from 'qrcode';

export interface RealQrCodeProps {
  value: string;
  size?: number;
  className?: string;
  label?: string;
  title?: string;
}

/**
 * Industry-standard ISO/IEC 18004 scannable QR Code rendered as crisp vector SVG
 * (no dangerouslySetInnerHTML, zero network calls, instant camera scanning).
 */
export const RealQrCode: React.FC<RealQrCodeProps> = ({
  value,
  size = 76,
  className = '',
  label,
  title,
}) => {
  const accessibleLabel = title || label || 'Scan to verify authenticity';
  const { viewSize, pathD } = useMemo(() => {
    const margin = 2;
    const qr = QRCode.create(value || 'https://onecampusos.com/verify', {
      errorCorrectionLevel: 'M',
    });
    const count = qr.modules.size;
    const data = qr.modules.data;
    const parts: string[] = [];
    for (let r = 0; r < count; r++) {
      for (let c = 0; c < count; c++) {
        if (data[r * count + c]) {
          parts.push(`M${c + margin},${r + margin}h1v1h-1z`);
        }
      }
    }
    return { viewSize: count + margin * 2, pathD: parts.join('') };
  }, [value]);

  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width={size}
      height={size}
      viewBox={`0 0 ${viewSize} ${viewSize}`}
      shapeRendering="crispEdges"
      role="img"
      aria-label={accessibleLabel}
      className={`rounded-[4px] border border-slate-200 bg-white shrink-0 ${className}`}
    >
      <title>{accessibleLabel}</title>
      <rect width="100%" height="100%" fill="#ffffff" />
      <path d={pathD} fill="#0f172a" />
    </svg>
  );
};
