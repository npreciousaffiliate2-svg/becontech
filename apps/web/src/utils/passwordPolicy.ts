export interface PasswordCheckResult {
  valid: boolean;
  score: number; // 0..5
  label: 'Weak' | 'Fair' | 'Good' | 'Strong';
  checks: {
    minLength: boolean;
    uppercase: boolean;
    lowercase: boolean;
    number: boolean;
    special: boolean;
  };
  message: string;
}

export function evaluatePasswordStrength(password: string): PasswordCheckResult {
  const pwd = String(password || '');
  const checks = {
    minLength: pwd.length >= 8,
    uppercase: /[A-Z]/.test(pwd),
    lowercase: /[a-z]/.test(pwd),
    number: /\d/.test(pwd),
    special: /[^A-Za-z0-9]/.test(pwd),
  };
  const score = Object.values(checks).filter(Boolean).length;
  const valid = score === 5;
  const label: PasswordCheckResult['label'] =
    score <= 2 ? 'Weak' : score === 3 ? 'Fair' : score === 4 ? 'Good' : 'Strong';

  const missing: string[] = [];
  if (!checks.minLength) missing.push('at least 8 characters');
  if (!checks.uppercase) missing.push('an uppercase letter');
  if (!checks.lowercase) missing.push('a lowercase letter');
  if (!checks.number) missing.push('a number');
  if (!checks.special) missing.push('a special character (e.g. @, #, !)');

  return {
    valid,
    score,
    label,
    checks,
    message: valid
      ? 'Strong password meets all security requirements.'
      : `Password must include ${missing.join(', ')}.`,
  };
}

export function isStrongPassword(password: string): boolean {
  return evaluatePasswordStrength(password).valid;
}
