import React, { useMemo, useState } from 'react';
import { Card, Button, Badge, Input, Select, Modal, Table, Tabs, useToast } from '@campusone/ui';
import {
  Megaphone,
  Plus,
  LayoutGrid,
  List,
  Search,
  Globe,
  AlertTriangle,
  Radio,
} from 'lucide-react';
import {
  createAnnouncement,
  toggleAnnouncement,
  type HQSchool,
  type HQAnnouncement,
} from './hqApi.ts';

interface HQAnnouncementsSectionProps {
  schools: HQSchool[];
  announcements: HQAnnouncement[];
  onRefresh: () => Promise<void>;
}

export const HQAnnouncementsSection: React.FC<HQAnnouncementsSectionProps> = ({
  schools,
  announcements,
  onRefresh,
}) => {
  const { showToast } = useToast();
  const [statusTab, setStatusTab] = useState<'ALL' | 'LIVE' | 'ARCHIVED'>('ALL');
  const [viewMode, setViewMode] = useState<'table' | 'cards'>('table');
  const [search, setSearch] = useState('');
  const [severityFilter, setSeverityFilter] = useState('ALL');
  const [audienceFilter, setAudienceFilter] = useState('ALL');

  const [showModal, setShowModal] = useState(false);
  const [saving, setSaving] = useState(false);
  const [togglingId, setTogglingId] = useState<string | null>(null);
  const [form, setForm] = useState({
    title: '',
    body: '',
    severity: 'INFO' as 'INFO' | 'RELEASE' | 'MAINTENANCE' | 'BILLING',
    targetCollegeId: 'ALL',
    expiresAt: '',
  });

  const kpis = useMemo(() => {
    const live = announcements.filter((a) => a.is_active).length;
    const archived = announcements.length - live;
    const platformWide = announcements.filter((a) => !a.target_college_id).length;
    const critical = announcements.filter(
      (a) => a.is_active && (a.severity === 'MAINTENANCE' || a.severity === 'BILLING')
    ).length;
    return { total: announcements.length, live, archived, platformWide, critical };
  }, [announcements]);

  const audienceOptions = useMemo(
    () => [
      { value: 'ALL', label: 'All Audiences' },
      { value: 'PLATFORM_WIDE', label: 'All Institutions (Global)' },
      ...schools.map((s) => ({ value: s.college_id, label: s.institution_name })),
    ],
    [schools]
  );

  const filteredAnnouncements = useMemo(() => {
    const q = search.trim().toLowerCase();
    return announcements.filter((a) => {
      if (statusTab === 'LIVE' && !a.is_active) return false;
      if (statusTab === 'ARCHIVED' && a.is_active) return false;
      if (severityFilter !== 'ALL' && a.severity !== severityFilter) return false;
      if (audienceFilter === 'PLATFORM_WIDE' && Boolean(a.target_college_id)) return false;
      if (
        audienceFilter !== 'ALL' &&
        audienceFilter !== 'PLATFORM_WIDE' &&
        a.target_college_id !== audienceFilter
      ) {
        return false;
      }
      if (!q) return true;
      return (
        a.title.toLowerCase().includes(q) ||
        a.body.toLowerCase().includes(q) ||
        a.severity.toLowerCase().includes(q)
      );
    });
  }, [announcements, statusTab, severityFilter, audienceFilter, search]);

  const handlePublish = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await createAnnouncement({
        title: form.title,
        body: form.body,
        severity: form.severity,
        targetCollegeId: form.targetCollegeId,
        expiresAt: form.expiresAt || undefined,
      });
      showToast({
        type: 'success',
        title: 'Announcement Published',
        message: 'Notice is now visible to targeted school admins.',
      });
      setShowModal(false);
      setForm({ title: '', body: '', severity: 'INFO', targetCollegeId: 'ALL', expiresAt: '' });
      await onRefresh();
    } catch (err: any) {
      showToast({
        type: 'danger',
        title: 'Publish Failed',
        message: err?.message || 'Could not publish announcement.',
      });
    } finally {
      setSaving(false);
    }
  };

  const handleToggle = async (ann: HQAnnouncement) => {
    setTogglingId(ann.id);
    try {
      await toggleAnnouncement(ann.id, !ann.is_active);
      await onRefresh();
    } catch (err: any) {
      showToast({
        type: 'danger',
        title: 'Update Failed',
        message: err?.message || 'Could not update announcement.',
      });
    } finally {
      setTogglingId(null);
    }
  };

  const getAudienceLabel = (targetId?: string | null) => {
    if (!targetId) return 'All Institutions';
    return schools.find((s) => s.college_id === targetId)?.institution_name || targetId;
  };

  return (
    <div className="space-y-6">
      {/* Live KPI Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <Card className="p-5 border border-slate-200 rounded-[4px] shadow-sm">
          <div className="flex items-start justify-between">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                Total Broadcasts
              </p>
              <p className="text-2xl font-extrabold text-slate-900 mt-1">{kpis.total}</p>
              <p className="text-[11px] text-slate-500 mt-1">All recorded HQ notices</p>
            </div>
            <div className="w-9 h-9 rounded-[4px] bg-slate-100 text-slate-700 flex items-center justify-center">
              <Megaphone size={18} />
            </div>
          </div>
        </Card>

        <Card className="p-5 border border-slate-200 rounded-[4px] shadow-sm">
          <div className="flex items-start justify-between">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                Live Banners
              </p>
              <p className="text-2xl font-extrabold text-slate-900 mt-1">{kpis.live}</p>
              <p className="text-[11px] text-emerald-700 font-medium mt-1">Visible in school dashboards</p>
            </div>
            <div className="w-9 h-9 rounded-[4px] bg-emerald-50 text-[#0F7640] flex items-center justify-center">
              <Radio size={18} />
            </div>
          </div>
        </Card>

        <Card className="p-5 border border-slate-200 rounded-[4px] shadow-sm">
          <div className="flex items-start justify-between">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                Platform-Wide Notices
              </p>
              <p className="text-2xl font-extrabold text-slate-900 mt-1">{kpis.platformWide}</p>
              <p className="text-[11px] text-slate-500 mt-1">Sent to all {schools.length} schools</p>
            </div>
            <div className="w-9 h-9 rounded-[4px] bg-blue-50 text-blue-700 flex items-center justify-center">
              <Globe size={18} />
            </div>
          </div>
        </Card>

        <Card className="p-5 border border-slate-200 rounded-[4px] shadow-sm">
          <div className="flex items-start justify-between">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                Maintenance &amp; Billing
              </p>
              <p className="text-2xl font-extrabold text-slate-900 mt-1">{kpis.critical}</p>
              <p className="text-[11px] text-amber-700 font-medium mt-1">Active priority alerts</p>
            </div>
            <div className="w-9 h-9 rounded-[4px] bg-amber-50 text-amber-600 flex items-center justify-center">
              <AlertTriangle size={18} />
            </div>
          </div>
        </Card>
      </div>

      {/* Segmented Toggle Tabs + View Mode + New Broadcast CTA */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <Tabs
          tabs={[
            { id: 'ALL', label: `All Broadcasts (${kpis.total})` },
            { id: 'LIVE', label: `Live (${kpis.live})` },
            { id: 'ARCHIVED', label: `Archived (${kpis.archived})` },
          ]}
          activeTab={statusTab}
          onChange={(id) => setStatusTab(id as 'ALL' | 'LIVE' | 'ARCHIVED')}
        />

        <div className="flex items-center gap-2.5 self-start sm:self-auto">
          <div className="inline-flex items-center p-1 bg-slate-100 rounded-[4px] border border-slate-200">
            <button
              type="button"
              onClick={() => setViewMode('table')}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-semibold rounded-[4px] transition-colors cursor-pointer ${
                viewMode === 'table' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500 hover:text-slate-800'
              }`}
            >
              <List size={13} />
              <span>Table</span>
            </button>
            <button
              type="button"
              onClick={() => setViewMode('cards')}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-semibold rounded-[4px] transition-colors cursor-pointer ${
                viewMode === 'cards' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500 hover:text-slate-800'
              }`}
            >
              <LayoutGrid size={13} />
              <span>Cards</span>
            </button>
          </div>

          <Button
            size="sm"
            variant="primary"
            className="bg-[#0F7640] hover:bg-[#093322]"
            leftIcon={<Plus size={13} />}
            onClick={() => setShowModal(true)}
          >
            New Broadcast
          </Button>
        </div>
      </div>

      {/* Table or Cards View */}
      {viewMode === 'table' ? (
        <Card className="border border-slate-200 rounded-[4px] shadow-sm overflow-hidden">
          <Table
            data={filteredAnnouncements}
            keyExtractor={(a) => a.id}
            searchValue={search}
            onSearchChange={setSearch}
            searchPlaceholder="Search broadcast title or message..."
            toolbarFilters={
              <div className="flex flex-wrap items-center gap-2">
                <div className="w-44">
                  <Select
                    value={severityFilter}
                    onChange={setSeverityFilter}
                    options={[
                      { value: 'ALL', label: 'All Categories' },
                      { value: 'INFO', label: 'General Notice' },
                      { value: 'RELEASE', label: 'Feature Release' },
                      { value: 'MAINTENANCE', label: 'Maintenance' },
                      { value: 'BILLING', label: 'Billing Reminder' },
                    ]}
                  />
                </div>
                <div className="w-48">
                  <Select value={audienceFilter} onChange={setAudienceFilter} options={audienceOptions} />
                </div>
              </div>
            }
            columns={[
              {
                key: 'title',
                header: 'Announcement',
                render: (a) => (
                  <div className="max-w-md">
                    <span className="font-semibold text-slate-900 block">{a.title}</span>
                    <span className="text-[11px] text-slate-500 line-clamp-2">{a.body}</span>
                  </div>
                ),
              },
              {
                key: 'target_college_id',
                header: 'Audience',
                render: (a) => (
                  <Badge variant={!a.target_college_id ? 'primary' : 'neutral'} size="sm">
                    {getAudienceLabel(a.target_college_id)}
                  </Badge>
                ),
              },
              {
                key: 'severity',
                header: 'Category',
                render: (a) => (
                  <Badge
                    variant={
                      a.severity === 'MAINTENANCE' || a.severity === 'BILLING'
                        ? 'warning'
                        : a.severity === 'RELEASE'
                        ? 'success'
                        : 'neutral'
                    }
                    size="sm"
                  >
                    {a.severity}
                  </Badge>
                ),
              },
              {
                key: 'is_active',
                header: 'Status',
                render: (a) => (
                  <Badge variant={a.is_active ? 'success' : 'neutral'} size="sm">
                    {a.is_active ? 'Live' : 'Archived'}
                  </Badge>
                ),
              },
              {
                key: 'created_at',
                header: 'Published',
                render: (a) => <span className="text-xs text-slate-500">{a.created_at.slice(0, 10)}</span>,
              },
              {
                key: 'actions',
                header: 'Action',
                render: (a) => (
                  <Button
                    size="sm"
                    variant="secondary"
                    isLoading={togglingId === a.id}
                    onClick={() => void handleToggle(a)}
                  >
                    {a.is_active ? 'Archive' : 'Reactivate'}
                  </Button>
                ),
              },
            ]}
          />
        </Card>
      ) : (
        <div className="space-y-4">
          <Card className="p-4 border border-slate-200 rounded-[4px] shadow-sm">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2">
                <div className="w-full sm:w-44">
                  <Select
                    value={severityFilter}
                    onChange={setSeverityFilter}
                    options={[
                      { value: 'ALL', label: 'All Categories' },
                      { value: 'INFO', label: 'General Notice' },
                      { value: 'RELEASE', label: 'Feature Release' },
                      { value: 'MAINTENANCE', label: 'Maintenance' },
                      { value: 'BILLING', label: 'Billing Reminder' },
                    ]}
                  />
                </div>
                <div className="w-full sm:w-48">
                  <Select value={audienceFilter} onChange={setAudienceFilter} options={audienceOptions} />
                </div>
              </div>
              <div className="relative w-full sm:w-64">
                <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search broadcast title or message..."
                  className="w-full h-9 pl-9 pr-3 text-xs bg-white border border-slate-300 rounded-[4px] focus:outline-none focus:ring-1 focus:ring-[#0F7640]"
                />
              </div>
            </div>
          </Card>

          {filteredAnnouncements.length === 0 ? (
            <Card className="p-10 text-center border border-slate-200 rounded-[4px] shadow-sm text-xs text-slate-500">
              No broadcasts found matching your filters.
            </Card>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
              {filteredAnnouncements.map((a) => (
                <Card key={a.id} className="p-5 border border-slate-200 rounded-[4px] shadow-sm">
                  <div className="space-y-4">
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <Badge
                          variant={
                            a.severity === 'MAINTENANCE' || a.severity === 'BILLING'
                              ? 'warning'
                              : a.severity === 'RELEASE'
                              ? 'success'
                              : 'neutral'
                          }
                          size="sm"
                        >
                          {a.severity}
                        </Badge>
                        <Badge variant={a.is_active ? 'success' : 'neutral'} size="sm">
                          {a.is_active ? 'Live' : 'Archived'}
                        </Badge>
                      </div>
                      <span className="text-[11px] text-slate-400 shrink-0">{a.created_at.slice(0, 10)}</span>
                    </div>

                    <div className="space-y-1.5">
                      <h3 className="text-sm font-bold text-slate-900">{a.title}</h3>
                      <p className="text-xs text-slate-600 leading-relaxed line-clamp-3">{a.body}</p>
                    </div>

                    <div className="flex items-center justify-between gap-2 pt-3 border-t border-slate-100">
                      <Badge variant={!a.target_college_id ? 'primary' : 'neutral'} size="sm">
                        {getAudienceLabel(a.target_college_id)}
                      </Badge>
                      <Button
                        size="sm"
                        variant="secondary"
                        isLoading={togglingId === a.id}
                        onClick={() => void handleToggle(a)}
                      >
                        {a.is_active ? 'Archive' : 'Reactivate'}
                      </Button>
                    </div>
                  </div>
                </Card>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Composer Modal with Live Banner Preview */}
      <Modal
        isOpen={showModal}
        onClose={() => setShowModal(false)}
        title="Publish Platform Broadcast"
        size="md"
      >
        <form onSubmit={handlePublish} className="space-y-4">
          <Input
            label="Title"
            placeholder="e.g., New Dynamic Fee Catalog Available"
            value={form.title}
            onChange={(e) => setForm({ ...form, title: e.target.value })}
            required
          />
          <div className="space-y-1">
            <label className="text-xs font-semibold text-slate-700 block">Message</label>
            <textarea
              rows={4}
              required
              value={form.body}
              onChange={(e) => setForm({ ...form, body: e.target.value })}
              placeholder="Write the message to display inside targeted School Admin dashboards..."
              className="w-full p-2.5 text-xs bg-white border border-slate-300 rounded-[4px] focus:outline-none focus:ring-1 focus:ring-[#0F7640]"
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Select
              label="Target Audience"
              value={form.targetCollegeId}
              onChange={(v) => setForm({ ...form, targetCollegeId: v })}
              options={[
                { value: 'ALL', label: 'All Institutions' },
                ...schools.map((s) => ({ value: s.college_id, label: s.institution_name })),
              ]}
            />
            <Select
              label="Category"
              value={form.severity}
              onChange={(v) => setForm({ ...form, severity: v as any })}
              options={[
                { value: 'INFO', label: 'General Notice' },
                { value: 'RELEASE', label: 'Feature Release' },
                { value: 'MAINTENANCE', label: 'Maintenance Window' },
                { value: 'BILLING', label: 'Billing Reminder' },
              ]}
            />
          </div>
          <Input
            label="Auto-Expire Date (Optional)"
            type="date"
            value={form.expiresAt}
            onChange={(e) => setForm({ ...form, expiresAt: e.target.value })}
          />

          {/* Live School Admin Banner Preview */}
          {(form.title.trim() || form.body.trim()) && (
            <div className="space-y-1.5">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                School Admin Dashboard Preview
              </span>
              <div
                className={`p-3 rounded-[4px] border text-xs flex items-start gap-2.5 ${
                  form.severity === 'MAINTENANCE' || form.severity === 'BILLING'
                    ? 'bg-amber-50 border-amber-200 text-amber-900'
                    : form.severity === 'RELEASE'
                    ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                    : 'bg-blue-50 border-blue-200 text-blue-900'
                }`}
              >
                <Megaphone size={14} className="shrink-0 mt-0.5" />
                <div className="min-w-0">
                  <span className="font-bold">{form.title || 'Announcement Title'}</span>
                  {form.body && <span className="ml-1.5 opacity-90">{form.body}</span>}
                </div>
              </div>
            </div>
          )}

          <div className="flex justify-end gap-2 pt-3 border-t border-slate-200">
            <Button type="button" variant="secondary" size="sm" onClick={() => setShowModal(false)}>
              Cancel
            </Button>
            <Button
              type="submit"
              size="sm"
              className="bg-[#0F7640] hover:bg-[#093322]"
              leftIcon={<Megaphone size={13} />}
              isLoading={saving}
            >
              Publish
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
