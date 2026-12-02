import React, { useState } from 'react';
import { Button, Input } from '@campusone/ui';
import { ShieldCheck, Building2, Eye, EyeOff } from 'lucide-react';

interface HQLoginViewProps {
  onLogin: (email: string, password: string) => Promise<void>;
  loading: boolean;
}

export const HQLoginView: React.FC<HQLoginViewProps> = ({ onLogin, loading }) => {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    await onLogin(email, password);
  };

  return (
    <div className="min-h-screen w-full flex bg-white font-sans">
      <div
        style={{ background: 'linear-gradient(180deg, #093322 0%, #052015 100%)' }}
        className="hidden lg:flex w-1/2 relative items-center justify-center p-12 overflow-hidden select-none"
      >
        <div className="max-w-md flex flex-col justify-between h-full py-8 text-white">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-[4px] bg-white flex items-center justify-center text-[#0F7640] shadow-md shrink-0">
              <ShieldCheck className="w-5 h-5" />
            </div>
            <div>
              <span className="text-xl font-extrabold tracking-wider uppercase block leading-none">
                OneCampusOS
              </span>
              <span className="text-[11px] text-emerald-200 block mt-1">
                School Management Platform
              </span>
            </div>
          </div>

          <div className="space-y-4 my-auto">
            <h2 className="text-3xl font-extrabold tracking-tight leading-tight">
              Manage all your institutions in one place.
            </h2>
            <p className="text-sm text-emerald-100/85 leading-relaxed">
              Launch and manage dedicated portals for colleges, polytechnics, universities, and private schools from a unified dashboard.
            </p>
            <div className="space-y-3 pt-2 text-xs text-emerald-100/80">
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

          <div className="border-t border-white/10 pt-4 text-xs text-emerald-100/60">
            &copy; {new Date().getFullYear()} OneCampusOS
          </div>
        </div>
      </div>

      <div className="flex-1 flex items-center justify-center p-6 sm:p-12">
        <div className="w-full max-w-md space-y-6">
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
              placeholder="you@onecampusos.com"
              required
            />

            <div>
              <label className="text-xs font-semibold text-slate-700 block mb-1">Password</label>
              <div className="relative">
                <input
                  type={showPassword ? 'text' : 'password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  required
                  className="w-full h-9 px-3 pr-9 text-xs bg-white border border-slate-300 rounded-[4px] focus:outline-none focus:ring-1 focus:ring-[#0F7640] focus:border-[#0F7640]"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                >
                  {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                </button>
              </div>
            </div>

            <Button
              type="submit"
              isLoading={loading}
              className="w-full h-10 text-sm bg-[#0F7640] hover:bg-[#093322]"
            >
              Sign In
            </Button>
          </form>
        </div>
      </div>
    </div>
  );
};
