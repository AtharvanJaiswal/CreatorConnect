'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import { Info, MapPin, ShieldCheck } from 'lucide-react';
import type { CollabProfileCard, RadarNode } from '../../types/community';
import { computeRadarNodePositions } from '../../lib/community-utils';
import { sanitizeRemoteImageUrl } from '../../lib/responsive-utils';

export interface CityRadarPanelProps {
  profiles: readonly CollabProfileCard[];
  city?: string | null | undefined;
  onSayHi?: ((profile: CollabProfileCard) => void) | undefined;
}

export function CityRadarPanel({ profiles, city, onSayHi }: CityRadarPanelProps) {
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [primerDismissed, setPrimerDismissed] = useState(false);

  const nodes = useMemo(() => computeRadarNodePositions(profiles, 84, 50), [profiles]);
  const hasAnyExactDistance = useMemo(
    () => nodes.some((node) => !node.isCityApproximate && typeof node.distanceKm === 'number'),
    [nodes],
  );

  const selectedNode: RadarNode | null = useMemo(() => {
    if (nodes.length === 0) return null;
    return nodes.find((n) => n.id === selectedId) || nodes[0] || null;
  }, [nodes, selectedId]);

  const selectedProfile = useMemo(() => {
    if (!selectedNode) return null;
    return profiles.find((p) => p.id === selectedNode.id) || null;
  }, [profiles, selectedNode]);

  return (
    <aside
      aria-label="City-level Creator Radar"
      className="bg-white border-[1.5px] border-[#14110F] rounded-[22px] p-5 shadow-[0_10px_28px_rgba(20,17,15,0.06)] flex flex-col items-center gap-3.5"
    >
      <div className="w-full flex items-center justify-between gap-2">
        <h2 className="text-[15px] font-black text-[#14110F]">Nearby Radar</h2>
        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[#FFD64A] border border-[#14110F] text-[10.5px] font-extrabold text-[#14110F]">
          <MapPin className="w-3 h-3" aria-hidden="true" />
          <span>{city ? `${city} · City Mode` : 'City Mode'}</span>
        </span>
      </div>

      {/* Truthful Contract Gap Notice when distanceKm is absent */}
      {!hasAnyExactDistance ? (
        <div className="w-full rounded-[14px] border-[1.5px] border-[#EED096] bg-gradient-to-r from-[#FFF5DD] to-[#FDF6E8] px-3 py-2 text-[11.5px] text-[#6E5118] leading-snug flex items-start gap-2">
          <Info className="w-4 h-4 shrink-0 mt-0.5 text-[#C98A16]" aria-hidden="true" />
          <span>
            <strong>City-level radar:</strong> Exact distance requires backend{' '}
            <code className="font-mono text-[10.5px] bg-white/80 px-1 rounded">distanceKm</code>{' '}
            (not live yet). Pin positions below are city-mode approximations.
          </span>
        </div>
      ) : null}

      {/* Location & City Mode Privacy Primer */}
      {!primerDismissed ? (
        <div className="w-full rounded-[14px] border border-[#E7E0D5] bg-[#FAF6EF] px-3 py-2 text-[11px] text-[#6F675E] flex items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5">
            <ShieldCheck className="w-3.5 h-3.5 text-[#2E9E6B] shrink-0" aria-hidden="true" />
            <span>Foreground-only approximate city visibility (no background tracking).</span>
          </span>
          <button
            type="button"
            onClick={() => setPrimerDismissed(true)}
            className="text-[10.5px] font-extrabold text-[#14110F] underline shrink-0"
          >
            Got it
          </button>
        </div>
      ) : null}

      {/* Animated SVG Radar (Motion opted in only on prefers-reduced-motion: no-preference via CSS) */}
      <svg
        width="240"
        height="240"
        viewBox="0 0 240 240"
        role="img"
        aria-label={
          city
            ? `City-level creator radar showing ${nodes.length} active collaborators in ${city}`
            : `City-level creator radar showing ${nodes.length} collaborators`
        }
        className="w-full max-w-[260px] h-auto aspect-square"
      >
        <defs>
          <radialGradient id="cc-radar-grad" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#FFD64A" stopOpacity="0.24" />
            <stop offset="70%" stopColor="#FFD64A" stopOpacity="0.05" />
            <stop offset="100%" stopColor="#FAF6EF" stopOpacity="0" />
          </radialGradient>
          <linearGradient id="cc-radar-sweep" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#FFD64A" stopOpacity="0.48" />
            <stop offset="100%" stopColor="#FFD64A" stopOpacity="0" />
          </linearGradient>
        </defs>

        <circle cx="120" cy="120" r="106" fill="url(#cc-radar-grad)" />
        <circle cx="120" cy="120" r="102" fill="none" stroke="#E2D9CB" strokeWidth="1.5" />
        <circle
          cx="120"
          cy="120"
          r="68"
          fill="none"
          stroke="#E2D9CB"
          strokeWidth="1.3"
          strokeDasharray="4 4"
        />
        <circle
          cx="120"
          cy="120"
          r="34"
          fill="none"
          stroke="#E6A100"
          strokeWidth="1.5"
          strokeOpacity="0.55"
        />
        <line x1="120" y1="18" x2="120" y2="222" stroke="#EFE9DF" strokeWidth="1" />
        <line x1="18" y1="120" x2="222" y2="120" stroke="#EFE9DF" strokeWidth="1" />

        <path
          className="cc-radar-sweep"
          d="M120,120 L120,18 A102,102 0 0,1 208,69 Z"
          fill="url(#cc-radar-sweep)"
        />
        <circle
          className="cc-radar-pulse"
          cx="120"
          cy="120"
          r="22"
          fill="none"
          stroke="#FFD64A"
          strokeWidth="2"
        />

        {/* Center YOU pin */}
        <circle cx="120" cy="120" r="15" fill="#14110F" stroke="#FFD64A" strokeWidth="2.5" />
        <text x="120" y="123.5" textAnchor="middle" fontSize="8.5" fontWeight="900" fill="#FFD64A">
          YOU
        </text>

        {/* Interactive collaborator pins */}
        {nodes.map((node) => {
          const isSelected = selectedNode?.id === node.id;
          return (
            <g
              key={node.id}
              onClick={() => setSelectedId(node.id)}
              className="cursor-pointer"
              role="button"
              tabIndex={0}
              aria-label={`Select ${node.name} in ${node.city}`}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  setSelectedId(node.id);
                }
              }}
            >
              <circle
                cx={node.x}
                cy={node.y}
                r={isSelected ? 15.5 : 13.5}
                fill={node.pastelBg}
                stroke="#14110F"
                strokeWidth={isSelected ? 2.5 : 1.8}
              />
              <text
                x={node.x}
                y={node.y + 3.5}
                textAnchor="middle"
                fontSize="8.5"
                fontWeight="900"
                fill="#14110F"
              >
                {node.initials}
              </text>
            </g>
          );
        })}
      </svg>

      {/* Active Node Spotlight Card */}
      {selectedNode && selectedProfile ? (
        <div className="w-full rounded-[16px] border-[1.5px] border-[#E7E0D5] border-l-4 border-l-[#FFB6C8] bg-gradient-to-br from-[#FFF5F8] to-white p-3.5">
          <div className="flex items-center gap-2.5">
            {sanitizeRemoteImageUrl(selectedProfile.avatarUrl) ? (
              <img
                src={sanitizeRemoteImageUrl(selectedProfile.avatarUrl)!}
                alt={selectedProfile.name}
                className="w-9 h-9 rounded-full object-cover border-[1.5px] border-[#14110F] shrink-0"
              />
            ) : (
              <div
                className="w-9 h-9 rounded-full border-[1.5px] border-[#14110F] grid place-items-center text-[11px] font-black text-[#14110F] shrink-0"
                style={{ backgroundColor: selectedNode.pastelBg }}
              >
                {selectedNode.initials}
              </div>
            )}

            <div className="flex-1 min-w-0">
              <div className="text-[13px] font-black text-[#14110F] truncate">
                {selectedProfile.name}
              </div>
              <div className="text-[10.5px] font-bold text-[#A39A8F] truncate">
                {selectedProfile.role} ·{' '}
                {selectedNode.isCityApproximate
                  ? `${selectedProfile.city} (city-level)`
                  : `${selectedNode.distanceKm?.toFixed(1)} km`}
              </div>
            </div>

            {selectedProfile.isOnline ? (
              <span className="px-2 py-0.5 rounded-full bg-[#E7F6EE] text-[#2E9E6B] text-[10px] font-extrabold">
                Open
              </span>
            ) : null}
          </div>

          <div className="mt-3 flex items-center gap-2">
            <Link
              href={`/profile/${selectedProfile.id}`}
              className="flex-1 inline-flex items-center justify-center h-8 rounded-full bg-white border-[1.5px] border-[#14110F] text-[#14110F] text-[11.5px] font-extrabold hover:bg-[#FAF6EF]"
            >
              View Profile
            </Link>
            <button
              type="button"
              onClick={() => onSayHi?.(selectedProfile)}
              className="flex-1 inline-flex items-center justify-center h-8 rounded-full bg-[#FFD64A] border-[1.5px] border-[#14110F] text-[#14110F] text-[11.5px] font-extrabold hover:bg-[#F0C52F]"
            >
              Say Hi →
            </button>
          </div>
        </div>
      ) : (
        <p className="text-[12px] text-[#6F675E] text-center">
          No active collaborators visible in this city filter yet.
        </p>
      )}
    </aside>
  );
}
