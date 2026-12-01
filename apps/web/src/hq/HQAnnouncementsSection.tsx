import React, { useState } from 'react';
import { Card, Button, Badge, Input, Select, Modal, Table, useToast } from '@campusone/ui';
import { Megaphone, Plus } from 'lucide-react';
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
      showToast({ type: 'success', title: 'Announcement Published', message: 'Notice is now visible to targeted school admins.' });
      setShowModal(false);
      setForm({ title: '', body: '', severity: 'INFO', targetCollegeId: 'ALL', expiresAt: '' });
      await onRefresh();
    } catch (err: any) {
      showToast({ type: 'danger', title: 'Publish Failed', message: err?.message || 'Could not publish announcement.' });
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
      showToast({ type: 'danger', title: 'Update Failed', message: err?.message || 'Could not update announcement.' });
    } finally {
      setTogglingId(null);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-sm font-bold text-slate-900">Platform Broadcasts (HQ to Schools)</h2>
          <p className="text-xs text-slate-500">
            Send release notes, maintenance schedules, or billing notices to all institutions or a specific school.
          </p>
        </div>
        <Button
          size="sm"
          className="bg-[#0F7640] hover:bg-[#093322]"
          leftIcon={<Plus size={13} />}
          onClick={() => setShowModal(true)}
        >
          New Broadcast
        </Button>
      </div>

      <Card className="border border-slate-200 rounded-[4px] shadow-sm overflow-hidden">
        <Table
          data={announcements}
          keyExtractor={(a) => a.id}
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
              render: (a) => {
                if (!a.target_college_id) {
                  return <Badge variant="primary" size="sm">All Institutions</Badge>;
                }
                const sc = schools.find((s) => s.college_id === a.target_college_id);
                return <Badge variant="neutral" size="sm">{sc?.institution_name || a.target_college_id}</Badge>;
              },
            },
            {
              key: 'severity',
              header: 'Type',
              render: (a) => (
                <Badge
                  variant={a.severity === 'MAINTENANCE' || a.severity === 'BILLING' ? 'warning' : a.severity === 'RELEASE' ? 'success' : 'neutral'}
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
