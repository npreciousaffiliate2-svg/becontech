import React, { useEffect, useState } from 'react';
import { ShieldCheck, ExternalLink } from 'lucide-react';
import { useOneIdService } from '../../lib/useOneIdService.ts';
import { useApp } from '../../context/AppContext.tsx';

interface TrustSealData {
  clientId: string;
  verified: boolean;
  businessName: string;
  tier: string;
  verifyUrl: string;
}

export const UseOneIDTrustSeal: React.FC<{ className?: string }> = ({ className = '' }) => {
  const { schoolProfile, activeCollegeId } = useApp();
  const clientId = useOneIdService.getClientId();
  const instName = schoolProfile?.institutionName || 'Verified Institution';
  const primaryColor = schoolProfile?.primaryColor || '#0F7640';

  const [seal, setSeal] = useState<TrustSealData>({
    clientId,
    verified: Boolean(clientId),
    businessName: instName,
    tier: 'Verified UseOneID Partner',
    verifyUrl: clientId ? `https://useoneid.com/verify/seal/${encodeURIComponent(clientId)}` : '',
  });

  useEffect(() => {
    if (!clientId) {
      setSeal((prev) => ({ ...prev, clientId: '', verified: false }));
      return;
    }
    let active = true;
    fetch(
      `/api/useoneid/trust-seal?school=${encodeURIComponent(activeCollegeId)}&clientId=${encodeURIComponent(clientId)}`,
      { headers: { Accept: 'application/json' } }
    )
      .then((res) => (res.ok && res.headers.get('content-type')?.includes('application/json') ? res.json() : null))
      .then((json) => {
        if (!active || !json?.data) return;
        setSeal((prev) => ({
          ...prev,
          ...json.data,
        }));
      })
      .catch(() => {
        // Keep default verified partner seal link
      });

    return () => {
      active = false;
    };
  }, [clientId, activeCollegeId]);

  if (!seal.verified || !seal.clientId) return null;

  return (
    <a
      href={seal.verifyUrl}
      target="_blank"
      rel="noopener noreferrer"
      title={`Verify ${seal.businessName} on UseOneID`}
      className={`inline-flex items-center gap-2 px-2.5 py-1.5 bg-white border border-slate-200 hover:border-slate-400 rounded-[4px] text-[11px] font-sans text-slate-700 transition-colors shadow-xs ${className}`}
    >
      <ShieldCheck className="w-3.5 h-3.5 shrink-0" style={{ color: primaryColor }} />
      <span className="font-semibold">Verified by UseOneID</span>
      <ExternalLink className="w-3 h-3 text-slate-400 shrink-0" />
    </a>
  );
};
