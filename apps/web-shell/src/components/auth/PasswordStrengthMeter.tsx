'use client';

import React from 'react';
import { scorePasswordStrength } from '../../lib/auth-validation';

const TONE_COLOR_CLASS = {
  success: 'bg-[#2E9E6B]',
  warning: 'bg-[#C98A16]',
  error: 'bg-[#D8483C]',
} as const;

export function PasswordStrengthMeter({
  password,
  id,
}: {
  password: string;
  id?: string | undefined;
}) {
  const { score, tone, label, rules } = scorePasswordStrength(password);
  const activeColor = TONE_COLOR_CLASS[tone];

  const ruleItems = [
    { ok: rules.minLength8, text: 'At least 8 characters' },
    { ok: rules.hasNumber, text: 'Contains a number' },
    { ok: rules.hasSpecial, text: 'Contains a special character' },
  ];

  return (
    <div id={id} className="mt-2">
      <div
        className="grid grid-cols-4 gap-1.5"
        role="meter"
        aria-valuemin={0}
        aria-valuemax={4}
        aria-valuenow={score}
        aria-label={label}
      >
        {[0, 1, 2, 3].map((idx) => (
          <div
            key={idx}
            className={`h-1 rounded-full transition-colors duration-200 ${
              idx < score ? activeColor : 'bg-[#EFE9DF]'
            }`}
          />
        ))}
      </div>

      <div className="mt-1.5 space-y-0.5">
        {ruleItems.map((item) => (
          <div
            key={item.text}
            className={`text-[11px] flex items-center gap-1.5 ${
              item.ok ? 'text-[#2E9E6B] font-bold' : 'text-[#A39A8F]'
            }`}
          >
            <span aria-hidden="true">{item.ok ? '✓' : '○'}</span>
            <span>{item.text}</span>
          </div>
        ))}
      </div>
    </div>
  );
}
