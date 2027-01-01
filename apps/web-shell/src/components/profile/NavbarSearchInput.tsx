'use client';

import React, { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Search, X } from 'lucide-react';

export function buildDiscoverSearchHref(query: string): string {
  const trimmed = query.trim();
  if (!trimmed) {
    return '/discover';
  }
  return `/discover?q=${encodeURIComponent(trimmed)}`;
}

interface NavbarSearchInputProps {
  className?: string;
}

export function NavbarSearchInput({ className = '' }: NavbarSearchInputProps) {
  const router = useRouter();
  const [query, setQuery] = useState('');
  const [compactOpen, setCompactOpen] = useState(false);
  const compactInputRef = useRef<HTMLInputElement | null>(null);
  const compactContainerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!compactOpen) return;
    compactInputRef.current?.focus();

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setCompactOpen(false);
      }
    };
    const handlePointerDown = (event: MouseEvent) => {
      if (
        compactContainerRef.current &&
        !compactContainerRef.current.contains(event.target as Node)
      ) {
        setCompactOpen(false);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    document.addEventListener('mousedown', handlePointerDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      document.removeEventListener('mousedown', handlePointerDown);
    };
  }, [compactOpen]);

  const handleSubmit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const targetHref = buildDiscoverSearchHref(query);
    setCompactOpen(false);
    router.push(targetHref);
  };

  return (
    <div className={`relative flex items-center ${className}`}>
      {/* Full pill search input on xl+ desktop */}
      <form
        role="search"
        aria-label="Global quick search"
        onSubmit={handleSubmit}
        className="hidden xl:flex items-center w-52 2xl:w-64 rounded-full bg-[#F2ECE1] border border-[#E6DEC8] px-3 py-1.5 text-sm text-[#1C1A16] transition focus-within:border-[#CBB98D] focus-within:bg-white focus-within:ring-2 focus-within:ring-[#F7CE46]/40"
      >
        <Search className="h-3.5 w-3.5 shrink-0 text-[#7C7263]" aria-hidden="true" />
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search creators, briefs..."
          aria-label="Search creators, briefs"
          className="ml-2 w-full min-w-0 bg-transparent text-xs text-[#1C1A16] placeholder:text-[#7C7263] focus:outline-none"
        />
      </form>

      {/* Compact icon toggle on md..lg (768px-1279px) */}
      <div ref={compactContainerRef} className="relative flex xl:hidden items-center">
        <button
          type="button"
          onClick={() => setCompactOpen((prev) => !prev)}
          aria-label={compactOpen ? 'Close quick search' : 'Open quick search'}
          aria-expanded={compactOpen}
          className="flex h-9 w-9 items-center justify-center rounded-full border border-[#E6DEC8] bg-[#FAF6EE] text-[#1C1A16] transition hover:bg-[#F2ECE1] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1C1A16]"
        >
          {compactOpen ? (
            <X className="h-4 w-4" aria-hidden="true" />
          ) : (
            <Search className="h-4 w-4" aria-hidden="true" />
          )}
        </button>

        {compactOpen && (
          <form
            role="search"
            aria-label="Compact quick search"
            onSubmit={handleSubmit}
            className="absolute right-0 top-11 z-50 flex w-72 items-center rounded-full border border-[#E6DEC8] bg-white px-3.5 py-2 shadow-lg"
          >
            <Search className="h-4 w-4 shrink-0 text-[#7C7263]" aria-hidden="true" />
            <input
              ref={compactInputRef}
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search creators, briefs..."
              aria-label="Search creators, briefs"
              className="ml-2 w-full min-w-0 bg-transparent text-xs text-[#1C1A16] placeholder:text-[#7C7263] focus:outline-none"
            />
          </form>
        )}
      </div>
    </div>
  );
}
