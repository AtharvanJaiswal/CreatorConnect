'use client';

import React, { useEffect, useRef } from 'react';
import { AlertCircle } from 'lucide-react';

export interface OtpInputProps {
  value: string;
  onChange: (nextCode: string) => void;
  onComplete?: (code: string) => void;
  onKeyInteraction?: () => void;
  error?: string | null;
  shakeKey?: number;
  disabled?: boolean;
  length?: number;
}

export function OtpInput({
  value,
  onChange,
  onComplete,
  onKeyInteraction,
  error,
  shakeKey = 0,
  disabled = false,
  length = 6,
}: OtpInputProps) {
  const inputRefs = useRef<Array<HTMLInputElement | null>>([]);
  const digits = Array.from({ length }, (_, idx) => value[idx] ?? '');
  const hasError = Boolean(error);

  useEffect(() => {
    if (disabled || typeof window === 'undefined' || !('OTPCredential' in window)) {
      return;
    }

    const ac = new AbortController();
    const credentials = navigator.credentials as unknown as {
      get: (opts: { otp: { transport: string[] }; signal: AbortSignal }) => Promise<{
        code?: string;
      } | null>;
    };

    credentials
      .get({
        otp: { transport: ['sms'] },
        signal: ac.signal,
      })
      .then((otp) => {
        if (otp?.code) {
          const clean = otp.code.replace(/\D/g, '').slice(0, length);
          if (clean) {
            onChange(clean);
            if (clean.length === length) {
              onComplete?.(clean);
            }
          }
        }
      })
      .catch((err: unknown) => {
        if (err && typeof err === 'object' && 'name' in err && err.name === 'AbortError') {
          return;
        }
      });

    return () => {
      ac.abort();
    };
  }, [disabled, length, onChange, onComplete]);

  const applyDigits = (startIndex: number, raw: string) => {
    onKeyInteraction?.();
    const numeric = raw.replace(/\D/g, '');
    if (!numeric) {
      const next = [...digits];
      next[startIndex] = '';
      onChange(next.join('').slice(0, length));
      return;
    }

    const next = [...digits];
    let cursor = startIndex;
    for (const ch of numeric) {
      if (cursor >= length) break;
      next[cursor] = ch;
      cursor += 1;
    }
    const combined = next.join('').slice(0, length);
    onChange(combined);

    if (cursor < length) {
      inputRefs.current[cursor]?.focus();
    } else {
      inputRefs.current[length - 1]?.focus();
      if (combined.length === length) {
        onComplete?.(combined);
      }
    }
  };

  const handleKeyDown = (index: number, e: React.KeyboardEvent<HTMLInputElement>) => {
    onKeyInteraction?.();
    if (e.key === 'Backspace') {
      if (!digits[index] && index > 0) {
        e.preventDefault();
        const next = [...digits];
        next[index - 1] = '';
        onChange(next.join(''));
        inputRefs.current[index - 1]?.focus();
      }
    } else if (e.key === 'ArrowLeft' && index > 0) {
      e.preventDefault();
      inputRefs.current[index - 1]?.focus();
    } else if (e.key === 'ArrowRight' && index < length - 1) {
      e.preventDefault();
      inputRefs.current[index + 1]?.focus();
    }
  };

  const handlePaste = (index: number, e: React.ClipboardEvent<HTMLInputElement>) => {
    e.preventDefault();
    const pasted = e.clipboardData.getData('text');
    applyDigits(pasted.replace(/\D/g, '').length >= length ? 0 : index, pasted);
  };

  return (
    <div className="w-full">
      <div
        key={shakeKey}
        className={`flex items-center justify-between gap-2 ${hasError ? 'cc-anim-shake' : ''}`}
      >
        {digits.map((digit, index) => (
          <input
            key={index}
            ref={(el) => {
              inputRefs.current[index] = el;
            }}
            type="text"
            inputMode="numeric"
            autoComplete={index === 0 ? 'one-time-code' : 'off'}
            pattern="\d*"
            maxLength={index === 0 ? length : 1}
            value={digit}
            disabled={disabled}
            aria-label={`Verification digit ${index + 1} of ${length}`}
            aria-invalid={hasError ? 'true' : 'false'}
            onChange={(e) => applyDigits(index, e.target.value)}
            onKeyDown={(e) => handleKeyDown(index, e)}
            onPaste={(e) => handlePaste(index, e)}
            className={[
              'w-11 sm:w-12 h-[50px] rounded-[14px] border-[1.5px] text-center font-auth-mono text-[18px] font-extrabold outline-none transition-all duration-150',
              hasError
                ? 'border-[#D8483C] bg-[#FDECEB] text-[#D8483C]'
                : 'border-[#E7E0D5] bg-white text-[#14110F] focus:border-[#14110F] focus:ring-[3px] focus:ring-[#FFD64A]/40 focus:-translate-y-[1px]',
              disabled ? 'opacity-60 cursor-not-allowed' : '',
            ].join(' ')}
          />
        ))}
      </div>

      {hasError ? (
        <p
          role="alert"
          className="mt-2.5 text-[11.5px] font-semibold text-[#D8483C] flex items-center justify-center gap-1.5"
        >
          <AlertCircle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          <span>{error}</span>
        </p>
      ) : null}
    </div>
  );
}
