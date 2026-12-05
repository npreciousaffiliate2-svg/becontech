import React, { useState } from 'react';
import { Card, Button, Badge, Input, Modal, Checkbox, useToast } from '@campusone/ui';
import { Building2, MapPin, Plus, Edit2, Trash2, Phone, User, CheckCircle2 } from 'lucide-react';
import { useApp, type CampusBranch } from '../../context/AppContext.tsx';

export const MultiCampusManagerCard: React.FC = () => {
  const {
    campuses,
    activeCampusId,
    setActiveCampusId,
    addCampus,
    updateCampus,
    deleteCampus,
    schoolProfile,
    recordAudit,
  } = useApp();
  const { showToast } = useToast();

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingCampus, setEditingCampus] = useState<CampusBranch | null>(null);
  const [form, setForm] = useState({
    name: '',
    code: '',
    address: '',
    city: '',
    phone: '',
    coordinator: '',
    isMain: false,
  });

  const openAddModal = () => {
    setEditingCampus(null);
    setForm({
      name: '',
      code: '',
      address: campuses.length === 0 ? schoolProfile?.campusAddress || '' : '',
      city: '',
      phone: campuses.length === 0 ? schoolProfile?.officialPhone || '' : '',
      coordinator: '',
      isMain: campuses.length === 0,
    });
    setIsModalOpen(true);
  };

  const openEditModal = (campus: CampusBranch) => {
    setEditingCampus(campus);
    setForm({
      name: campus.name,
      code: campus.code,
      address: campus.address,
      city: campus.city || '',
      phone: campus.phone || '',
      coordinator: campus.coordinator || '',
      isMain: Boolean(campus.isMain),
    });
    setIsModalOpen(true);
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    const name = form.name.trim();
    const address = form.address.trim();
    if (!name || !address) {
      showToast({
        type: 'warning',
        title: 'Required Fields',
        message: 'Campus name and physical address are required.',
      });
      return;
    }

    const code =
      form.code.trim().toUpperCase() ||
      name
        .split(/\s+/)
        .map((w) => w[0])
        .join('')
        .toUpperCase()
        .slice(0, 5) ||
      `CMP${campuses.length + 1}`;

    if (editingCampus) {
      updateCampus(editingCampus.id, {
        name,
        code,
        address,
        city: form.city.trim(),
        phone: form.phone.trim(),
        coordinator: form.coordinator.trim(),
        isMain: form.isMain,
      });
      recordAudit('CAMPUS_BRANCH_UPDATED', 'MULTI_CAMPUS', code, { name });
      showToast({
        type: 'success',
        title: 'Campus Updated',
        message: `${name} (${code}) has been updated.`,
      });
    } else {
      addCampus({
        name,
        code,
        address,
        city: form.city.trim(),
        phone: form.phone.trim(),
        coordinator: form.coordinator.trim(),
        isMain: form.isMain || campuses.length === 0,
      });
      recordAudit('CAMPUS_BRANCH_CREATED', 'MULTI_CAMPUS', code, { name });
      showToast({
        type: 'success',
        title: 'Campus Added',
        message: `${name} (${code}) is now active. Use the topbar Campus Switcher when you have 2 or more campuses.`,
      });
    }
    setIsModalOpen(false);
  };

  const handleDelete = (campus: CampusBranch) => {
    deleteCampus(campus.id);
    recordAudit('CAMPUS_BRANCH_DELETED', 'MULTI_CAMPUS', campus.code, { name: campus.name });
    showToast({
      type: 'info',
      title: 'Campus Removed',
      message: `${campus.name} has been removed from your campus registry.`,
    });
  };

  return (
    <Card className="p-6 border border-slate-200 rounded-[4px] shadow-sm space-y-5 font-sans">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-100">
        <div>
          <div className="flex items-center gap-2">
            <h3 className="text-sm font-bold text-slate-900">Multi-Campus &amp; Branch Registry</h3>
            <Badge variant={campuses.length > 1 ? 'success' : 'neutral'} size="sm">
              {campuses.length > 1 ? `${campuses.length} Active Campuses` : campuses.length === 1 ? '1 Campus' : 'Single Campus'}
            </Badge>
          </div>
          <p className="text-xs text-slate-500 mt-1">
            Operate multiple physical campuses or study centres under one institutional portal. Adding 2 or more campuses automatically enables the Campus Switcher in the top navigation bar.
          </p>
        </div>
        <Button
          size="sm"
          variant="primary"
          className="bg-[#0F7640] hover:bg-[#093322] shrink-0"
          leftIcon={<Plus size={14} />}
          onClick={openAddModal}
        >
          Add Campus Branch
        </Button>
      </div>

      {campuses.length === 0 ? (
        <div className="p-5 bg-slate-50 border border-dashed border-slate-200 rounded-[4px] flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
          <div className="flex items-start gap-3">
            <div className="w-9 h-9 rounded-[4px] bg-white border border-slate-200 flex items-center justify-center text-[#0F7640] shrink-0">
              <Building2 size={18} />
            </div>
            <div>
              <p className="font-bold text-slate-900">Single-Campus Mode Active</p>
              <p className="text-slate-600 mt-0.5">
                Your school currently operates from its primary campus address. Add your Main Campus and any Annex or Study Centres here if your institution runs multiple branches.
              </p>
            </div>
          </div>
          <Button size="sm" variant="secondary" onClick={openAddModal} className="shrink-0">
            Configure Campuses
          </Button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {campuses.map((campus) => {
            const isSelected = activeCampusId === campus.id;
            return (
              <div
                key={campus.id}
                className={`p-4 rounded-[4px] border flex flex-col justify-between gap-3 transition-colors ${
                  isSelected
                    ? 'border-[#0F7640] bg-emerald-50/30'
                    : 'border-slate-200 bg-white'
                }`}
              >
                <div className="space-y-2 text-xs">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="font-bold text-slate-900 truncate">{campus.name}</span>
                        <Badge variant="neutral" size="sm">{campus.code}</Badge>
                      </div>
                      {campus.isMain && (
                        <span className="inline-flex items-center gap-1 text-[10px] font-bold text-[#0F7640] mt-0.5">
                          <CheckCircle2 size={11} /> Primary / Main Campus
                        </span>
                      )}
                    </div>
                  </div>
                  <p className="text-slate-600 flex items-start gap-1.5 leading-relaxed">
                    <MapPin size={13} className="text-slate-400 shrink-0 mt-0.5" />
                    <span>{[campus.address, campus.city].filter(Boolean).join(', ')}</span>
                  </p>
                  {campus.coordinator && (
                    <p className="text-slate-600 flex items-center gap-1.5">
                      <User size={13} className="text-slate-400 shrink-0" />
                      <span>Head: <strong className="text-slate-800">{campus.coordinator}</strong></span>
                    </p>
                  )}
                  {campus.phone && (
                    <p className="text-slate-600 flex items-center gap-1.5">
                      <Phone size={13} className="text-slate-400 shrink-0" />
                      <span>{campus.phone}</span>
                    </p>
                  )}
                </div>

                <div className="pt-3 border-t border-slate-100 flex items-center justify-between gap-2">
                  <Button
                    size="sm"
                    variant={isSelected ? 'primary' : 'secondary'}
                    className={isSelected ? 'bg-[#0F7640] hover:bg-[#093322] text-[11px]' : 'text-[11px]'}
                    onClick={() => setActiveCampusId(isSelected ? 'ALL' : campus.id)}
                  >
                    {isSelected ? 'Viewing Branch' : 'Filter by Branch'}
                  </Button>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => openEditModal(campus)}
                      className="p-1.5 rounded-[4px] text-slate-500 hover:text-slate-900 hover:bg-slate-100"
                      aria-label={`Edit ${campus.name}`}
                    >
                      <Edit2 size={14} />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDelete(campus)}
                      className="p-1.5 rounded-[4px] text-slate-500 hover:text-red-600 hover:bg-red-50"
                      aria-label={`Delete ${campus.name}`}
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      <Modal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        title={editingCampus ? 'Edit Campus Branch' : 'Add Campus Branch'}
        description="Register a physical campus or study centre operated by your school."
        size="md"
      >
        <form onSubmit={handleSave} className="space-y-4 text-xs font-sans">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="sm:col-span-2">
              <Input
                label="Campus Name"
                placeholder="e.g. Main Campus or Ikeja Annex"
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                required
              />
            </div>
            <Input
              label="Campus Code"
              placeholder="e.g. MAIN / ANX"
              value={form.code}
              onChange={(e) => setForm({ ...form, code: e.target.value })}
            />
          </div>
          <Input
            label="Street Address"
            placeholder="Physical street address of this campus"
            value={form.address}
            onChange={(e) => setForm({ ...form, address: e.target.value })}
            required
          />
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Input
              label="City / State (Optional)"
              placeholder="e.g. Ogbomoso, Oyo State"
              value={form.city}
              onChange={(e) => setForm({ ...form, city: e.target.value })}
            />
            <Input
              label="Campus Contact Phone (Optional)"
              placeholder="+234 800 000 0000"
              value={form.phone}
              onChange={(e) => setForm({ ...form, phone: e.target.value })}
            />
          </div>
          <Input
            label="Campus Head / Coordinator (Optional)"
            placeholder="e.g. Dr. A. O. Olatunji"
            value={form.coordinator}
            onChange={(e) => setForm({ ...form, coordinator: e.target.value })}
          />
          <div className="p-3 bg-slate-50 border border-slate-200 rounded-[4px]">
            <Checkbox
              id="campus-is-main"
              checked={form.isMain}
              onChange={(checked) => setForm({ ...form, isMain: checked })}
              label="Designate as Primary / Main Campus"
            />
          </div>
          <div className="flex justify-end gap-2 pt-3 border-t border-slate-200">
            <Button type="button" variant="secondary" size="sm" onClick={() => setIsModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" size="sm" className="bg-[#0F7640] hover:bg-[#093322]">
              {editingCampus ? 'Save Changes' : 'Add Campus'}
            </Button>
          </div>
        </form>
      </Modal>
    </Card>
  );
};
