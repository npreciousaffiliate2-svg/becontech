import React, { useState, useEffect } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { Eye, EyeOff } from 'lucide-react';
import { AuthFrame, AUTH_SECURITY_LINE } from '../components/auth/AuthFrame.tsx';
import { Button, Input, Checkbox, useToast } from '@campusone/ui';
import { useApp } from '../context/AppContext.tsx';
import { supabase } from '../lib/supabase.ts';
import { type RoleCode } from '@campusone/contracts';

export const LoginView: React.FC = () => {
  const navigate = useNavigate();
  const { loginAs, schoolProfile, activeCollegeId } = useApp();
  const { showToast } = useToast();

  const isBethsaida = activeCollegeId === 'bethsaida';
  const primaryColor = schoolProfile?.primaryColor || '#0F7640';
  const sidebarColor = schoolProfile?.sidebarColor || '#093322';
  const logoSrc = schoolProfile?.logoUrl || (isBethsaida ? '/BeonTech-Logo.png' : '');
  const acronym = (schoolProfile?.institutionAcronym || activeCollegeId || 'PORTAL').toUpperCase();
  const instName = schoolProfile?.institutionName?.replace(' Ltd', '') || 'School Portal';

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(true);
  const [isLoading, setIsLoading] = useState(false);

  useEffect(() => {
    document.title = `Sign In — ${instName}`;
    if (logoSrc) {
      const iconLinks = document.querySelectorAll("link[rel*='icon']");
      iconLinks.forEach((link) => {
        (link as HTMLLinkElement).href = logoSrc;
      });
    }
  }, [instName, logoSrc]);

  const handleSignIn = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsLoading(true);
    try {
      localStorage.setItem('campusone_current_user_email', email.trim());
    } catch {}

    const { data, error } = await supabase.auth.signInWithPassword({
      email: email.trim(),
      password,
    });

    if (error || !data.user) {
      setIsLoading(false);
      showToast({
        type: 'danger',
        title: 'Sign-in refused',
        message: error?.message || 'The email or password is not valid.',
      });
      return;
    }

    const { data: profile } = await supabase
      .from('profiles')
      .select('role, full_name, status')
      .ilike('email', email.trim())
      .maybeSingle();

    if (!profile?.role) {
      await supabase.auth.signOut();
      setIsLoading(false);
      showToast({
        type: 'danger',
        title: 'No college profile',
        message: 'This account is not linked to a CampusOne role. Ask the super administrator.',
      });
      return;
    }

    if (profile.status === 'SUSPENDED' || profile.status === 'EXITED') {
      await supabase.auth.signOut();
      setIsLoading(false);
      showToast({
        type: 'danger',
        title: 'Account Deactivated',
        message:
          profile.status === 'EXITED'
            ? 'This staff account has been offboarded. Contact the Registrar or Super Administrator.'
            : 'This account has been suspended by the institution.',
      });
      return;
    }

    loginAs(profile.role as RoleCode, email.trim(), profile.full_name);
    setIsLoading(false);
    showToast({
      type: 'success',
      title: 'Signed in',
      message: `Welcome back, ${profile.full_name}.`,
    });
    const hasSchoolQuery = Boolean(new URLSearchParams(window.location.search).get('school'));
    if (profile.role === 'SADMIN' && !hasSchoolQuery) {
      navigate('/hq');
    } else {
      navigate('/');
    }
  };

  return (
    <AuthFrame>
      {/* Mobile Crest Logo */}
      <Link to="/" className="flex lg:hidden items-center gap-2 mb-6 hover:opacity-90 transition-opacity">
        {logoSrc ? (
          <img
            src={logoSrc}
            alt="School Crest"
            className="w-8 h-8 rounded-[4px] object-contain"
          />
        ) : (
          <div
            className="w-8 h-8 rounded-[4px] flex items-center justify-center text-white text-[10px] font-extrabold shrink-0"
            style={{ backgroundColor: primaryColor }}
          >
            {acronym.slice(0, 4)}
          </div>
        )}
        <span
          style={{ color: sidebarColor }}
          className="text-sm font-extrabold uppercase tracking-wider font-sans"
        >
          {acronym}
        </span>
      </Link>

      {/* Header */}
      <div className="mb-6">
        <h1 className="text-2xl font-bold text-slate-900 tracking-tight">
          Sign in to {acronym} Portal
        </h1>
        <p className="text-xs text-slate-500 mt-1">
          Sign in with your registered institutional email address and password.
        </p>
      </div>

      <form onSubmit={handleSignIn} className="space-y-4">
        <Input
          label="Email Address"
          type="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder={isBethsaida ? 'student@becohtech.edu.ng' : `name@${activeCollegeId}.edu.ng`}
          required
        />

        <div>
          <div className="flex items-center justify-between mb-1">
            <label className="text-xs font-semibold text-slate-700">Password</label>
            <Link
              to="/forgot-password"
              style={{ color: primaryColor }}
              className="text-[11px] font-semibold hover:underline"
            >
              Forgot Password?
            </Link>
          </div>
          <div className="relative">
            <input
              type={showPassword ? 'text' : 'password'}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••"
              required
              className="w-full h-9 px-3 pr-9 text-xs bg-white border border-slate-300 rounded-[4px] focus:outline-none focus:ring-1 focus:ring-slate-400 focus:border-slate-500"
            />
            <button
              type="button"
              onClick={() => setShowPassword(!showPassword)}
              aria-label={showPassword ? 'Hide password' : 'Show password'}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
            >
              {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
            </button>
          </div>
        </div>

        <div className="flex items-center justify-between text-xs">
          <Checkbox
            checked={rememberMe}
            onChange={(checked) => setRememberMe(checked)}
            label="Keep me signed in on this computer"
          />
        </div>

        <Button
          type="submit"
          isLoading={isLoading}
          style={{ backgroundColor: primaryColor, borderColor: primaryColor }}
          className="w-full h-10 text-sm text-white hover:opacity-95"
        >
          Sign In
        </Button>

        <div className="pt-2 text-center text-xs text-slate-400">
          {AUTH_SECURITY_LINE}
        </div>
      </form>
    </AuthFrame>
  );
};
