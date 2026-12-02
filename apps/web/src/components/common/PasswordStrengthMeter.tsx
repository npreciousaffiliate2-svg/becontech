import React from 'react';
import { Check, X } from 'lucide-react';
import { evaluatePasswordStrength } from '../../utils/passwordPolicy.ts';

interface PasswordStrengthMeterProps {
  password: string;
}

export const PasswordStrengthMeter: React.FC<PasswordStrengthMeterProps> = ({ password }) => {
  if (!password) return null;
  const result = evaluatePasswordStrength(password);
  const barColor =
    result.score <= 2
      ? 'bg-rose-500'
      : result.score === 3
      ? 'bg-amber-500'
      : result.score === 4
      ? 'bg-blue-500'
      : 'bg-emerald-600';

  const items = [
    { key: 'minLength', label: '8+ chars', ok: result.checks.minLength },
    { key: 'uppercase', label: 'Uppercase', ok: result.checks.uppercase },
    { key: 'lowercase', label: 'Lowercase', ok: result.checks.lowercase },
    { key: 'number', label: 'Number', ok: result.checks.number },
    { key: 'special', label: 'Symbol', ok: result.checks.special },
  ];

  return (
    <div className="mt-1.5 space-y-1.5">
      <div className="flex items-center gap-2">
        <div className="flex-1 h-1.5 bg-slate-200 rounded-[4px] overflow-hidden">
          <div
            className={`h-full transition-all duration-200 ${barColor}`}
            style={{ width: `${(result.score / 5) * 100}%` }}
          />
        </div>
        <span
          className={`text-[10px] font-bold uppercase tracking-wider ${
            result.valid ? 'text-emerald-700' : 'text-slate-500'
          }`}
        >
          {result.label}
        </span>
      </div>
      <div className="flex flex-wrap gap-x-3 gap-y-1 text-[10px]">
        {items.map((item) => (
          <span
            key={item.key}
            className={`inline-flex items-center gap-1 ${
              item.ok ? 'text-emerald-700 font-semibold' : 'text-slate-400'
            }`}
          >
            {item.ok ? <Check className="w-3 h-3" /> : <X className="w-3 h-3" />}
            {item.label}
          </span>
        ))}
      </div>
    </div>
  );
};
