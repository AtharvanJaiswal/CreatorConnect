'use client';

import React, { useEffect, useId, useMemo, useRef, useState } from 'react';
import { Loader2, Search, X } from 'lucide-react';
import type { AutocompleteResponse } from '@creatorconnect/contracts';
import { discoveryService } from '../../lib/discovery-service';
import { createDebouncedAbortRunner } from '../../lib/discovery-utils';

export interface SuggestionItem {
  id: string;
  kind: 'niche' | 'skill' | 'location' | 'profile';
  label: string;
  sublabel: string;
  href?: string | undefined;
  queryValue: string;
}

export interface SearchAutocompleteBarProps {
  value: string;
  onChange: (value: string) => void;
  onSubmitQuery: (query: string) => void;
  onSelectSuggestion?: ((suggestion: SuggestionItem) => void) | undefined;
  token?: string | null | undefined;
  placeholder?: string | undefined;
  resultCountLabel?: string | undefined;
  autoFocus?: boolean | undefined;
}

export function SearchAutocompleteBar({
  value,
  onChange,
  onSubmitQuery,
  onSelectSuggestion,
  token,
  placeholder = 'Search creators, brands, skills, or cities…',
  resultCountLabel,
  autoFocus = false,
}: SearchAutocompleteBarProps) {
  const inputId = useId();
  const listboxId = useId();
  const runnerRef = useRef<ReturnType<typeof createDebouncedAbortRunner> | null>(null);

  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [suggestions, setSuggestions] = useState<AutocompleteResponse | null>(null);
  const [activeIndex, setActiveIndex] = useState(-1);

  if (!runnerRef.current) {
    runnerRef.current = createDebouncedAbortRunner(250);
  }

  useEffect(() => {
    const runner = runnerRef.current!;
    const trimmed = value.trim();
    if (trimmed.length < 2) {
      runner.cancel();
      setSuggestions(null);
      setLoading(false);
      setActiveIndex(-1);
      return;
    }

    setLoading(true);
    runner.schedule((signal) => {
      discoveryService
        .autocomplete(trimmed, { token, signal })
        .then((res) => {
          if (!signal.aborted) {
            setSuggestions(res);
            setActiveIndex(-1);
            setLoading(false);
          }
        })
        .catch((err: unknown) => {
          if (err instanceof DOMException && err.name === 'AbortError') {
            return;
          }
          if (!signal.aborted) {
            setSuggestions(null);
            setLoading(false);
          }
        });
    });

    return () => {
      runner.cancel();
    };
  }, [value, token]);

  const flatItems = useMemo<SuggestionItem[]>(() => {
    if (!suggestions) return [];
    const list: SuggestionItem[] = [];
    for (const niche of suggestions.niches) {
      list.push({
        id: `niche:${niche}`,
        kind: 'niche',
        label: niche,
        sublabel: 'Niche',
        queryValue: niche,
      });
    }
    for (const skill of suggestions.skills) {
      list.push({
        id: `skill:${skill}`,
        kind: 'skill',
        label: skill,
        sublabel: 'Skill',
        queryValue: skill,
      });
    }
    for (const loc of suggestions.locations) {
      list.push({
        id: `loc:${loc}`,
        kind: 'location',
        label: loc,
        sublabel: 'Location',
        queryValue: loc.split(',')[0]?.trim() || loc,
      });
    }
    for (const p of suggestions.profiles) {
      const isBrand = p.role.toUpperCase() === 'BRAND';
      list.push({
        id: `profile:${p.id}`,
        kind: 'profile',
        label: p.name,
        sublabel: `${p.handle} · ${p.role}`,
        href: isBrand
          ? `/brand/${encodeURIComponent(p.id)}`
          : `/profile/${encodeURIComponent(p.id)}`,
        queryValue: p.name,
      });
    }
    return list;
  }, [suggestions]);

  const handleSelect = (item: SuggestionItem) => {
    setOpen(false);
    if (onSelectSuggestion) {
      onSelectSuggestion(item);
      return;
    }
    onChange(item.queryValue);
    onSubmitQuery(item.queryValue);
  };

  return (
    <div className="relative">
      <form
        role="search"
        onSubmit={(e) => {
          e.preventDefault();
          setOpen(false);
          onSubmitQuery(value.trim());
        }}
        className={`w-full min-h-[48px] bg-white rounded-full px-4 flex items-center gap-2.5 border-[1.5px] transition-colors ${
          value.trim() ? 'border-[#14110F]' : 'border-[#E7E0D5] focus-within:border-[#14110F]'
        }`}
      >
        <Search className="w-4 h-4 text-[#6F675E] shrink-0" aria-hidden="true" />

        <input
          id={inputId}
          type="text"
          role="combobox"
          autoFocus={autoFocus}
          aria-autocomplete="list"
          aria-expanded={open && flatItems.length > 0}
          aria-controls={listboxId}
          aria-activedescendant={
            activeIndex >= 0 && flatItems[activeIndex]
              ? `${listboxId}-opt-${activeIndex}`
              : undefined
          }
          value={value}
          onFocus={() => setOpen(true)}
          onBlur={() => {
            setTimeout(() => setOpen(false), 150);
          }}
          onChange={(e) => {
            onChange(e.target.value);
            setOpen(true);
          }}
          onKeyDown={(e) => {
            if (!open || flatItems.length === 0) return;
            if (e.key === 'ArrowDown') {
              e.preventDefault();
              setActiveIndex((prev) => (prev + 1) % flatItems.length);
            } else if (e.key === 'ArrowUp') {
              e.preventDefault();
              setActiveIndex((prev) => (prev <= 0 ? flatItems.length - 1 : prev - 1));
            } else if (e.key === 'Enter' && activeIndex >= 0 && flatItems[activeIndex]) {
              e.preventDefault();
              handleSelect(flatItems[activeIndex]!);
            } else if (e.key === 'Escape') {
              setOpen(false);
              setActiveIndex(-1);
            }
          }}
          placeholder={placeholder}
          className="flex-1 bg-transparent text-[13.5px] font-semibold text-[#14110F] placeholder:text-[#A39A8F] placeholder:font-normal focus:outline-none"
        />

        {loading ? (
          <Loader2 className="w-4 h-4 animate-spin text-[#6F675E] shrink-0" aria-hidden="true" />
        ) : null}

        {resultCountLabel ? (
          <span className="hidden sm:inline text-[12px] font-semibold text-[#A39A8F] shrink-0">
            {resultCountLabel}
          </span>
        ) : null}

        {value ? (
          <button
            type="button"
            aria-label="Clear search"
            onClick={() => {
              onChange('');
              setSuggestions(null);
              onSubmitQuery('');
            }}
            className="w-6 h-6 rounded-full bg-[#F2ECE1] hover:bg-[#E7E0D5] flex items-center justify-center text-[#6F675E]"
          >
            <X className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
        ) : null}
      </form>

      {open && flatItems.length > 0 ? (
        <ul
          id={listboxId}
          role="listbox"
          aria-label="Search suggestions"
          className="absolute left-0 right-0 mt-2 z-20 rounded-[20px] bg-white border border-[#E7E0D5] shadow-[0_14px_34px_rgba(20,17,15,0.12)] py-2 max-h-80 overflow-y-auto"
        >
          {flatItems.map((item, idx) => (
            <li
              key={item.id}
              id={`${listboxId}-opt-${idx}`}
              role="option"
              aria-selected={idx === activeIndex}
            >
              <button
                type="button"
                onMouseDown={(e) => {
                  e.preventDefault();
                  handleSelect(item);
                }}
                className={`w-full text-left px-4 py-2.5 flex items-center justify-between gap-3 text-[13px] transition-colors ${
                  idx === activeIndex ? 'bg-[#FFFDF2]' : 'hover:bg-[#FAF6EF]'
                }`}
              >
                <span className="font-bold text-[#14110F] truncate">{item.label}</span>
                <span className="text-[11.5px] font-semibold text-[#A39A8F] shrink-0">
                  {item.sublabel}
                </span>
              </button>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}
