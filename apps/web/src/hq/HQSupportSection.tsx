import React from 'react';
import { Card, Badge } from '@campusone/ui';
import type { HQSnapshot } from './hqApi.ts';

interface HQSupportSectionProps {
  tickets: HQSnapshot['tickets'];
}

export const HQSupportSection: React.FC<HQSupportSectionProps> = ({ tickets }) => {
  return (
    <Card className="border border-slate-200 rounded-[4px] shadow-sm overflow-hidden">
      {tickets.length === 0 ? (
        <div className="p-8 text-center text-xs text-slate-500">
          No support tickets recorded across onboarded institutions yet.
        </div>
      ) : (
        <div className="divide-y divide-slate-100">
          {tickets.map((tk) => (
            <div key={tk.id} className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-1.5">
                  <Badge variant="neutral" size="sm">{(tk.college_id || 'bethsaida').toUpperCase()}</Badge>
                  <Badge
                    variant={
                      tk.status === 'RESOLVED' || tk.status === 'CLOSED'
                        ? 'success'
                        : tk.priority === 'URGENT' || tk.priority === 'HIGH'
                        ? 'danger'
                        : 'warning'
                    }
                    size="sm"
                  >
                    {tk.status}
                  </Badge>
                  <span className="text-xs font-semibold text-slate-900">{tk.subject}</span>
                </div>
                <p className="text-[11px] text-slate-500">
                  {tk.ticket_number} &bull; {tk.user_name} ({tk.user_role})
                </p>
              </div>
            </div>
          ))}
        </div>
      )}
    </Card>
  );
};
