import React, { useState } from 'react';
import { Button, Input } from '@campusone/ui';
import { ShieldCheck, Building2, Eye, EyeOff, ArrowLeft, CheckCircle2, KeyRound } from 'lucide-react';

interface HQLoginViewProps {
  onLogin: (email: string, password: string) => Promise<void>;
  onRequestPasswordReset: (email: string) => Promise<boolean>;
  onCompletePasswordReset?: (newPassword: string) => Promise<boolean>;
  isRecoveryMode?: boolean;
  onCancelRecovery?: () => void;
  loading: boolean;
}

export const HQLoginView: React.FC<HQLoginViewProps> = ({
  onLogin,
  onRequestPasswordReset,
  onCompletePasswordReset,
  isRecoveryMode = false,
  onCancelRecovery,
  loading,
}) => {
  const [mode, setMode] = useState<'login' | 'forgot' | 'sent'>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [recoveryError, setRecoveryError] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    await onLogin(email, password);
  };

  const handleForgotSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim()) return;
    const ok = await onRequestPasswordReset(email.trim());
    if (ok) setMode('sent');
  };

  const handleRecoverySubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setRecoveryError('');
    if (newPassword.length < 8) {
      setRecoveryError('Password must be at least 8 characters.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setRecoveryError('Passwords do not match.');
      return;
    }
    if (onCompletePasswordReset) {
      await onCompletePasswordReset(newPassword);
    }
  };

  return (
    <div className="min-h-screen w-full flex bg-white font-sans">
      <div
        style={{ background: 'linear-gradient(180deg, #0D0A1A 0%, #1E1145 100%)' }}
        className="hidden lg:flex w-1/2 relative items-center justify-center p-12 overflow-hidden select-none"
      >
        <div className="max-w-md flex flex-col justify-between h-full py-8 text-white">
          <div className="flex items-center gap-3">
            <img
              src="/onecampusos-logo.png"
              alt="OneCampusOS"
              className="h-11 w-auto object-contain brightness-0 invert"
            />
          </div>

          <div className="space-y-4 my-auto">
            <h2 className="text-3xl font-extrabold tracking-tight leading-tight">
              Manage all your institutions in one place.
            </h2>
            <p className="text-sm text-violet-100/85 leading-relaxed">
              Launch and manage dedicated portals for colleges, polytechnics, universities, and private schools from a unified dashboard.
            </p>
            <div className="space-y-3 pt-2 text-xs text-violet-100/80">
              <div className="flex items-center gap-2.5">
                <Building2 className="w-4 h-4 text-[#13A348] shrink-0" />
                <span>Fast school onboarding with custom branding and domains.</span>
              </div>
              <div className="flex items-center gap-2.5">
                <ShieldCheck className="w-4 h-4 text-[#FEC10A] shrink-0" />
                <span>Independent workspaces for students, staff, and administrators.</span>
              </div>
            </div>
          </div>

          <div className="border-t border-white/10 pt-4 text-xs text-violet-100/60">
            &copy; {new Date().getFullYear()} OneCampusOS
          </div>
        </div>
      </div>

      <div className="flex-1 flex items-center justify-center p-6 sm:p-12">
        <div className="w-full max-w-md space-y-6">
          <div className="lg:hidden">
            <img
              src="/onecampusos-logo.png"
              alt="OneCampusOS"
              className="h-9 w-auto object-contain"
            />
          </div>
          {isRecoveryMode ? (
            <>
              <div>
                <div className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-[#6D28D9] mb-1.5">
                  <KeyRound className="w-3.5 h-3.5" />
                  Password Recovery
                </div>
                <h1 className="text-2xl font-bold text-slate-900 tracking-tight">
                  Set a new HQ password
                </h1>
                <p className="text-xs text-slate-500 mt-1">
                  Enter your new password below to regain access to OneCampusOS HQ.
                </p>
              </div>

              <form onSubmit={handleRecoverySubmit} className="space-y-4">
                <div>
                  <label className="text-xs font-semibold text-slate-700 block mb-1">New Password</label>
                  <div className="relative">
                    <input
                      type={showNewPassword ? 'text' : 'password'}
                      value={newPassword}
                      onChange={(e) => setNewPassword(e.target.value)}
                      placeholder="At least 8 characters"
                      required
                      minLength={8}
                      className="w-full h-9 px-3 pr-9 text-xs bg-white border border-slate-300 rounded-[4px] focus:outline-none focus:ring-1 focus:ring-[#6D28D9] focus:border-[#6D28D9]"
                    />
                    <button
                      type="button"
                      onClick={() => setShowNewPassword((v) => !v)}
                      aria-label={showNewPassword ? 'Hide password' : 'Show password'}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                    >
                      {showNewPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                    </button>
                  </div>
                </div>

                <div>
                  <label className="text-xs font-semibold text-slate-700 block mb-1">Confirm New Password</label>
                  <input
                    type={showNewPassword ? 'text' : 'password'}
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="Re-enter your new password"
                    required
                    minLength={8}
                    className="w-full h-9 px-3 text-xs bg-white border border-slate-300 rounded-[4px] focus:outline-none focus:ring-1 focus:ring-[#6D28D9] focus:border-[#6D28D9]"
                  />
                </div>

                {recoveryError && (
                  <p className="text-xs text-red-600 font-medium">{recoveryError}</p>
                )}

                <Button
                  type="submit"
                  isLoading={loading}
                  className="w-full h-10 text-sm bg-[#6D28D9] hover:bg-[#5B21B6]"
                >
                  Update Password &amp; Continue
                </Button>

                {onCancelRecovery && (
                  <button
                    type="button"
                    onClick={onCancelRecovery}
                    className="w-full inline-flex items-center justify-center gap-1.5 text-xs font-semibold text-slate-600 hover:text-slate-900 pt-1"
                  >
                    <ArrowLeft className="w-3.5 h-3.5" />
                    Back to Sign In
                  </button>
                )}
              </form>
            </>
          ) : mode === 'forgot' ? (
            <>
              <div>
                <h1 className="text-2xl font-bold text-slate-900 tracking-tight">
                  Reset HQ Password
                </h1>
                <p className="text-xs text-slate-500 mt-1">
                  Enter your OneCampusOS HQ email address and we&apos;ll send you a secure password reset link.
                </p>
              </div>

              <form onSubmit={handleForgotSubmit} className="space-y-4">
                <Input
                  label="HQ Email Address"
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@gmail.com or you@onecampusos.com"
                  required
                />

                <Button
                  type="submit"
                  isLoading={loading}
                  className="w-full h-10 text-sm bg-[#6D28D9] hover:bg-[#5B21B6]"
                >
                  Send Reset Link
                </Button>

                <button
                  type="button"
                  onClick={() => setMode('login')}
                  className="w-full inline-flex items-center justify-center gap-1.5 text-xs font-semibold text-slate-600 hover:text-slate-900 pt-1"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  Back to Sign In
                </button>
              </form>
            </>
          ) : mode === 'sent' ? (
            <div className="space-y-4">
              <div className="p-4 rounded-[4px] bg-emerald-50 border border-emerald-200 space-y-2">
                <div className="flex items-center gap-2 text-emerald-800 font-bold text-sm">
                  <CheckCircle2 className="w-4 h-4 text-[#13A348] shrink-0" />
                  Reset link dispatched
                </div>
                <p className="text-xs text-emerald-900/80 leading-relaxed">
                  If an HQ account exists for <strong className="font-semibold">{email}</strong>, a password recovery link has been sent. Open the link from your inbox to set a new password.
                </p>
              </div>
              <Button
                type="button"
                variant="secondary"
                onClick={() => setMode('login')}
                className="w-full h-10 text-sm"
              >
                Return to Sign In
              </Button>
            </div>
          ) : (
            <>
              <div>
                <h1 className="text-2xl font-bold text-slate-900 tracking-tight">
                  Sign in to OneCampusOS
                </h1>
                <p className="text-xs text-slate-500 mt-1">
                  Enter your email and password to continue.
                </p>
              </div>

              <form onSubmit={handleSubmit} className="space-y-4">
                <Input
                  label="Email"
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@gmail.com or you@onecampusos.com"
                  required
                />

                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="text-xs font-semibold text-slate-700">Password</label>
                    <button
                      type="button"
                      onClick={() => setMode('forgot')}
                      className="text-[11px] font-semibold text-[#6D28D9] hover:text-[#5B21B6] hover:underline"
                    >
                      Forgot Password?
                    </button>
                  </div>
                  <div className="relative">
                    <input
                      type={showPassword ? 'text' : 'password'}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="••••••••"
                      required
                      className="w-full h-9 px-3 pr-9 text-xs bg-white border border-slate-300 rounded-[4px] focus:outline-none focus:ring-1 focus:ring-[#6D28D9] focus:border-[#6D28D9]"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((v) => !v)}
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                    >
                      {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                    </button>
                  </div>
                </div>

                <Button
                  type="submit"
                  isLoading={loading}
                  className="w-full h-10 text-sm bg-[#6D28D9] hover:bg-[#5B21B6]"
                >
                  Sign In
                </Button>
              </form>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
