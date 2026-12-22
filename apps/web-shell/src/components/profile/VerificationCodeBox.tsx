'use client';

import React, { useState } from 'react';
import { AuthButton } from '../auth/AuthButton';

export function VerificationCodeBox({ code }: { code: string }) {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  };

  return (
    <div className="flex items-center justify-between gap-3 bg-[#FAF6EF] border-[1.5px] border-dashed border-[#14110F] rounded-[14px] px-4 py-3.5 my-3">
      <code className="font-auth-mono text-[20px] font-extrabold tracking-[0.08em] text-[#14110F]">
        {code}
      </code>
      <AuthButton variant="dark" size="sm" onClick={handleCopy}>
        {copied ? 'Copied ✓' : 'Copy Code'}
      </AuthButton>
    </div>
  );
}
