import React from 'react';
import { archivo, instrumentSerif } from '../../styles/auth-fonts';
import '../../styles/public-auth.css';
import { OfflineBanner } from '../../components/common/OfflineBanner';

export default function PublicAuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div
      className={`${archivo.variable} ${instrumentSerif.variable} min-h-screen bg-[#FAF6EF] text-[#14110F] font-auth-sans selection:bg-[#FFD64A] selection:text-[#14110F]`}
    >
      <OfflineBanner />
      {children}
    </div>
  );
}
