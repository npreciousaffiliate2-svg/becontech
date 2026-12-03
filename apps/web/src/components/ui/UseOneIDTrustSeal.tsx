import React from 'react';
import { ShieldCheck, ExternalLink } from 'lucide-react';
import { useOneIdService } from '../../lib/useOneIdService.ts';
import { useApp } from '../../context/AppContext.tsx';

export const UseOneIDTrustSeal: React.FC<{ className?: string }> = ({ className = '' }) => {
  const { schoolProfile } = useApp();
  const clientId = useOneIdService.getClientId();
  const instName = schoolProfile?.institutionName || 'Verified Institution';
  const primaryColor = schoolProfile?.primaryColor || '#0F7640';

  if (!clientId) return null;

  const verifyUrl = `https://useoneid.com/verify/seal/${encodeURIComponent(clientId)}`;

  return (
    <a
      href={verifyUrl}
      target="_blank"
      rel="noopener noreferrer"
      title={`Verify ${instName} on UseOneID`}
      className={`inline-flex items-center gap-2 px-2.5 py-1.5 bg-white border border-slate-200 hover:border-slate-400 rounded-[4px] text-[11px] font-sans text-slate-700 transition-colors shadow-xs ${className}`}
    >
      <ShieldCheck className="w-3.5 h-3.5 shrink-0" style={{ color: primaryColor }} />
      <span className="font-semibold">Verified by UseOneID</span>
      <ExternalLink className="w-3 h-3 text-slate-400 shrink-0" />
    </a>
  );
};
