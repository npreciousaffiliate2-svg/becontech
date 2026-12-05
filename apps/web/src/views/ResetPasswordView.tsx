import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowLeft, CheckCircle2, Eye, EyeOff, Lock, AlertCircle } from 'lucide-react';
import { Button, useToast } from '@campusone/ui';
import { AuthFrame, AUTH_SECURITY_LINE } from '../components/auth/AuthFrame.tsx';
import { PasswordStrengthMeter } from '../components/common/PasswordStrengthMeter.tsx';
import { evaluatePasswordStrength } from '../utils/passwordPolicy.ts';
import { supabase } from '../lib/supabase.ts';
import { useApp } from '../context/AppContext.tsx';

export const ResetPasswordView: React.FC = () => {
  const navigate = useNavigate();
  const { showToast } = useToast();
  const { schoolProfile, activeCollegeId } = useApp();
  const isBethsaida = activeCollegeId === 'bethsaida';
  const primaryColor = schoolProfile?.primaryColor || '#0F7640';
  const sidebarColor = schoolProfile?.sidebarColor || '#093322';
  const logoSrc = schoolProfile?.logoUrl || (isBethsaida ? '/BeonTech-Logo.png' : '');
  const acronym = (schoolProfile?.institutionAcronym || activeCollegeId || 'PORTAL').toUpperCase();

  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showNew, setShowNew] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [sessionReady, setSessionReady] = useState<boolean>(false);
  const [checkingLink, setCheckingLink] = useState<boolean>(true);
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [isSuccess, setIsSuccess] = useState<boolean>(false);
  const [linkError, setLinkError] = useState<string>('');

  useEffect(() => {
    let active = true;

    const verifyRecoverySession = async () => {
      // Check URL hash or query for explicit Supabase auth errors (e.g., expired link)
      const hashParams = new URLSearchParams(window.location.hash.replace(/^#/, ''));
      const searchParams = new URLSearchParams(window.location.search);
      const errDesc = hashParams.get('error_description') || searchParams.get('error_description');
      if (errDesc) {
        if (active) {
          setLinkError(errDesc.replace(/\+/g, ' '));
          setCheckingLink(false);
        }
        return;
      }

      // Exchange PKCE code if present in query string
      const code = searchParams.get('code');
      if (code) {
        const { error } = await supabase.auth.exchangeCodeForSession(code);
        if (error && active) {
          setLinkError(error.message || 'This password reset link is invalid or has expired.');
          setCheckingLink(false);
          return;
        }
      }

      // Give Supabase JS a moment to process hash tokens if present
      const { data } = await supabase.auth.getSession();
      if (data?.session && active) {
        setSessionReady(true);
        setCheckingLink(false);
        return;
      }

      window.setTimeout(async () => {
        if (!active) return;
        const { data: retryData } = await supabase.auth.getSession();
        if (retryData?.session) {
          setSessionReady(true);
        } else {
          setLinkError('This password reset link has expired or has already been used. Please request a new reset link.');
        }
        setCheckingLink(false);
      }, 900);
    };

    const { data: sub } = supabase.auth.onAuthStateChange((event, session) => {
      if (!active) return;
      if ((event === 'PASSWORD_RECOVERY' || event === 'SIGNED_IN') && session) {
        setSessionReady(true);
        setLinkError('');
        setCheckingLink(false);
      }
    });

    void verifyRecoverySession();

    return () => {
      active = false;
      sub?.subscription?.unsubscribe();
    };
  }, []);

  const handleUpdatePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    const strength = evaluatePasswordStrength(newPassword);
    if (!strength.valid) {
      showToast({
        type: 'warning',
        title: 'Weak Password',
        message: strength.message || 'Please choose a stronger password (at least 8 characters).',
      });
      return;
    }
    if (newPassword !== confirmPassword) {
      showToast({
        type: 'warning',
        title: 'Passwords Do Not Match',
        message: 'Please make sure both password fields match exactly.',
      });
      return;
    }

    setIsSubmitting(true);
    const { error } = await supabase.auth.updateUser({ password: newPassword });
    setIsSubmitting(false);

    if (error) {
      showToast({
        type: 'danger',
        title: 'Password Update Failed',
        message: error.message || 'Could not update your password. Please request a fresh reset link.',
      });
      return;
    }

    // Sign out recovery session so user signs in cleanly with their new password
    await supabase.auth.signOut().catch(() => {});
    setIsSuccess(true);
    showToast({
      type: 'success',
      title: 'Password Updated',
      message: 'Your password has been changed. You can now sign in with your new password.',
    });
  };

  return (
    <AuthFrame>
      <div className="flex lg:hidden items-center gap-2 mb-4">
        <img
          src={logoSrc || '/school-logo-placeholder.png'}
          alt="School Crest"
          className="w-8 h-8 rounded-[4px] object-contain"
        />
        <span
          style={{ color: sidebarColor }}
          className="text-sm font-extrabold uppercase tracking-wider font-sans"
        >
          {acronym}
        </span>
      </div>

      <div className="mb-6">
        <h1 className="text-2xl font-bold text-slate-900 tracking-tight">Choose a new password</h1>
        <p className="text-xs text-slate-500 mt-1">
          Set a strong new password for your {schoolProfile?.institutionName || 'institutional'} portal account.
        </p>
      </div>

      {isSuccess ? (
        <div className="p-4 bg-emerald-50 border border-emerald-200 rounded-[4px] text-xs text-slate-700 space-y-3">
          <div className="flex items-center gap-2 font-bold text-[#13A348]">
            <CheckCircle2 size={16} /> Password changed successfully
          </div>
          <p>
            Your new password is active. Click below to sign in to your portal account.
          </p>
          <Button
            size="sm"
            style={{ backgroundColor: primaryColor, borderColor: primaryColor }}
            className="w-full h-10 text-sm text-white hover:opacity-95"
            onClick={() => navigate('/login', { replace: true })}
          >
            Continue to Sign In
          </Button>
        </div>
      ) : checkingLink ? (
        <div className="space-y-3 py-4">
          <div className="h-9 bg-slate-100 rounded-[4px] animate-pulse" />
          <div className="h-9 bg-slate-100 rounded-[4px] animate-pulse" />
          <div className="h-10 bg-slate-100 rounded-[4px] animate-pulse" />
          <p className="text-xs text-slate-500 text-center">Verifying your secure reset link...</p>
        </div>
      ) : linkError || !sessionReady ? (
        <div className="p-4 bg-red-50 border border-red-200 rounded-[4px] text-xs text-slate-700 space-y-3">
          <div className="flex items-center gap-2 font-bold text-[#F83A20]">
            <AlertCircle size={16} /> Reset link unavailable
          </div>
          <p>{linkError || 'Your password reset session is no longer active.'}</p>
          <div className="flex flex-col gap-2 pt-1">
            <Button
              size="sm"
              style={{ backgroundColor: primaryColor, borderColor: primaryColor }}
              className="w-full h-10 text-sm text-white hover:opacity-95"
              onClick={() => navigate('/forgot-password')}
            >
              Request a New Reset Link
            </Button>
            <Link
              to="/login"
              className="flex items-center justify-center gap-1.5 text-xs text-slate-500 hover:text-slate-800 font-medium pt-1"
            >
              <ArrowLeft size={14} /> Back to Sign In
            </Link>
          </div>
        </div>
      ) : (
        <form onSubmit={handleUpdatePassword} className="space-y-4">
          <div>
            <label className="text-xs font-semibold text-slate-700 block mb-1">New Password</label>
            <div className="relative">
              <input
                type={showNew ? 'text' : 'password'}
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="Enter at least 8 characters"
                required
                minLength={8}
                className="w-full h-9 px-3 pr-9 text-xs bg-white border border-slate-300 rounded-[4px] focus:outline-none focus:ring-1 focus:ring-slate-400 focus:border-slate-500"
              />
              <button
                type="button"
                onClick={() => setShowNew(!showNew)}
                aria-label={showNew ? 'Hide password' : 'Show password'}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
              >
                {showNew ? <EyeOff size={16} /> : <Eye size={16} />}
              </button>
            </div>
            {newPassword && (
              <div className="mt-2">
                <PasswordStrengthMeter password={newPassword} />
              </div>
            )}
          </div>

          <div>
            <label className="text-xs font-semibold text-slate-700 block mb-1">Confirm New Password</label>
            <div className="relative">
              <input
                type={showConfirm ? 'text' : 'password'}
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="Re-enter your new password"
                required
                minLength={8}
                className="w-full h-9 px-3 pr-9 text-xs bg-white border border-slate-300 rounded-[4px] focus:outline-none focus:ring-1 focus:ring-slate-400 focus:border-slate-500"
              />
              <button
                type="button"
                onClick={() => setShowConfirm(!showConfirm)}
                aria-label={showConfirm ? 'Hide password' : 'Show password'}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
              >
                {showConfirm ? <EyeOff size={16} /> : <Eye size={16} />}
              </button>
            </div>
          </div>

          <Button
            type="submit"
            isLoading={isSubmitting}
            leftIcon={<Lock size={14} />}
            style={{ backgroundColor: primaryColor, borderColor: primaryColor }}
            className="w-full h-10 text-sm text-white hover:opacity-95"
          >
            Save New Password
          </Button>

          <Link
            to="/login"
            className="flex items-center justify-center gap-1.5 text-xs text-slate-500 hover:text-slate-800 font-medium"
          >
            <ArrowLeft size={14} /> Back to Sign In
          </Link>
          <div className="pt-2 text-center text-xs text-slate-400">{AUTH_SECURITY_LINE}</div>
        </form>
      )}
    </AuthFrame>
  );
};
