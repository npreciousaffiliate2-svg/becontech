import React, { useState } from 'react';
import { Card, Button, Modal, useToast } from '@campusone/ui';
import { RefreshCw } from 'lucide-react';
import { useApp } from '../../context/AppContext.tsx';
import { supabase } from '../../lib/supabase.ts';

export const DemoSandboxResetCard: React.FC = () => {
  const { activeCollegeId, isSuperAdmin, session } = useApp();
  const { showToast } = useToast();
  const [isOpen, setIsOpen] = useState(false);
  const [isResetting, setIsResetting] = useState(false);

  // Strictly visible ONLY on the internal 'demo' sandbox portal for Super Admin
  if (activeCollegeId !== 'demo' || !(isSuperAdmin || session.activeRole === 'SADMIN')) {
    return null;
  }

  const handleConfirmReset = async () => {
    setIsResetting(true);
    try {
      const { data: sessData } = await supabase.auth.getSession();
      const token = sessData?.session?.access_token || '';
      const supabaseUrl = ((import.meta as any).env?.VITE_SUPABASE_URL || '').replace(/\/$/, '');
      const supabaseAnonKey = (import.meta as any).env?.VITE_SUPABASE_ANON_KEY || '';
      const res = await fetch(`${supabaseUrl}/functions/v1/tenant-integrations?action=reset-demo-sandbox`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(supabaseAnonKey ? { apikey: supabaseAnonKey } : {}),
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({ action: 'reset-demo-sandbox' }),
      });
      const payload = await res.json().catch(() => null);
      if (!res.ok || !payload?.success) {
        throw new Error(payload?.error?.message || 'Could not reset demo sandbox.');
      }
      try {
        Object.keys(localStorage).forEach((k) => {
          if (k.includes('_demo_') || k.includes(':demo:')) {
            localStorage.removeItem(k);
          }
        });
      } catch {}
      showToast({
        type: 'success',
        title: 'Demo Sandbox Reset',
        message: 'Fresh walkthrough data restored. Reloading portal...',
      });
      setIsOpen(false);
      window.setTimeout(() => window.location.reload(), 400);
    } catch (err: any) {
      showToast({
        type: 'danger',
        title: 'Reset Failed',
        message: err?.message || 'Unable to reset demo data right now.',
      });
    } finally {
      setIsResetting(false);
    }
  };

  return (
    <Card className="p-6 border border-emerald-200 bg-emerald-50/30 rounded-[4px] shadow-sm font-sans">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h3 className="text-sm font-bold text-slate-900">Sandbox Demo Data Reset</h3>
          <p className="text-xs text-slate-600 mt-1">
            Restore OneCampusOS Demo College back to its clean walkthrough dataset after live school demos. This only affects the demo portal and never touches any real school.
          </p>
        </div>
        <Button
          size="sm"
          className="bg-[#0F7640] hover:bg-[#093322] shrink-0"
          leftIcon={<RefreshCw className="w-3.5 h-3.5" />}
          onClick={() => setIsOpen(true)}
        >
          Reset Demo Data
        </Button>
      </div>

      <Modal
        isOpen={isOpen}
        onClose={() => !isResetting && setIsOpen(false)}
        title="Reset Sandbox Demo Data"
        description="Restore the demo portal back to its clean starting state."
        size="sm"
      >
        <div className="space-y-4 text-xs text-slate-600">
          <p className="leading-relaxed">
            This clears any test records created during walkthroughs inside <strong className="text-slate-900">OneCampusOS Demo College</strong> and restores the default campuses, departments, students, receipts, clinical postings, hostel rooms, and inventory items.
          </p>
          <p className="p-2.5 rounded-[4px] bg-slate-50 border border-slate-200 text-[11px] text-slate-600">
            Your demo login account stays active, and no real school data is ever affected.
          </p>
          <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-200">
            <Button variant="secondary" size="sm" disabled={isResetting} onClick={() => setIsOpen(false)}>
              Cancel
            </Button>
            <Button
              size="sm"
              className="bg-[#0F7640] hover:bg-[#093322]"
              isLoading={isResetting}
              leftIcon={<RefreshCw className="w-3.5 h-3.5" />}
              onClick={() => void handleConfirmReset()}
            >
              Confirm Reset
            </Button>
          </div>
        </div>
      </Modal>
    </Card>
  );
};
