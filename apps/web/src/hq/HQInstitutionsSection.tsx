import React, { useMemo, useState } from 'react';
import { Card, Button, Badge, Select, Table } from '@campusone/ui';
import { formatNaira, getInstitutionProfile } from '@campusone/contracts';
import {
  Building2,
  ExternalLink,
  Eye,
  Sliders,
  PauseCircle,
  CheckCircle2,
  LayoutGrid,
  List,
  Search,
  Trash2,
} from 'lucide-react';
import type { HQSchool, HQPlan, HQSubscription } from './hqApi.ts';
import { formatSubdomain } from './hqDomain.ts';

interface HQInstitutionsSectionProps {
  schools: HQSchool[];
  plans: HQPlan[];
  subscriptions: HQSubscription[];
  togglingId: string | null;
  canDelete?: boolean;
  getSchoolUrl: (s: HQSchool) => string;
  getSchoolLogo: (s: HQSchool) => string;
  onViewDrawer: (s: HQSchool) => void;
  onEditSchool: (s: HQSchool) => void;
  onToggleSchool: (s: HQSchool) => void;
  onDeleteSchool?: (s: HQSchool) => void;
}

export const HQInstitutionsSection: React.FC<HQInstitutionsSectionProps> = ({
  schools,
  plans,
  subscriptions,
  togglingId,
  canDelete,
  getSchoolUrl,
  getSchoolLogo,
  onViewDrawer,
  onEditSchool,
  onToggleSchool,
  onDeleteSchool,
}) => {
  const [viewMode, setViewMode] = useState<'table' | 'cards'>('table');
  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState('ALL');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [planFilter, setPlanFilter] = useState('ALL');
  const [gatewayFilter, setGatewayFilter] = useState('ALL');

  const filteredSchools = useMemo(() => {
    const q = search.trim().toLowerCase();
    return schools.filter((s) => {
      if (q) {
        const hay = `${s.institution_name} ${s.institution_acronym} ${s.college_id} ${s.custom_domain || ''} ${s.official_email || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      if (typeFilter !== 'ALL' && s.institution_type !== typeFilter) return false;
      if (statusFilter === 'ACTIVE' && s.is_active === false) return false;
      if (statusFilter === 'PAUSED' && s.is_active !== false) return false;
      if (planFilter !== 'ALL') {
        const sub = subscriptions.find((x) => x.college_id === s.college_id);
        if ((sub?.plan_id || 'NONE') !== planFilter) return false;
      }
      if (gatewayFilter === 'PAYSTACK' && !s.integrations_status?.paystack) return false;
      if (gatewayFilter === 'NONE' && s.integrations_status?.paystack) return false;
      return true;
    });
  }, [schools, search, typeFilter, statusFilter, planFilter, gatewayFilter, subscriptions]);

  const activeCount = schools.filter((s) => s.is_active !== false).length;
  const pausedCount = schools.length - activeCount;
  const totalFeeVolume = schools.reduce((sum, s) => sum + Number(s.revenue_kobo || 0), 0);
  const paystackReadyCount = schools.filter((s) => s.integrations_status?.paystack).length;

  return (
    <div className="space-y-6">
      {/* Top 4 KPI Summary Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <Card className="border border-slate-200 rounded-[4px] shadow-sm">
          <div className="space-y-1">
            <span className="text-[11px] font-semibold text-slate-500 uppercase tracking-wide">Total Institutions</span>
            <p className="text-2xl font-extrabold text-slate-900">{schools.length}</p>
            <span className="text-[11px] text-emerald-700 font-medium">{activeCount} active &bull; {pausedCount} paused</span>
          </div>
        </Card>
        <Card className="border border-slate-200 rounded-[4px] shadow-sm">
          <div className="space-y-1">
            <span className="text-[11px] font-semibold text-slate-500 uppercase tracking-wide">Total Students</span>
            <p className="text-2xl font-extrabold text-slate-900">
              {schools.reduce((sum, s) => sum + s.student_count, 0).toLocaleString()}
            </p>
            <span className="text-[11px] text-slate-500">Enrolled across all campuses</span>
          </div>
        </Card>
        <Card className="border border-slate-200 rounded-[4px] shadow-sm">
          <div className="space-y-1">
            <span className="text-[11px] font-semibold text-slate-500 uppercase tracking-wide">Combined Fee Volume</span>
            <p className="text-xl font-extrabold text-slate-900 truncate">{formatNaira(totalFeeVolume)}</p>
            <span className="text-[11px] text-slate-500">Verified school receipts</span>
          </div>
        </Card>
        <Card className="border border-slate-200 rounded-[4px] shadow-sm">
          <div className="space-y-1">
            <span className="text-[11px] font-semibold text-slate-500 uppercase tracking-wide">Payment Gateways</span>
            <p className="text-2xl font-extrabold text-slate-900">
              {paystackReadyCount} <span className="text-sm font-normal text-slate-400">/ {schools.length}</span>
            </p>
            <span className="text-[11px] text-slate-500">Schools with Paystack enabled</span>
          </div>
        </Card>
      </div>

      {/* Comprehensive Filter & View Mode Toolbar */}
      <Card className="border border-slate-200 rounded-[4px] shadow-sm">
        <div className="space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
            <div className="relative">
              <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search school, slug, domain..."
                className="w-full h-9 pl-8 pr-3 text-xs bg-white border border-slate-300 rounded-[4px] focus:outline-none focus:ring-1 focus:ring-[#0F7640]"
              />
            </div>
            <Select
              value={typeFilter}
              onChange={setTypeFilter}
              options={[
                { value: 'ALL', label: 'All Institution Types' },
                { value: 'HEALTH_COLLEGE', label: 'College of Health Technology' },
                { value: 'POLYTECHNIC', label: 'Polytechnic / Monotechnic' },
                { value: 'UNIVERSITY', label: 'University' },
                { value: 'SECONDARY_SCHOOL', label: 'Primary / Secondary School' },
              ]}
            />
            <Select
              value={statusFilter}
              onChange={setStatusFilter}
              options={[
                { value: 'ALL', label: 'All Statuses' },
                { value: 'ACTIVE', label: 'Active Only' },
                { value: 'PAUSED', label: 'Paused Only' },
              ]}
            />
            <Select
              value={planFilter}
              onChange={setPlanFilter}
              options={[
                { value: 'ALL', label: 'All Subscription Plans' },
                ...plans.map((p) => ({ value: p.id, label: p.name })),
              ]}
            />
            <Select
              value={gatewayFilter}
              onChange={setGatewayFilter}
              options={[
                { value: 'ALL', label: 'All Gateways' },
                { value: 'PAYSTACK', label: 'Paystack Enabled' },
                { value: 'NONE', label: 'No Gateway Yet' },
              ]}
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100">
            <span className="text-xs text-slate-500">
              Showing <strong className="text-slate-900">{filteredSchools.length}</strong> of {schools.length} institutions
            </span>
            <div className="flex items-center gap-2">
              {(search || typeFilter !== 'ALL' || statusFilter !== 'ALL' || planFilter !== 'ALL' || gatewayFilter !== 'ALL') && (
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => {
                    setSearch('');
                    setTypeFilter('ALL');
                    setStatusFilter('ALL');
                    setPlanFilter('ALL');
                    setGatewayFilter('ALL');
                  }}
                >
                  Reset Filters
                </Button>
              )}
              <Button
                size="sm"
                variant={viewMode === 'table' ? 'primary' : 'secondary'}
                className={viewMode === 'table' ? 'bg-[#0F7640] hover:bg-[#093322]' : ''}
                leftIcon={<List size={13} />}
                onClick={() => setViewMode('table')}
              >
                Table
              </Button>
              <Button
                size="sm"
                variant={viewMode === 'cards' ? 'primary' : 'secondary'}
                className={viewMode === 'cards' ? 'bg-[#0F7640] hover:bg-[#093322]' : ''}
                leftIcon={<LayoutGrid size={13} />}
                onClick={() => setViewMode('cards')}
              >
                Cards
              </Button>
            </div>
          </div>
        </div>
      </Card>

      {/* TABLE VIEW */}
      {viewMode === 'table' && (
        <Card className="border border-slate-200 rounded-[4px] shadow-sm overflow-hidden">
          <Table
            data={filteredSchools}
            keyExtractor={(s) => s.college_id}
            columns={[
              {
                key: 'institution_name',
                header: 'Institution',
                render: (s) => {
                  const logo = getSchoolLogo(s);
                  return (
                    <div className="flex items-center gap-3">
                      {logo ? (
                        <img
                          src={logo}
                          alt={s.institution_name}
                          className="w-9 h-9 rounded-[4px] object-contain bg-white border border-slate-200 p-0.5 shrink-0"
                        />
                      ) : (
                        <div
                          className="w-9 h-9 rounded-[4px] text-white text-[10px] font-bold flex items-center justify-center shrink-0"
                          style={{ backgroundColor: s.primary_color || '#0F7640' }}
                        >
                          {(s.institution_acronym || s.college_id).slice(0, 4).toUpperCase()}
                        </div>
                      )}
                      <div>
                        <p className="font-semibold text-slate-900">{s.institution_name}</p>
                        <p className="text-[11px] text-slate-500">
                          {s.custom_domain || formatSubdomain(s.subdomain)}
                        </p>
                      </div>
                    </div>
                  );
                },
              },
              {
                key: 'institution_type',
                header: 'Type & Plan',
                render: (s) => {
                  const sub = subscriptions.find((x) => x.college_id === s.college_id);
                  const plan = plans.find((p) => p.id === sub?.plan_id);
                  return (
                    <div className="space-y-1">
                      <Badge variant="primary" size="sm">{getInstitutionProfile(s.institution_type).label}</Badge>
                      {plan && <div className="text-[11px] text-slate-500">{plan.name}</div>}
                    </div>
                  );
                },
              },
              {
                key: 'student_count',
                header: 'Students / Logins',
                render: (s) => <span className="font-semibold text-slate-800">{s.student_count} / {s.user_count}</span>,
              },
              {
                key: 'revenue_kobo',
                header: 'Fee Volume',
                render: (s) => <span className="font-semibold text-slate-800">{formatNaira(s.revenue_kobo)}</span>,
              },
              {
                key: 'is_active',
                header: 'Status',
                render: (s) => (
                  <Badge variant={s.is_active !== false ? 'success' : 'warning'} size="sm">
                    {s.is_active !== false ? 'Active' : 'Paused'}
                  </Badge>
                ),
              },
              {
                key: 'actions',
                header: 'Actions',
                render: (s) => (
                  <div className="flex flex-wrap items-center gap-1.5">
                    <Button size="sm" variant="secondary" leftIcon={<Eye size={12} />} onClick={() => onViewDrawer(s)}>
                      Details
                    </Button>
                    <Button size="sm" variant="secondary" leftIcon={<Sliders size={12} />} onClick={() => onEditSchool(s)}>
                      Edit
                    </Button>
                    <Button
                      size="sm"
                      variant="secondary"
                      leftIcon={<ExternalLink size={12} />}
                      onClick={() => window.open(getSchoolUrl(s), '_blank', 'noopener,noreferrer')}
                    >
                      Open
                    </Button>
                    {s.college_id !== 'bethsaida' && (
                      <>
                        <Button
                          size="sm"
                          variant="secondary"
                          disabled={togglingId === s.college_id}
                          onClick={() => onToggleSchool(s)}
                        >
                          {s.is_active !== false ? 'Pause' : 'Activate'}
                        </Button>
                        {canDelete && onDeleteSchool && (
                          <Button
                            size="sm"
                            variant="danger"
                            leftIcon={<Trash2 size={12} />}
                            onClick={() => onDeleteSchool(s)}
                          >
                            Delete
                          </Button>
                        )}
                      </>
                    )}
                  </div>
                ),
              },
            ]}
          />
        </Card>
      )}

      {/* CARDS VIEW */}
      {viewMode === 'cards' && (
        filteredSchools.length === 0 ? (
          <Card className="border border-slate-200 rounded-[4px] shadow-sm">
            <div className="py-10 text-center space-y-2">
              <Building2 size={24} className="mx-auto text-slate-300" />
              <p className="text-xs font-semibold text-slate-700">No matching institutions</p>
              <p className="text-[11px] text-slate-500">Adjust your search or filters to view institutions.</p>
            </div>
          </Card>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
            {filteredSchools.map((s) => {
              const logo = getSchoolLogo(s);
              const sub = subscriptions.find((x) => x.college_id === s.college_id);
              const plan = plans.find((p) => p.id === sub?.plan_id);
              return (
                <Card key={s.college_id} className="border border-slate-200 rounded-[4px] shadow-sm">
                  <div className="space-y-4">
                    <div className="flex items-start gap-3">
                      {logo ? (
                        <img
                          src={logo}
                          alt={s.institution_name}
                          className="w-11 h-11 rounded-[4px] object-contain bg-white border border-slate-200 p-1 shrink-0"
                        />
                      ) : (
                        <div
                          className="w-11 h-11 rounded-[4px] text-white font-extrabold text-xs flex items-center justify-center shrink-0"
                          style={{ backgroundColor: s.primary_color || '#0F7640' }}
                        >
                          {(s.institution_acronym || s.college_id).slice(0, 4).toUpperCase()}
                        </div>
                      )}
                      <div className="min-w-0 flex-1 space-y-1.5">
                        <h3 className="text-sm font-bold text-slate-900 truncate">{s.institution_name}</h3>
                        <div className="flex flex-wrap items-center gap-1.5">
                          <Badge variant="primary" size="sm">{getInstitutionProfile(s.institution_type).label}</Badge>
                          <Badge variant={s.is_active !== false ? 'success' : 'warning'} size="sm">
                            {s.is_active !== false ? 'ACTIVE' : 'PAUSED'}
                          </Badge>
                          {plan && <Badge variant="neutral" size="sm">{plan.name}</Badge>}
                        </div>
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-3 p-3.5 bg-slate-50 border border-slate-200/80 rounded-[4px] text-xs">
                      <div>
                        <span className="text-[11px] text-slate-500 block">Students / Logins</span>
                        <span className="font-bold text-slate-900 mt-0.5 block">{s.student_count} &bull; {s.user_count}</span>
                      </div>
                      <div>
                        <span className="text-[11px] text-slate-500 block">Fee Volume</span>
                        <span className="font-bold text-slate-900 mt-0.5 block">{formatNaira(s.revenue_kobo)}</span>
                      </div>
                      <div className="col-span-2 pt-2 border-t border-slate-200/70 flex items-center justify-between text-[11px] text-slate-500">
                        <span className="truncate">{s.custom_domain || formatSubdomain(s.subdomain)}</span>
                        <span className="shrink-0 font-medium text-slate-600">
                          {s.integrations_status?.paystack ? 'Paystack Active' : 'No Gateway'}
                        </span>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                      <div className="flex items-center gap-2">
                        <Button size="sm" variant="secondary" leftIcon={<Eye size={12} />} onClick={() => onViewDrawer(s)}>
                          Details
                        </Button>
                        <Button
                          size="sm"
                          variant="secondary"
                          leftIcon={<ExternalLink size={12} />}
                          onClick={() => window.open(getSchoolUrl(s), '_blank', 'noopener,noreferrer')}
                        >
                          Open
                        </Button>
                      </div>
                      {s.college_id !== 'bethsaida' && (
                        <div className="flex items-center gap-1.5">
                          <Button
                            size="sm"
                            variant="secondary"
                            disabled={togglingId === s.college_id}
                            leftIcon={s.is_active !== false ? <PauseCircle size={12} /> : <CheckCircle2 size={12} />}
                            onClick={() => onToggleSchool(s)}
                          >
                            {s.is_active !== false ? 'Pause' : 'Activate'}
                          </Button>
                          {canDelete && onDeleteSchool && (
                            <Button
                              size="sm"
                              variant="danger"
                              leftIcon={<Trash2 size={12} />}
                              onClick={() => onDeleteSchool(s)}
                            >
                              Delete
                            </Button>
                          )}
                        </div>
                      )}
                    </div>
                  </div>
                </Card>
              );
            })}
          </div>
        )
      )}
    </div>
  );
};
