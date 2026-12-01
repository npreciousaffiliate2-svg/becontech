import React, { useEffect, useState } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import { Card, Button, Badge } from '@campusone/ui';
import {
  ShieldCheck,
  LogOut,
  LifeBuoy,
  ArrowRight,
  Building2,
  RefreshCw,
} from 'lucide-react';
import { useApp } from '../context/AppContext.tsx';
import { supabase } from '../lib/supabase.ts';
import { SchoolTenantsTab } from '../components/admin/SchoolTenantsTab.tsx';

interface CrossSchoolTicket {
  id: string;
  ticket_number: string;
  college_id: string;
  user_name: string;
  user_role: string;
  subject: string;
  priority: string;
  status: string;
  created_at: string;
}

/**
 * CampusOne HQ — Vendor-Only Platform Owner Control Plane (/hq)
 * Strictly restricted to authenticatedRole === 'SADMIN'.
 * Any client school user (PROVOST, REG, BURSAR, HOD, LECT, STU, SPON) is immediately redirected to '/'.
 */
export const PlatformHQView: React.FC = () => {
  const { authReady, isAuthenticated, isSuperAdmin, persona, signOut, switchTenant } = useApp();
  const navigate = useNavigate();

  const [recentTickets, setRecentTickets] = useState<CrossSchoolTicket[]>([]);
  const [ticketsLoading, setTicketsLoading] = useState(true);

  useEffect(() => {
    document.title = 'CampusOne HQ — Platform Owner Console';
  }, []);

  const loadCrossSchoolTickets = async () => {
    setTicketsLoading(true);
    try {
      const { data } = await supabase
        .from('support_tickets')
        .select('id, ticket_number, college_id, user_name, user_role, subject, priority, status, created_at')
        .order('created_at', { ascending: false })
        .limit(8);
      if (Array.isArray(data)) {
        setRecentTickets(data as CrossSchoolTicket[]);
      }
    } catch {
      // Non-blocking
    } finally {
      setTicketsLoading(false);
    }
  };

  useEffect(() => {
    if (isAuthenticated && isSuperAdmin) {
      void loadCrossSchoolTickets();
    }
  }, [isAuthenticated, isSuperAdmin]);

  if (!authReady) {
    return (
      <div className="min-h-screen bg-slate-50 p-6 font-sans">
        <div className="max-w-6xl mx-auto space-y-4">
          <div className="h-14 rounded-[4px] bg-slate-200 animate-pulse" />
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            {[1, 2, 3, 4].map((i) => (
              <div key={i} className="h-24 rounded-[4px] bg-slate-200 animate-pulse" />
            ))}
          </div>
          <div className="h-64 rounded-[4px] bg-slate-200 animate-pulse" />
        </div>
      </div>
    );
  }

  if (!isAuthenticated) {
    return <Navigate to="/login" replace />;
  }

  if (!isSuperAdmin) {
    return <Navigate to="/" replace />;
  }

  const handleEnterSchool = (collegeId: string, destination = '/') => {
    switchTenant(collegeId);
    navigate(destination);
  };

  const handleSignOut = () => {
    signOut().finally(() => navigate('/login'));
  };

  return (
    <div className="min-h-screen bg-slate-50 font-sans text-slate-900 flex flex-col">
      {/* Executive Neutral Vendor Topbar (Distinct from any school's branding) */}
      <header className="bg-slate-900 text-white border-b border-slate-800 sticky top-0 z-30">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-[4px] bg-[#0F7640] flex items-center justify-center shrink-0">
              <ShieldCheck className="w-5 h-5 text-white" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <span className="text-sm font-extrabold tracking-wide uppercase text-white">
                  CampusOne HQ
                </span>
                <span className="px-1.5 py-0.5 rounded-[4px] bg-white/10 text-[10px] font-semibold text-emerald-300 uppercase">
                  Platform Owner
                </span>
              </div>
              <p className="text-[11px] text-slate-400 truncate">
                Multi-Institution SaaS Control Plane — Checker Web Services
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <div className="hidden sm:block text-right">
              <p className="text-xs font-semibold text-white leading-tight">{persona.fullName}</p>
              <p className="text-[11px] text-slate-400 leading-tight">{persona.email}</p>
            </div>
            <Button
              variant="secondary"
              size="sm"
              onClick={handleSignOut}
              className="bg-slate-800 border-slate-700 text-slate-200 hover:bg-slate-700 hover:text-white"
            >
              <LogOut size={14} />
              <span>Sign Out</span>
            </Button>
          </div>
        </div>
      </header>

      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 py-6 space-y-6">
        {/* Global Platform Schools & Onboarding Control */}
        <SchoolTenantsTab
          onEnterSchool={(cid) => handleEnterSchool(cid, '/')}
        />

        {/* Cross-School Support Queue */}
        <Card className="p-4 sm:p-5 border border-slate-200 rounded-[4px] shadow-sm space-y-4">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <LifeBuoy className="w-4 h-4 text-[#0F7640]" />
              <div>
                <h3 className="text-sm font-bold text-slate-900">Cross-School Support Queue</h3>
                <p className="text-xs text-slate-500">
                  Latest support tickets across all onboarded institutions. Jump directly into any school to resolve.
                </p>
              </div>
            </div>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => void loadCrossSchoolTickets()}
              disabled={ticketsLoading}
            >
              <RefreshCw size={13} className={ticketsLoading ? 'animate-spin' : ''} />
              <span>Refresh</span>
            </Button>
          </div>

          {ticketsLoading ? (
            <div className="space-y-2">
              {[1, 2, 3].map((i) => (
                <div key={i} className="h-12 rounded-[4px] bg-slate-100 animate-pulse" />
              ))}
            </div>
          ) : recentTickets.length === 0 ? (
            <div className="p-6 text-center text-xs text-slate-500 bg-slate-50 rounded-[4px] border border-slate-200">
              No support tickets recorded across onboarded institutions yet.
            </div>
          ) : (
            <div className="divide-y divide-slate-100 border border-slate-200 rounded-[4px] overflow-hidden">
              {recentTickets.map((tk) => (
                <div
                  key={tk.id}
                  className="p-3 bg-white hover:bg-slate-50 flex flex-col sm:flex-row sm:items-center justify-between gap-2 transition-colors"
                >
                  <div className="min-w-0 space-y-0.5">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-[4px] bg-slate-100 text-slate-700 text-[10px] font-bold uppercase">
                        <Building2 size={10} />
                        {tk.college_id || 'bethsaida'}
                      </span>
                      <Badge
                        variant={
                          tk.status === 'RESOLVED' || tk.status === 'CLOSED'
                            ? 'success'
                            : tk.priority === 'URGENT' || tk.priority === 'HIGH'
                            ? 'danger'
                            : 'warning'
                        }
                      >
                        {tk.status}
                      </Badge>
                      <span className="text-xs font-semibold text-slate-900 truncate">{tk.subject}</span>
                    </div>
                    <p className="text-[11px] text-slate-500">
                      {tk.ticket_number} • {tk.user_name} ({tk.user_role})
                    </p>
                  </div>
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => handleEnterSchool(tk.college_id || 'bethsaida', '/support')}
                    className="shrink-0"
                  >
                    <span>Open in School</span>
                    <ArrowRight size={13} />
                  </Button>
                </div>
              ))}
            </div>
          )}
        </Card>
      </main>
    </div>
  );
};
