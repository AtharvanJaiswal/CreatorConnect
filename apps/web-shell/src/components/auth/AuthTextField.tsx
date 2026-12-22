'use client';

import React, { useId, useState } from 'react';
import { AlertCircle } from 'lucide-react';

export interface AuthTextFieldProps extends React.InputHTMLAttributes<HTMLInputElement> {
  label: string;
  labelRight?: React.ReactNode;
  hint?: string;
  error?: string | null;
  prefixNode?: React.ReactNode;
  showPasswordToggle?: boolean;
}

export const AuthTextField = React.forwardRef<HTMLInputElement, AuthTextFieldProps>(
  (
    {
      label,
      labelRight,
      hint,
      error,
      prefixNode,
      showPasswordToggle = false,
      type = 'text',
      id,
      className = '',
      disabled,
      ...props
    },
    ref,
  ) => {
    const generatedId = useId();
    const inputId = id || generatedId;
    const hintId = `${inputId}-hint`;
    const errorId = `${inputId}-error`;
    const [passwordVisible, setPasswordVisible] = useState(false);

    const isPassword = type === 'password' && showPasswordToggle;
    const effectiveType = isPassword ? (passwordVisible ? 'text' : 'password') : type;
    const hasError = Boolean(error);

    const describedBy =
      [hint ? hintId : null, hasError ? errorId : null].filter(Boolean).join(' ') || undefined;

    return (
      <div className="w-full">
        <div className="flex items-center justify-between gap-2 mb-1.5">
          <label htmlFor={inputId} className="text-[11px] font-bold text-[#14110F] font-auth-sans">
            {label}
          </label>
          {labelRight ? <div className="text-[11px]">{labelRight}</div> : null}
        </div>

        {hint ? (
          <p id={hintId} className="text-[11px] text-[#6F675E] mb-1.5">
            {hint}
          </p>
        ) : null}

        <div
          className={[
            'flex items-center gap-2 h-[46px] px-3.5 rounded-[16px] border-[1.5px] transition-all duration-150',
            disabled
              ? 'bg-[#F2ECE1] border-[#E7E0D5] text-[#A39A8F]'
              : hasError
                ? 'bg-[#FDECEB] border-[#D8483C] focus-within:ring-[3px] focus-within:ring-[#D8483C]/15'
                : 'bg-white border-[#E7E0D5] focus-within:border-[#14110F] focus-within:ring-[3px] focus-within:ring-[#14110F]/[0.08]',
          ].join(' ')}
        >
          {prefixNode ? (
            <div className="shrink-0 pr-2 border-r-[1.5px] border-[#E7E0D5] text-[13px] font-extrabold text-[#14110F]">
              {prefixNode}
            </div>
          ) : null}

          <input
            ref={ref}
            id={inputId}
            type={effectiveType}
            disabled={disabled}
            aria-invalid={hasError ? 'true' : 'false'}
            aria-describedby={describedBy}
            className={[
              'w-full bg-transparent border-none outline-none font-auth-sans text-[13.5px] font-medium text-[#14110F] placeholder:text-[#A39A8F] disabled:cursor-not-allowed disabled:text-[#A39A8F]',
              className,
            ].join(' ')}
            {...props}
          />

          {isPassword ? (
            <button
              type="button"
              onClick={() => setPasswordVisible((prev) => !prev)}
              aria-label={passwordVisible ? 'Hide password' : 'Show password'}
              className="shrink-0 text-[11px] font-extrabold text-[#6F675E] hover:text-[#14110F] px-1 py-0.5 rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#14110F]"
            >
              {passwordVisible ? 'Hide' : 'Show'}
            </button>
          ) : null}
        </div>

        {hasError ? (
          <p
            id={errorId}
            className="mt-1.5 text-[11px] font-semibold text-[#D8483C] flex items-center gap-1.5"
          >
            <AlertCircle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span>{error}</span>
          </p>
        ) : null}
      </div>
    );
  },
);

AuthTextField.displayName = 'AuthTextField';
