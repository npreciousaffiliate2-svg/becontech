import React, { useEffect, useState } from 'react';
import { useSearchParams, useNavigate } from 'react-router-dom';
import { ShieldCheck, ShieldAlert, Search, ArrowLeft, CheckCircle2, XCircle, Building2 } from 'lucide-react';
import { Button, Card, Badge, Input, Select } from '@campusone/ui';
import { formatNaira } from '@campusone/contracts';
import { supabase } from '../lib/supabase.ts';
import { useApp } from '../context/AppContext.tsx';

interface VerifyResult {
  verified: boolean;
  tampered?: boolean;
  type?: string;
  documentTitle?: string;
  reference?: string;
  verifiedAt?: string;
  reason?: string;
  school?: {
    collegeId?: string;
    institutionName?: string;
    institutionAcronym?: string;
    logoUrl?: string;
    primaryColor?: string;
    activeSession?: string;
  };
  details?: Record<string, any>;
}

export const VerifyDocumentView: React.FC = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();
  const { activeCollegeId, schoolProfile } = useApp();

  const initialType = (searchParams.get('type') || 'receipt').toLowerCase();
  const initialRef = searchParams.get('ref') || '';
  const initialHash = searchParams.get('hash') || '';

  const [docType, setDocType] = useState(initialType);
  const [refInput, setRefInput] = useState(initialRef);
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<VerifyResult | null>(null);

  const runVerification = async (typeVal: string, refVal: string, hashVal?: string) => {
    const cleanRef = refVal.trim();
    if (!cleanRef) {
      setResult(null);
      return;
    }
    setLoading(true);
    try {
      const { data, error } = await supabase.rpc('verify_school_document', {
        p_college_id: activeCollegeId || 'bethsaida',
        p_type: typeVal,
        p_ref: cleanRef,
        p_hash: hashVal || null,
      });
      if (error) {
        setResult({
          verified: false,
          type: typeVal,
          reference: cleanRef,
          reason: error.message || 'Verification service could not complete this lookup.',
        });
      } else {
        setResult((data as VerifyResult) || { verified: false, reason: 'Record not found.' });
      }
    } catch (err: any) {
      setResult({
        verified: false,
        type: typeVal,
        reference: cleanRef,
        reason: err?.message || 'Network error while verifying document.',
      });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const t = (searchParams.get('type') || 'receipt').toLowerCase();
    const r = searchParams.get('ref') || '';
    const h = searchParams.get('hash') || '';
    setDocType(t);
    setRefInput(r);
    if (r.trim()) {
      void runVerification(t, r, h);
    }
  }, [searchParams, activeCollegeId]);

  const handleManualSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!refInput.trim()) return;
    setSearchParams({ type: docType, ref: refInput.trim() });
  };

  const brandColor = result?.school?.primaryColor || schoolProfile?.primaryColor || '#0F7640';
  const schoolName = result?.school?.institutionName || schoolProfile?.institutionName || 'School Portal';
  const schoolLogo = result?.school?.logoUrl || schoolProfile?.logoUrl || '/school-logo-placeholder.png';

  return (
    <div className="min-h-screen bg-slate-50 font-sans py-8 px-4">
      <div className="max-w-xl mx-auto space-y-5">
        {/* School Branded Header */}
        <div
          className="rounded-[4px] p-5 text-white shadow-sm flex items-center justify-between gap-4"
          style={{ backgroundColor: brandColor }}
        >
          <div className="flex items-center gap-3 min-w-0">
            <img
              src={schoolLogo}
              alt={schoolName}
              onError={(e) => {
                (e.target as HTMLImageElement).src = '/school-logo-placeholder.png';
              }}
              className="w-10 h-10 rounded-[4px] bg-white object-contain p-1 shrink-0"
            />
            <div className="min-w-0">
              <h1 className="text-sm sm:text-base font-extrabold uppercase tracking-wide truncate">
                {schoolName}
              </h1>
              <p className="text-xs text-white/85">Official Document &amp; Identity Verification</p>
            </div>
          </div>
          <Button
            size="sm"
            variant="secondary"
            leftIcon={<ArrowLeft className="w-3.5 h-3.5" />}
            onClick={() => navigate('/portal')}
            className="shrink-0"
          >
            Portal
          </Button>
        </div>

        {/* Manual Lookup Form */}
        <Card className="p-4 sm:p-5 bg-white border border-slate-200 rounded-[4px] shadow-sm">
          <form onSubmit={handleManualSubmit} className="space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <Select
                label="Document Type"
                value={docType}
                onChange={(val) => setDocType(val)}
                options={[
                  { value: 'receipt', label: 'Payment Receipt' },
                  { value: 'student', label: 'Student ID Card' },
                  { value: 'admission', label: 'Admission Letter' },
                  { value: 'transcript', label: 'Academic Transcript' },
                  { value: 'certificate', label: 'Graduation Certificate' },
                ]}
              />
              <div className="sm:col-span-2">
                <Input
                  label="Reference / Matric / Application Number"
                  placeholder="e.g. DEMO-RCT-2026-0001 or DEMO/CHE/2026/001"
                  value={refInput}
                  onChange={(e) => setRefInput(e.target.value)}
                  required
                />
              </div>
            </div>
            <div className="flex justify-end">
              <Button
                type="submit"
                size="sm"
                leftIcon={<Search className="w-3.5 h-3.5" />}
                isLoading={loading}
                style={{ backgroundColor: brandColor }}
              >
                Verify Record
              </Button>
            </div>
          </form>
        </Card>

        {/* Loading Skeleton */}
        {loading && (
          <Card className="p-6 bg-white border border-slate-200 rounded-[4px] shadow-sm space-y-3 animate-pulse">
            <div className="h-5 w-48 bg-slate-200 rounded-[4px]" />
            <div className="h-4 w-full bg-slate-100 rounded-[4px]" />
            <div className="h-24 w-full bg-slate-100 rounded-[4px]" />
          </Card>
        )}

        {/* Verification Result */}
        {!loading && result && (
          <Card
            className={`p-5 sm:p-6 bg-white border rounded-[4px] shadow-sm space-y-4 ${
              result.verified ? 'border-emerald-300' : 'border-rose-300'
            }`}
          >
            <div className="flex items-start justify-between gap-3 border-b border-slate-100 pb-4">
              <div className="flex items-start gap-3">
                <div
                  className={`w-10 h-10 rounded-[4px] flex items-center justify-center shrink-0 ${
                    result.verified
                      ? 'bg-emerald-50 text-[#13A348] border border-emerald-200'
                      : 'bg-rose-50 text-[#F83A20] border border-rose-200'
                  }`}
                >
                  {result.verified ? <ShieldCheck className="w-5 h-5" /> : <ShieldAlert className="w-5 h-5" />}
                </div>
                <div>
                  <div className="flex items-center gap-2 flex-wrap">
                    <h2 className="text-base font-extrabold text-slate-900">
                      {result.verified
                        ? result.documentTitle || 'Verified Authentic Record'
                        : result.tampered
                        ? 'Verification Hash Mismatch'
                        : 'Record Not Found'}
                    </h2>
                    <Badge variant={result.verified ? 'success' : 'danger'} size="sm">
                      {result.verified ? 'AUTHENTIC' : result.tampered ? 'TAMPERED' : 'INVALID'}
                    </Badge>
                  </div>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Reference: <strong className="text-slate-800">{result.reference || refInput}</strong>
                  </p>
                </div>
              </div>
              {result.verified ? (
                <CheckCircle2 className="w-6 h-6 text-[#13A348] shrink-0" />
              ) : (
                <XCircle className="w-6 h-6 text-[#F83A20] shrink-0" />
              )}
            </div>

            {!result.verified ? (
              <div className="p-3.5 bg-rose-50 border border-rose-200 rounded-[4px] text-xs text-rose-800 leading-relaxed">
                {result.reason || 'This document reference could not be verified against the school database.'}
              </div>
            ) : (
              <div className="space-y-3">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 bg-slate-50 border border-slate-200 rounded-[4px] p-4 text-xs">
                  {result.details?.holderName && (
                    <div>
                      <span className="text-[10px] font-bold uppercase text-slate-400 block">Holder Name</span>
                      <span className="font-bold text-slate-900">{result.details.holderName}</span>
                    </div>
                  )}
                  {result.details?.matricNumber && (
                    <div>
                      <span className="text-[10px] font-bold uppercase text-slate-400 block">Matriculation No.</span>
                      <span className="font-bold text-slate-900">{result.details.matricNumber}</span>
                    </div>
                  )}
                  {result.details?.applicationNumber && (
                    <div>
                      <span className="text-[10px] font-bold uppercase text-slate-400 block">Application No.</span>
                      <span className="font-bold text-slate-900">{result.details.applicationNumber}</span>
                    </div>
                  )}
                  {result.details?.programme && (
                    <div>
                      <span className="text-[10px] font-bold uppercase text-slate-400 block">Programme</span>
                      <span className="font-semibold text-slate-800">{result.details.programme}</span>
                    </div>
                  )}
                  {result.details?.level && (
                    <div>
                      <span className="text-[10px] font-bold uppercase text-slate-400 block">Level</span>
                      <span className="font-semibold text-slate-800">{result.details.level}</span>
                    </div>
                  )}
                  {result.details?.amountKobo !== undefined && result.details?.amountKobo !== null && (
                    <div>
                      <span className="text-[10px] font-bold uppercase text-slate-400 block">Verified Amount</span>
                      <span className="font-extrabold text-[#13A348]">
                        {formatNaira(Number(result.details.amountKobo))}
                      </span>
                    </div>
                  )}
                  {result.details?.category && (
                    <div>
                      <span className="text-[10px] font-bold uppercase text-slate-400 block">Fee Category</span>
                      <span className="font-semibold text-slate-800 uppercase">
                        {String(result.details.category).replace(/_/g, ' ')}
                      </span>
                    </div>
                  )}
                  {result.details?.paymentMethod && (
                    <div>
                      <span className="text-[10px] font-bold uppercase text-slate-400 block">Payment Channel</span>
                      <span className="font-semibold text-slate-800 uppercase">
                        {String(result.details.paymentMethod).replace(/_/g, ' ')}
                      </span>
                    </div>
                  )}
                  {result.details?.cgpa !== undefined && result.details?.cgpa !== null && (
                    <div>
                      <span className="text-[10px] font-bold uppercase text-slate-400 block">Verified CGPA</span>
                      <span className="font-extrabold text-slate-900">
                        {Number(result.details.cgpa).toFixed(2)} / 5.00
                      </span>
                    </div>
                  )}
                  {result.details?.status && (
                    <div>
                      <span className="text-[10px] font-bold uppercase text-slate-400 block">Standing / Status</span>
                      <Badge variant="success" size="sm">
                        {String(result.details.status).replace(/_/g, ' ')}
                      </Badge>
                    </div>
                  )}
                  {result.details?.issuedAt && (
                    <div>
                      <span className="text-[10px] font-bold uppercase text-slate-400 block">Issued Date</span>
                      <span className="font-semibold text-slate-800">
                        {new Date(result.details.issuedAt).toLocaleDateString('en-GB', {
                          day: '2-digit',
                          month: 'short',
                          year: 'numeric',
                        })}
                      </span>
                    </div>
                  )}
                </div>

                <div className="flex items-center justify-between text-[11px] text-slate-500 pt-1">
                  <span className="flex items-center gap-1.5">
                    <Building2 className="w-3.5 h-3.5 text-slate-400" />
                    Verified directly against {schoolName} registry
                  </span>
                  {result.verifiedAt && (
                    <span>
                      {new Date(result.verifiedAt).toLocaleString('en-GB', {
                        day: '2-digit',
                        month: 'short',
                        year: 'numeric',
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </span>
                  )}
                </div>
              </div>
            )}
          </Card>
        )}
      </div>
    </div>
  );
};
