import React, { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Building2, ChevronDown, Check, Plus, ShieldCheck } from 'lucide-react';
import { getInstitutionProfile } from '@campusone/contracts';
import { useApp } from '../../context/AppContext.tsx';
import { supabase } from '../../lib/supabase.ts';

interface SwitcherTenant {
  college_id: string;
  institution_name: string;
  institution_acronym: string;
  institution_type: string;
  primary_color: string;
  is_active: boolean;
  student_count?: number;
  open_ticket_count?: number;
}

/**
 * Strictly CampusOne Platform Owner (SADMIN-only) School Switcher.
 * Returns null immediately for all school-level users (PROVOST, REG, BURSAR, HOD, LECT, STU, SPON)
 * so client institutions never see or query the multi-tenant control plane.
 */
export const PlatformTenantSwitcher: React.FC = () => {
  const { isSuperAdmin, activeCollegeId, schoolProfile, switchTenant } = useApp();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const [tenants, setTenants] = useState<SwitcherTenant[]>([]);
  const [loading, setLoading] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!isSuperAdmin) return;
    const onOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', onOutside);
    return () => document.removeEventListener('mousedown', onOutside);
  }, [isSuperAdmin]);

  useEffect(() => {
    if (!isSuperAdmin || !open) return;
    let cancelled = false;
    setLoading(true);
    supabase.auth
      .getSession()
      .then(async ({ data }) => {
        const token = data?.session?.access_token;
        if (!token) return;
        const res = await fetch('/api/admin/tenants', {
          headers: { Authorization: `Bearer ${token}`, Accept: 'application/json' },
        });
        const ct = res.headers.get('content-type') || '';
        if (ct.includes('application/json')) {
          const json = await res.json();
          if (!cancelled && res.ok && json?.success && Array.isArray(json.data)) {
            setTenants(json.data);
            return;
          }
        }
        // Fallback direct SADMIN Supabase read (works in local Vite dev too)
        const { data: rows } = await supabase
          .from('tenant_settings')
          .select('college_id,institution_name,institution_acronym,institution_type,primary_color,is_active')
          .order('updated_at', { ascending: false });
        if (!cancelled && Array.isArray(rows)) {
          setTenants(rows as SwitcherTenant[]);
        }
      })
      .catch(() => undefined)
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [isSuperAdmin, open]);

  if (!isSuperAdmin) return null;

  const isViewingClient = activeCollegeId !== 'bethsaida';

  return (
    <div className="relative" ref={containerRef}>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-[4px] border text-xs font-semibold transition-colors cursor-pointer ${
          isViewingClient
            ? 'bg-amber-50 border-amber-300 text-amber-900 hover:bg-amber-100'
            : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100'
        }`}
        title="CampusOne Platform Control — Switch Active School"
      >
        <ShieldCheck className="w-3.5 h-3.5 text-[#0F7640] shrink-0" />
        <span className="hidden md:inline max-w-[130px] truncate">
          {isViewingClient
            ? `Support: ${schoolProfile.institutionAcronym || activeCollegeId.toUpperCase()}`
            : schoolProfile.institutionAcronym || 'BCHT'}
        </span>
        <ChevronDown className={`w-3.5 h-3.5 text-slate-400 transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>

      {open && (
        <div className="absolute right-0 mt-2 w-80 max-w-[calc(100vw-1rem)] rounded-[4px] border border-slate-200 bg-white shadow-md z-50 overflow-hidden">
          <div className="px-3 py-2.5 border-b border-slate-100 bg-slate-50 flex items-center justify-between">
            <div className="flex items-center gap-1.5">
              <Building2 className="w-3.5 h-3.5 text-[#0F7640]" />
              <span className="text-xs font-bold text-slate-900">CampusOne Platform Switcher</span>
            </div>
            <span className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">
              Vendor Only
            </span>
          </div>

          <div className="max-h-72 overflow-y-auto divide-y divide-slate-100">
            {loading && tenants.length === 0 ? (
              <div className="p-3 space-y-2">
                <div className="h-10 rounded-[4px] bg-slate-100 animate-pulse" />
                <div className="h-10 rounded-[4px] bg-slate-100 animate-pulse" />
              </div>
            ) : tenants.length === 0 ? (
              <div className="p-4 text-center text-xs text-slate-500">
                No onboarded schools found.
              </div>
            ) : (
              tenants.map((t) => {
                const isActive = t.college_id === activeCollegeId;
                const prof = getInstitutionProfile(t.institution_type);
                return (
                  <button
                    key={t.college_id}
                    type="button"
                    onClick={() => {
                      switchTenant(t.college_id);
                      setOpen(false);
                    }}
                    className={`w-full text-left px-3 py-2.5 flex items-center justify-between gap-2 transition-colors cursor-pointer ${
                      isActive ? 'bg-emerald-50/70' : 'hover:bg-slate-50'
                    }`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span
                        className="w-7 h-7 rounded-[4px] flex items-center justify-center text-[10px] font-bold text-white shrink-0"
                        style={{ backgroundColor: t.primary_color || '#0F7640' }}
                      >
                        {(t.institution_acronym || t.college_id).slice(0, 4).toUpperCase()}
                      </span>
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-slate-900 truncate">{t.institution_name}</p>
                        <p className="text-[10px] text-slate-500 truncate">
                          {prof.label} • {t.student_count ?? 0} students
                          {t.open_ticket_count ? ` • ${t.open_ticket_count} open tickets` : ''}
                        </p>
                      </div>
                    </div>
                    {isActive && <Check className="w-4 h-4 text-[#0F7640] shrink-0" />}
                  </button>
                );
              })
            )}
          </div>

          <div className="p-2 border-t border-slate-100 bg-slate-50 flex flex-col gap-1.5">
            <button
              type="button"
              onClick={() => {
                setOpen(false);
                navigate('/hq');
              }}
              className="w-full flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-[4px] bg-slate-900 hover:bg-slate-800 text-xs font-semibold text-white transition-colors cursor-pointer"
            >
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />
              <span>Return to CampusOne HQ</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setOpen(false);
                navigate('/settings/schools');
              }}
              className="w-full flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-[4px] bg-white border border-slate-200 hover:bg-slate-100 text-xs font-semibold text-slate-800 transition-colors cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5 text-[#0F7640]" />
              <span>Onboard New School</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
