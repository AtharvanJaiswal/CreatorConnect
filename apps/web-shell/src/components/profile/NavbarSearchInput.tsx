'use client';

import React, { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Search, X } from 'lucide-react';

export const NAVBAR_SEARCH_HINTS = [
  'Skincare Reels',
  'Delhi NCR',
  'VelvetBloom',
  'Editors',
] as const;

export function buildDiscoverSearchHref(query: string): string {
  const trimmed = query.trim();
  if (!trimmed) {
    return '/discover';
  }
  return `/discover?q=${encodeURIComponent(trimmed)}`;
}

interface NavbarSearchInputProps {
  className?: string;
  initialOpen?: boolean;
  onNavigate?: ((href: string) => void) | undefined;
}

export function NavbarSearchInput({
  className = '',
  initialOpen = false,
  onNavigate,
}: NavbarSearchInputProps) {
  const router = useRouter();
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState(initialOpen);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const triggerRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const focusTimer = window.setTimeout(() => {
      inputRef.current?.focus();
    }, 40);

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setOpen(false);
        triggerRef.current?.focus();
      }
    };
    const handlePointerDown = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    document.addEventListener('mousedown', handlePointerDown);
    return () => {
      window.clearTimeout(focusTimer);
      window.removeEventListener('keydown', handleKeyDown);
      document.removeEventListener('mousedown', handlePointerDown);
    };
  }, [open]);

  const submitQuery = (rawQuery: string) => {
    const targetHref = buildDiscoverSearchHref(rawQuery);
    setOpen(false);
    if (onNavigate) {
      onNavigate(targetHref);
      return;
    }
    router.push(targetHref);
  };

  const handleSubmit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    submitQuery(query);
  };

  return (
    <div ref={containerRef} className={`relative flex items-center ${className}`}>
      <button
        ref={triggerRef}
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-label={open ? 'Close search popover' : 'Search creators and briefs'}
        aria-expanded={open}
        aria-controls="cc-navbar-search-popover"
        className={`relative flex h-[38px] w-[38px] shrink-0 items-center justify-center rounded-full border bg-white/88 text-[#14110F] transition hover:-translate-y-px hover:border-[#14110F] hover:bg-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#14110F] cursor-pointer ${
          open ? 'border-[#14110F] bg-white' : 'border-[#E7E0D5]'
        }`}
      >
        {open ? (
          <X className="h-4 w-4" aria-hidden="true" />
        ) : (
          <Search className="h-4 w-4" aria-hidden="true" />
        )}
      </button>

      {open ? (
        <div
          id="cc-navbar-search-popover"
          role="dialog"
          aria-label="Search creators and briefs"
          className="cc-nav-pop fixed sm:absolute right-3 sm:right-0 top-[72px] sm:top-[48px] z-[60] w-[calc(100vw-24px)] sm:w-[320px] rounded-[18px] border-[1.5px] border-[#D8CEBE] bg-white p-3 shadow-[0_22px_48px_rgba(20,17,15,0.14)]"
        >
          <form
            role="search"
            aria-label="Search creators and briefs"
            onSubmit={handleSubmit}
            className="flex items-center gap-2 rounded-[12px] border border-[#E7E0D5] bg-[#FAF6EF] px-3 py-2 focus-within:border-[#14110F] focus-within:bg-white"
          >
            <Search className="h-4 w-4 shrink-0 text-[#8E8477]" aria-hidden="true" />
            <input
              ref={inputRef}
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search creators, briefs, brands..."
              aria-label="Search creators, briefs, brands"
              className="w-full min-w-0 bg-transparent text-[13px] text-[#14110F] placeholder:text-[#8E8477] focus:outline-none"
            />
          </form>

          <div className="mt-2.5 flex flex-wrap gap-1.5" aria-label="Quick search suggestions">
            {NAVBAR_SEARCH_HINTS.map((hint) => (
              <button
                key={hint}
                type="button"
                onClick={() => {
                  setQuery(hint);
                  submitQuery(hint);
                }}
                className="rounded-full border border-[#E7E0D5] bg-[#FAF6EF] px-2.5 py-1 text-[11px] font-bold text-[#5E554B] transition hover:border-[#14110F] hover:text-[#14110F] cursor-pointer"
              >
                {hint}
              </button>
            ))}
          </div>
        </div>
      ) : null}
    </div>
  );
}
