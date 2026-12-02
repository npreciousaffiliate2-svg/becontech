import React, { useEffect, useRef, useState } from 'react';
import { Card, Button, Badge, Input, Tabs, useToast } from '@campusone/ui';
import { Building2, Upload } from 'lucide-react';
import { hqSupabase as supabase } from './hqSupabase.ts';
import { optimizeImage } from '../utils/imageOptimizer.ts';
import { updateHQProfile, type HQSnapshot } from './hqApi.ts';

function getInitials(name?: string | null): string {
  const parts = String(name || 'HQ').trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'HQ';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

interface HQProfileSectionProps {
  owner: HQSnapshot['owner'];
  onRefresh: () => Promise<void>;
}

export const HQProfileSection: React.FC<HQProfileSectionProps> = ({ owner, onRefresh }) => {
  const { showToast } = useToast();
  const [profileTab, setProfileTab] = useState<'details' | 'branding' | 'security'>('details');
  const [savingProfile, setSavingProfile] = useState(false);
  const [newHqPassword, setNewHqPassword] = useState('');
  const [confirmHqPassword, setConfirmHqPassword] = useState('');
  const [savingPassword, setSavingPassword] = useState(false);
  const avatarInputRef = useRef<HTMLInputElement>(null);
  const companyLogoInputRef = useRef<HTMLInputElement>(null);
  const faviconInputRef = useRef<HTMLInputElement>(null);

  const [profileForm, setProfileForm] = useState({
    fullName: owner?.full_name || '',
    phone: owner?.phone || '',
    avatarUrl: owner?.avatar_url || '',
    companyName: owner?.company_name || 'OneCampusOS HQ',
    companyLogoUrl: owner?.company_logo_url || '',
    siteTitle: owner?.site_title || 'OneCampusOS HQ — Control Plane',
    faviconUrl: owner?.favicon_url || '',
  });

  useEffect(() => {
    if (owner) {
      setProfileForm({
        fullName: owner.full_name || '',
        phone: owner.phone || '',
        avatarUrl: owner.avatar_url || '',
        companyName: owner.company_name || 'OneCampusOS HQ',
        companyLogoUrl: owner.company_logo_url || '',
        siteTitle: owner.site_title || 'OneCampusOS HQ — Control Plane',
        faviconUrl: owner.favicon_url || '',
      });
    }
  }, [owner]);

  const handleImageUpload = async (file: File | undefined, target: 'avatarUrl' | 'companyLogoUrl' | 'faviconUrl') => {
    if (!file) return;
    try {
      const dims = target === 'faviconUrl' ? { maxWidth: 128, maxHeight: 128, quality: 0.9 } : { maxWidth: 400, maxHeight: 400, quality: 0.85 };
      const optimized = await optimizeImage(file, dims);
      setProfileForm((prev) => ({ ...prev, [target]: optimized.dataUrl }));
    } catch {
      showToast({ type: 'danger', title: 'Image Error', message: 'Could not process the selected image.' });
    }
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingProfile(true);
    try {
      await updateHQProfile({
        fullName: profileForm.fullName,
        phone: profileForm.phone,
        avatarUrl: profileForm.avatarUrl || null,
        companyName: profileForm.companyName,
        companyLogoUrl: profileForm.companyLogoUrl || null,
        siteTitle: profileForm.siteTitle || null,
        faviconUrl: profileForm.faviconUrl || null,
      });
      showToast({
        type: 'success',
        title: 'HQ Profile & Branding Saved',
        message: 'Your profile details and company logo have been updated.',
      });
      await onRefresh();
    } catch (err: any) {
      showToast({ type: 'danger', title: 'Save Failed', message: err?.message || 'Could not save profile.' });
    } finally {
      setSavingProfile(false);
    }
  };

  const handleUpdateHqPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (newHqPassword.length < 8) {
      showToast({ type: 'warning', title: 'Password Too Short', message: 'Password must be at least 8 characters.' });
      return;
    }
    if (newHqPassword !== confirmHqPassword) {
      showToast({ type: 'warning', title: 'Passwords Do Not Match', message: 'Confirm password must match the new password.' });
      return;
    }
    setSavingPassword(true);
    try {
      const { error } = await supabase.auth.updateUser({ password: newHqPassword });
      if (error) throw error;
      setNewHqPassword('');
      setConfirmHqPassword('');
      showToast({ type: 'success', title: 'Password Updated', message: 'Your password has been changed.' });
    } catch (err: any) {
      showToast({ type: 'danger', title: 'Update Failed', message: err?.message || 'Could not update password.' });
    } finally {
      setSavingPassword(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="border-b border-slate-200 pb-4">
        <h1 className="text-xl font-bold text-slate-900 tracking-tight">My Profile</h1>
        <p className="text-xs text-slate-500 mt-0.5">
          Manage your personal details, company logo, and password.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div>
          <Card className="p-5 bg-white border border-slate-200 rounded-[4px] shadow-sm text-center">
            <div className="w-28 h-28 mx-auto rounded-[4px] overflow-hidden border-2 border-slate-200 bg-slate-100 flex items-center justify-center shadow-sm">
              {profileForm.avatarUrl ? (
                <img
                  src={profileForm.avatarUrl}
                  alt={profileForm.fullName || 'Profile Avatar'}
                  className="w-full h-full object-cover"
                />
              ) : (
                <div className="w-full h-full bg-[#6D28D9] text-white flex items-center justify-center font-bold text-2xl">
                  {getInitials(profileForm.fullName)}
                </div>
              )}
            </div>

            <input
              ref={avatarInputRef}
              type="file"
              accept="image/png,image/jpeg,image/webp"
              className="hidden"
              onChange={(e) => void handleImageUpload(e.target.files?.[0], 'avatarUrl')}
            />

            <div className="flex items-center justify-center gap-2 mt-4">
              <Button
                type="button"
                size="sm"
                variant="secondary"
                leftIcon={<Upload size={13} />}
                onClick={() => avatarInputRef.current?.click()}
              >
                Change Photo
              </Button>
              {profileForm.avatarUrl && (
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  onClick={() => setProfileForm((p) => ({ ...p, avatarUrl: '' }))}
                  className="text-rose-600 hover:text-rose-700 hover:bg-rose-50"
                >
                  Remove
                </Button>
              )}
            </div>
            <p className="text-[11px] text-slate-400 mt-1.5">PNG, JPG, or WebP (Max 2MB)</p>

            <div className="mt-5 pt-4 border-t border-slate-100 text-left space-y-2.5 text-xs">
              <div>
                <span className="text-slate-400 block text-[10px] uppercase font-semibold">Full Name</span>
                <span className="font-bold text-slate-900">{profileForm.fullName || owner?.full_name || '—'}</span>
              </div>
              <div>
                <span className="text-slate-400 block text-[10px] uppercase font-semibold">Role</span>
                <Badge variant="success" size="sm" className="mt-0.5">
                  {owner?.role || 'OWNER'}
                </Badge>
              </div>
              <div>
                <span className="text-slate-400 block text-[10px] uppercase font-semibold">Email</span>
                <span className="font-medium text-slate-700">{owner?.email || '—'}</span>
              </div>
              <div>
                <span className="text-slate-400 block text-[10px] uppercase font-semibold">Company</span>
                <span className="font-medium text-slate-700">{profileForm.companyName || 'OneCampusOS'}</span>
              </div>
            </div>
          </Card>
        </div>

        <div className="lg:col-span-2 space-y-4">
          <Tabs
            tabs={[
              { id: 'details', label: 'Personal Details' },
              { id: 'branding', label: 'Company Branding' },
              { id: 'security', label: 'Security' },
            ]}
            activeTab={profileTab}
            onChange={(id) => setProfileTab(id as 'details' | 'branding' | 'security')}
          />

          {profileTab === 'details' && (
            <Card className="p-5 bg-white border border-slate-200 rounded-[4px] shadow-sm">
              <form onSubmit={handleSaveProfile} className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <Input
                    label="Full Name"
                    value={profileForm.fullName}
                    onChange={(e) => setProfileForm({ ...profileForm, fullName: e.target.value })}
                    required
                  />
                  <Input label="Email Address" value={owner?.email || ''} disabled />
                </div>
                <Input
                  label="Phone Number"
                  placeholder="+234 800 000 0000"
                  value={profileForm.phone}
                  onChange={(e) => setProfileForm({ ...profileForm, phone: e.target.value })}
                />
                <div className="pt-3 border-t border-slate-100 flex justify-end">
                  <Button
                    type="submit"
                    variant="primary"
                    className="bg-[#6D28D9] hover:bg-[#5B21B6]"
                    isLoading={savingProfile}
                  >
                    Save Changes
                  </Button>
                </div>
              </form>
            </Card>
          )}

          {profileTab === 'branding' && (
            <Card className="p-5 bg-white border border-slate-200 rounded-[4px] shadow-sm">
              <form onSubmit={handleSaveProfile} className="space-y-4">
                <div className="flex items-center gap-4">
                  {profileForm.companyLogoUrl ? (
                    <img
                      src={profileForm.companyLogoUrl}
                      alt="Company Logo"
                      className="w-16 h-16 rounded-[4px] object-contain bg-white border border-slate-200 p-1"
                    />
                  ) : (
                    <div className="w-16 h-16 rounded-[4px] bg-slate-100 border border-slate-200 text-slate-400 flex items-center justify-center">
                      <Building2 size={24} />
                    </div>
                  )}
                  <div className="space-y-1.5">
                    <input
                      ref={companyLogoInputRef}
                      type="file"
                      accept="image/png,image/jpeg,image/webp"
                      className="hidden"
                      onChange={(e) => void handleImageUpload(e.target.files?.[0], 'companyLogoUrl')}
                    />
                    <Button
                      type="button"
                      size="sm"
                      variant="secondary"
                      leftIcon={<Upload size={13} />}
                      onClick={() => companyLogoInputRef.current?.click()}
                    >
                      Upload Logo
                    </Button>
                    <p className="text-[11px] text-slate-400">Displayed in the top-left sidebar.</p>
                  </div>
                </div>

                <Input
                  label="Company Name"
                  placeholder="OneCampusOS"
                  value={profileForm.companyName}
                  onChange={(e) => setProfileForm({ ...profileForm, companyName: e.target.value })}
                  required
                />

                <Input
                  label="HQ Browser Site Title (Tab Title)"
                  placeholder="OneCampusOS HQ — Control Plane"
                  value={profileForm.siteTitle}
                  onChange={(e) => setProfileForm({ ...profileForm, siteTitle: e.target.value })}
                />

                <div className="p-3.5 rounded-[4px] bg-slate-50 border border-slate-200 flex items-center justify-between gap-4">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-[4px] bg-white border border-slate-200 flex items-center justify-center overflow-hidden shrink-0">
                      <img
                        src={profileForm.faviconUrl || '/onecampus-favicon.svg'}
                        alt="HQ Favicon Preview"
                        className="w-6 h-6 object-contain"
                      />
                    </div>
                    <div>
                      <p className="text-xs font-bold text-slate-900">HQ Browser Favicon</p>
                      <p className="text-[11px] text-slate-500">Shown in the browser tab for your HQ control plane.</p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <input
                      ref={faviconInputRef}
                      type="file"
                      accept="image/png,image/svg+xml,image/x-icon,image/jpeg,image/webp"
                      className="hidden"
                      onChange={(e) => void handleImageUpload(e.target.files?.[0], 'faviconUrl')}
                    />
                    <Button
                      type="button"
                      size="sm"
                      variant="secondary"
                      leftIcon={<Upload size={13} />}
                      onClick={() => faviconInputRef.current?.click()}
                    >
                      Upload Favicon
                    </Button>
                    {profileForm.faviconUrl && (
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        onClick={() => setProfileForm((p) => ({ ...p, faviconUrl: '' }))}
                        className="text-rose-600"
                      >
                        Reset
                      </Button>
                    )}
                  </div>
                </div>

                <div className="pt-3 border-t border-slate-100 flex justify-end">
                  <Button
                    type="submit"
                    variant="primary"
                    className="bg-[#6D28D9] hover:bg-[#5B21B6]"
                    isLoading={savingProfile}
                  >
                    Save Changes
                  </Button>
                </div>
              </form>
            </Card>
          )}

          {profileTab === 'security' && (
            <Card className="p-5 bg-white border border-slate-200 rounded-[4px] shadow-sm">
              <form onSubmit={handleUpdateHqPassword} className="space-y-4">
                <Input
                  label="New Password"
                  type="password"
                  placeholder="Minimum 8 characters"
                  value={newHqPassword}
                  onChange={(e) => setNewHqPassword(e.target.value)}
                  required
                />
                <Input
                  label="Confirm New Password"
                  type="password"
                  placeholder="Re-enter new password"
                  value={confirmHqPassword}
                  onChange={(e) => setConfirmHqPassword(e.target.value)}
                  required
                />
                <div className="pt-3 border-t border-slate-100 flex justify-end">
                  <Button
                    type="submit"
                    variant="primary"
                    className="bg-[#6D28D9] hover:bg-[#5B21B6]"
                    isLoading={savingPassword}
                  >
                    Update Password
                  </Button>
                </div>
              </form>
            </Card>
          )}
        </div>
      </div>
    </div>
  );
};
