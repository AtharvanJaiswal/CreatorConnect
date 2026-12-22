'use client';

import React from 'react';
import { Loader2 } from 'lucide-react';

export type AuthButtonVariant = 'primary' | 'dark' | 'outline' | 'google' | 'ghost';

export interface AuthButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: AuthButtonVariant;
  size?: 'sm' | 'md' | 'lg';
  fullWidth?: boolean;
  loading?: boolean;
}

function GoogleMark() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true" className="shrink-0">
      <path
        fill="#4285F4"
        d="M23.5 12.3c0-.8-.1-1.6-.2-2.3H12v4.5h6.5c-.3 1.5-1.1 2.8-2.4 3.6v3h3.9c2.3-2.1 3.5-5.2 3.5-8.8z"
      />
      <path
        fill="#34A853"
        d="M12 24c3.2 0 6-1.1 8-2.9l-3.9-3c-1.1.7-2.5 1.2-4.1 1.2-3.1 0-5.8-2.1-6.7-5H1.3v3.1C3.3 21.4 7.4 24 12 24z"
      />
      <path
        fill="#FBBC05"
        d="M5.3 14.3c-.2-.7-.4-1.5-.4-2.3s.1-1.6.4-2.3V6.6H1.3C.5 8.2 0 10 0 12s.5 3.8 1.3 5.4l4-3.1z"
      />
      <path
        fill="#EA4335"
        d="M12 4.8c1.8 0 3.3.6 4.6 1.8l3.4-3.4C17.9 1.2 15.2 0 12 0 7.4 0 3.3 2.6 1.3 6.6l4 3.1c.9-2.9 3.6-4.9 6.7-4.9z"
      />
    </svg>
  );
}

const SIZE_CLASSES: Record<'sm' | 'md' | 'lg', string> = {
  sm: 'h-[38px] px-4 text-[12.5px] gap-1.5',
  md: 'h-[46px] px-[22px] text-[14px] gap-2',
  lg: 'h-[50px] px-6 text-[14.5px] gap-2',
};

const VARIANT_CLASSES: Record<AuthButtonVariant, string> = {
  primary:
    'bg-[#FFD64A] hover:bg-[#F0C52F] text-[#14110F] border border-transparent hover:shadow-[0_6px_16px_rgba(255,214,74,0.38)]',
  dark: 'bg-[#14110F] hover:bg-[#2A2521] text-[#FAF6EF] border border-transparent hover:shadow-[0_6px_16px_rgba(20,17,15,0.22)]',
  outline: 'bg-white hover:bg-[#FAF6EF] text-[#14110F] border-[1.5px] border-[#14110F]',
  google:
    'bg-white hover:bg-[#FCFBF9] text-[#14110F] border-[1.5px] border-[#E7E0D5] hover:border-[#14110F]',
  ghost:
    'bg-transparent hover:bg-[#F2ECE1]/70 text-[#6F675E] hover:text-[#14110F] border border-transparent',
};

export const AuthButton = React.forwardRef<HTMLButtonElement, AuthButtonProps>(
  (
    {
      children,
      variant = 'primary',
      size = 'md',
      fullWidth = false,
      loading = false,
      disabled,
      className = '',
      type = 'button',
      ...props
    },
    ref,
  ) => {
    const isDisabled = Boolean(disabled || loading);

    return (
      <button
        ref={ref}
        type={type}
        disabled={isDisabled}
        aria-busy={loading || undefined}
        className={[
          'inline-flex items-center justify-center rounded-full font-bold font-auth-sans whitespace-nowrap select-none transition-all duration-150',
          'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#14110F] focus-visible:ring-offset-2 focus-visible:ring-offset-[#FAF6EF]',
          isDisabled
            ? 'bg-[#D8D1C6] text-[#6F675E] border border-transparent cursor-not-allowed'
            : `hover:-translate-y-[1px] active:scale-[0.98] ${VARIANT_CLASSES[variant]}`,
          SIZE_CLASSES[size],
          fullWidth ? 'w-full' : '',
          className,
        ]
          .filter(Boolean)
          .join(' ')}
        {...props}
      >
        {loading ? (
          <>
            <Loader2 className="w-4 h-4 animate-spin shrink-0" aria-hidden="true" />
            <span>{children}</span>
          </>
        ) : (
          <>
            {variant === 'google' && <GoogleMark />}
            <span>{children}</span>
          </>
        )}
      </button>
    );
  },
);

AuthButton.displayName = 'AuthButton';
