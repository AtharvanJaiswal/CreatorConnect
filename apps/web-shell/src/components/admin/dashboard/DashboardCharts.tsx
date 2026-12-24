'use client';

import React, { useId, useMemo, useState } from 'react';
import { Lock } from 'lucide-react';
import {
  formatShortInr,
  type GmvRevenueBucket,
  type RoleSplitBreakdown,
  type SparklinePoint,
  type UserGrowthBucket,
} from '../../../lib/admin-dashboard-analytics';

type SparklineTone = 'charcoal' | 'emerald' | 'blue' | 'coral';

const SPARKLINE_COLORS: Record<
  SparklineTone,
  { stroke: string; fillStart: string; fillEnd: string }
> = {
  charcoal: {
    stroke: '#2F2C27',
    fillStart: 'rgba(47, 44, 39, 0.28)',
    fillEnd: 'rgba(47, 44, 39, 0.02)',
  },
  emerald: {
    stroke: '#2E9E6B',
    fillStart: 'rgba(46, 158, 107, 0.26)',
    fillEnd: 'rgba(46, 158, 107, 0.02)',
  },
  blue: {
    stroke: '#2B73C2',
    fillStart: 'rgba(43, 115, 194, 0.24)',
    fillEnd: 'rgba(43, 115, 194, 0.02)',
  },
  coral: {
    stroke: '#D95D43',
    fillStart: 'rgba(217, 93, 67, 0.26)',
    fillEnd: 'rgba(217, 93, 67, 0.02)',
  },
};

function buildSmoothPath(points: Array<{ x: number; y: number }>): string {
  const first = points[0];
  if (!first) return '';
  if (points.length === 1) return `M ${first.x.toFixed(2)} ${first.y.toFixed(2)}`;
  let d = `M ${first.x.toFixed(2)} ${first.y.toFixed(2)}`;
  for (let i = 0; i < points.length - 1; i++) {
    const p0 = points[Math.max(0, i - 1)] ?? first;
    const p1 = points[i] ?? first;
    const p2 = points[i + 1] ?? p1;
    const p3 = points[Math.min(points.length - 1, i + 2)] ?? p2;
    const cp1x = p1.x + (p2.x - p0.x) / 6;
    const cp1y = p1.y + (p2.y - p0.y) / 6;
    const cp2x = p2.x - (p3.x - p1.x) / 6;
    const cp2y = p2.y - (p3.y - p1.y) / 6;
    d += ` C ${cp1x.toFixed(2)} ${cp1y.toFixed(2)}, ${cp2x.toFixed(2)} ${cp2y.toFixed(2)}, ${p2.x.toFixed(2)} ${p2.y.toFixed(2)}`;
  }
  return d;
}

export function KpiSparkline({
  points,
  tone,
  ariaLabel,
  loading = false,
  unavailable = false,
}: {
  points: SparklinePoint[];
  tone: SparklineTone;
  ariaLabel: string;
  loading?: boolean;
  unavailable?: boolean;
}) {
  const gradId = useId();
  const palette = SPARKLINE_COLORS[tone];
  const width = 220;
  const height = 40;
  const padY = 4;

  const { linePath, areaPath } = useMemo(() => {
    if (points.length === 0) {
      const flatY = height - padY;
      return {
        linePath: `M 0 ${flatY} L ${width} ${flatY}`,
        areaPath: `M 0 ${flatY} L ${width} ${flatY} L ${width} ${height} L 0 ${height} Z`,
      };
    }

    const values = points.map((p) => p.value);
    const min = Math.min(...values);
    const max = Math.max(...values);
    const span = max - min;

    const coords = points.map((p, idx) => {
      const x = points.length === 1 ? width / 2 : (idx / (points.length - 1)) * width;
      const ratio = span === 0 ? (max > 0 ? 0.55 : 0.05) : (p.value - min) / span;
      const y = height - padY - ratio * (height - padY * 2);
      return { x, y };
    });

    const line = buildSmoothPath(coords);
    const firstCoord = coords[0];
    const lastCoord = coords[coords.length - 1];
    const area =
      firstCoord && lastCoord
        ? `${line} L ${lastCoord.x.toFixed(2)} ${height} L ${firstCoord.x.toFixed(2)} ${height} Z`
        : '';
    return { linePath: line, areaPath: area };
  }, [points]);

  if (loading) {
    return (
      <div
        className="h-10 w-full rounded bg-[#F5F1E9] animate-pulse"
        aria-label={`${ariaLabel} loading`}
      />
    );
  }

  if (unavailable) {
    return (
      <div
        className="h-10 w-full flex items-center text-[11px] text-[#8E877B]"
        aria-label={`${ariaLabel} unavailable`}
      >
        <div className="w-full border-b border-dashed border-[#DDD6C8]" />
      </div>
    );
  }

  return (
    <svg
      viewBox={`0 0 ${width} ${height}`}
      preserveAspectRatio="none"
      className="w-full h-10 overflow-visible"
      role="img"
      aria-label={ariaLabel}
    >
      <defs>
        <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={palette.fillStart} />
          <stop offset="100%" stopColor={palette.fillEnd} />
        </linearGradient>
      </defs>
      <path d={areaPath} fill={`url(#${gradId})`} />
      <path
        d={linePath}
        fill="none"
        stroke={palette.stroke}
        strokeWidth="1.75"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function niceUpperBound(rawMax: number, fallback: number): number {
  if (!Number.isFinite(rawMax) || rawMax <= 0) return fallback;
  const magnitude = Math.pow(10, Math.floor(Math.log10(rawMax)));
  const fraction = rawMax / magnitude;
  let niceFraction = 1;
  if (fraction <= 1.2) niceFraction = 1.2;
  else if (fraction <= 1.5) niceFraction = 1.5;
  else if (fraction <= 2) niceFraction = 2;
  else if (fraction <= 3) niceFraction = 3;
  else if (fraction <= 4.5) niceFraction = 4.5;
  else if (fraction <= 6) niceFraction = 6;
  else if (fraction <= 8) niceFraction = 8;
  else niceFraction = 10;
  return Math.max(fallback, Math.ceil(niceFraction * magnitude));
}

function pickTickIndices(length: number, maxTicks: number): number[] {
  if (length <= 0) return [];
  if (length <= maxTicks) return Array.from({ length }, (_, i) => i);
  const indices: number[] = [];
  for (let t = 0; t < maxTicks; t++) {
    const idx = Math.round((t / (maxTicks - 1)) * (length - 1));
    if (!indices.includes(idx)) indices.push(idx);
  }
  return indices;
}

export function GmvRevenueChart({
  buckets,
  loading,
  permitted,
}: {
  buckets: GmvRevenueBucket[];
  loading: boolean;
  permitted: boolean;
}) {
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);

  const width = 620;
  const height = 228;
  const margin = { top: 16, right: 54, bottom: 28, left: 52 };
  const plotW = width - margin.left - margin.right;
  const plotH = height - margin.top - margin.bottom;

  const { maxGmv, gmvTicks, feeTicks, bars, feePath, xTickIndices, hasAnyData } = useMemo(() => {
    const peakGmv = Math.max(0, ...buckets.map((b) => b.gmvInr));
    const peakFee = Math.max(0, ...buckets.map((b) => b.feeInr));
    const upperGmv = niceUpperBound(peakGmv, 4500);
    const upperFee = niceUpperBound(peakFee, 450);

    const gTicks = [0, 1, 2, 3].map((step) => Math.round((upperGmv / 3) * step));
    const fTicks = [0, 1, 2, 3].map((step) => Math.round((upperFee / 3) * step));

    const n = Math.max(1, buckets.length);
    const slotW = plotW / n;
    const barW = Math.max(4, Math.min(20, slotW * 0.62));

    const barItems = buckets.map((b, i) => {
      const cx = margin.left + i * slotW + slotW / 2;
      const barH = b.gmvInr > 0 ? Math.max(3, (b.gmvInr / upperGmv) * plotH) : 0;
      const barY = margin.top + plotH - barH;
      const feeH = b.feeInr > 0 ? Math.max(2, (b.feeInr / upperFee) * plotH) : 0;
      const feeY = margin.top + plotH - feeH;
      return {
        index: i,
        cx,
        barX: cx - barW / 2,
        barW,
        barY,
        barH,
        feeY,
        slotX: margin.left + i * slotW,
        slotW,
        bucket: b,
      };
    });

    const line = buildSmoothPath(barItems.map((item) => ({ x: item.cx, y: item.feeY })));
    return {
      maxGmv: upperGmv,
      gmvTicks: gTicks,
      feeTicks: fTicks,
      bars: barItems,
      feePath: line,
      xTickIndices: pickTickIndices(buckets.length, 6),
      hasAnyData: buckets.some((b) => b.gmvMinor > 0),
    };
  }, [buckets, plotH, plotW, margin.left, margin.top]);

  if (!permitted) {
    return (
      <div className="h-[228px] rounded-[12px] border border-dashed border-[#E6E0D4] bg-[#FAF7F1] flex flex-col items-center justify-center px-6 text-center">
        <Lock className="w-5 h-5 text-[#8E877B] mb-2" />
        <p className="text-xs font-medium text-[#544F47]">Payment ledger chart restricted</p>
        <p className="text-[11px] text-[#8E877B] mt-1">
          Requires <code className="font-mono-code">payments.read</code> permission to plot daily
          GMV &amp; platform fee series.
        </p>
      </div>
    );
  }

  if (loading) {
    return (
      <div
        className="h-[228px] rounded-[12px] bg-[#F7F3EA] flex items-end gap-2 px-6 pb-8 pt-6 animate-pulse"
        aria-label="GMV chart loading"
      >
        {Array.from({ length: 18 }).map((_, i) => (
          <div
            key={i}
            className="flex-1 rounded-t bg-[#E7DFCF]"
            style={{ height: `${25 + ((i * 19) % 60)}%` }}
          />
        ))}
      </div>
    );
  }

  const activeBar = hoveredIdx !== null ? bars[hoveredIdx] : null;

  return (
    <div className="relative select-none">
      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="w-full h-[228px] overflow-visible"
        role="img"
        aria-label="GMV Liquidity and Platform Fee Revenue chart"
      >
        {/* Horizontal gridlines + Y-axis labels */}
        {gmvTicks.map((gVal, idx) => {
          const y = margin.top + plotH - (gVal / maxGmv) * plotH;
          const fVal = feeTicks[idx] ?? 0;
          return (
            <g key={idx}>
              <line
                x1={margin.left}
                x2={width - margin.right}
                y1={y}
                y2={y}
                stroke={idx === 0 ? '#DDD6C8' : '#EFECE4'}
                strokeWidth="1"
              />
              <text
                x={margin.left - 8}
                y={y + 3}
                textAnchor="end"
                className="fill-[#7A746B] text-[10px]"
              >
                {formatShortInr(gVal)}
              </text>
              <text
                x={width - margin.right + 8}
                y={y + 3}
                textAnchor="start"
                className="fill-[#9E7823] text-[10px]"
              >
                {formatShortInr(fVal)}
              </text>
            </g>
          );
        })}

        {/* Vertical GMV bars */}
        {bars.map((bar) => (
          <g key={bar.bucket.key}>
            {bar.barH > 0 && (
              <rect
                x={bar.barX}
                y={bar.barY}
                width={bar.barW}
                height={bar.barH}
                rx={Math.min(3, bar.barW / 2)}
                fill={hoveredIdx === bar.index ? '#36312B' : '#14110F'}
                className="transition-colors duration-150"
              />
            )}
            <rect
              x={bar.slotX}
              y={margin.top}
              width={bar.slotW}
              height={plotH}
              fill="transparent"
              className="cursor-crosshair"
              onMouseEnter={() => setHoveredIdx(bar.index)}
              onMouseLeave={() => setHoveredIdx((prev) => (prev === bar.index ? null : prev))}
            />
          </g>
        ))}

        {/* Platform fee revenue spline curve */}
        {feePath && (
          <path
            d={feePath}
            fill="none"
            stroke="#C98A16"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            className="pointer-events-none"
          />
        )}

        {/* Active hover indicator */}
        {activeBar && (
          <g className="pointer-events-none">
            <line
              x1={activeBar.cx}
              x2={activeBar.cx}
              y1={margin.top}
              y2={margin.top + plotH}
              stroke="#C98A16"
              strokeWidth="1"
              strokeDasharray="3 3"
            />
            <circle
              cx={activeBar.cx}
              cy={activeBar.feeY}
              r="3.5"
              fill="#C98A16"
              stroke="#FFFFFF"
              strokeWidth="1.5"
            />
          </g>
        )}

        {/* X-axis ticks */}
        {xTickIndices.map((idx) => {
          const item = bars[idx];
          if (!item) return null;
          return (
            <text
              key={item.bucket.key}
              x={item.cx}
              y={height - 6}
              textAnchor="middle"
              className="fill-[#7A746B] text-[10px]"
            >
              {item.bucket.label}
            </text>
          );
        })}
      </svg>

      {!hasAnyData && (
        <div className="pointer-events-none absolute inset-x-14 top-1/2 -translate-y-1/2 text-center">
          <span className="inline-block rounded-full bg-[#FAF6EF]/95 border border-[#E6E0D4] px-3 py-1 text-[11px] font-medium text-[#7A746B]">
            No settled payments recorded in this period
          </span>
        </div>
      )}

      {activeBar && (
        <div
          className="pointer-events-none absolute top-2 z-10 rounded-[10px] border border-[#2C2722] bg-[#14110F] px-3 py-2 text-[11px] text-[#FAF6EF] shadow-lg"
          style={{
            left: `${Math.min(72, Math.max(8, (activeBar.cx / width) * 100))}%`,
            transform: 'translateX(-50%)',
          }}
        >
          <p className="font-semibold text-[#FFD64A]">{activeBar.bucket.fullDateLabel}</p>
          <div className="mt-1 space-y-0.5 tabular-nums">
            <p>GMV: {formatShortInr(activeBar.bucket.gmvInr)}</p>
            <p>
              Platform Fee: {formatShortInr(activeBar.bucket.feeInr)} (
              {activeBar.bucket.feeRatePercent}%)
            </p>
            <p className="text-[#C7BFA9]">
              {activeBar.bucket.transactionCount} settled payment
              {activeBar.bucket.transactionCount === 1 ? '' : 's'}
            </p>
          </div>
        </div>
      )}
    </div>
  );
}

export function UserGrowthChart({
  buckets,
  loading,
  permitted,
}: {
  buckets: UserGrowthBucket[];
  loading: boolean;
  permitted: boolean;
}) {
  const gradId = useId();
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);

  const width = 620;
  const height = 228;
  const margin = { top: 16, right: 20, bottom: 28, left: 42 };
  const plotW = width - margin.left - margin.right;
  const plotH = height - margin.top - margin.bottom;

  const { minY, maxY, yTicks, points, totalPath, totalAreaPath, activePath, xTickIndices } =
    useMemo(() => {
      const allVals = buckets.flatMap((b) => [b.totalUsers, b.activeUsers]);
      const rawMin = allVals.length > 0 ? Math.min(...allVals) : 0;
      const rawMax = allVals.length > 0 ? Math.max(...allVals) : 10;

      const padding = Math.max(2, Math.ceil((rawMax - rawMin) * 0.18));
      const yLo = Math.max(0, Math.floor((rawMin - padding) / 2) * 2);
      const yHi = Math.max(yLo + 4, Math.ceil((rawMax + padding) / 2) * 2);
      const span = Math.max(1, yHi - yLo);

      const ticks = [0, 1, 2, 3].map((step) => Math.round(yLo + (span * step) / 3));

      const n = Math.max(1, buckets.length);
      const slotW = plotW / n;

      const pts = buckets.map((b, i) => {
        const x =
          buckets.length === 1
            ? margin.left + plotW / 2
            : margin.left + (i / (buckets.length - 1)) * plotW;
        const totalY = margin.top + plotH - ((b.totalUsers - yLo) / span) * plotH;
        const activeY = margin.top + plotH - ((b.activeUsers - yLo) / span) * plotH;
        return {
          index: i,
          x,
          totalY,
          activeY,
          slotX: margin.left + i * slotW,
          slotW,
          bucket: b,
        };
      });

      const tLine = buildSmoothPath(pts.map((p) => ({ x: p.x, y: p.totalY })));
      const aLine = buildSmoothPath(pts.map((p) => ({ x: p.x, y: p.activeY })));
      const baselineY = margin.top + plotH;
      const firstPt = pts[0];
      const lastPt = pts[pts.length - 1];
      const tArea =
        firstPt && lastPt
          ? `${tLine} L ${lastPt.x.toFixed(2)} ${baselineY} L ${firstPt.x.toFixed(2)} ${baselineY} Z`
          : '';

      return {
        minY: yLo,
        maxY: yHi,
        yTicks: ticks,
        points: pts,
        totalPath: tLine,
        totalAreaPath: tArea,
        activePath: aLine,
        xTickIndices: pickTickIndices(buckets.length, 6),
      };
    }, [buckets, plotH, plotW, margin.left, margin.top]);

  if (!permitted) {
    return (
      <div className="h-[228px] rounded-[12px] border border-dashed border-[#E6E0D4] bg-[#FAF7F1] flex flex-col items-center justify-center px-6 text-center">
        <Lock className="w-5 h-5 text-[#8E877B] mb-2" />
        <p className="text-xs font-medium text-[#544F47]">User growth trajectory restricted</p>
        <p className="text-[11px] text-[#8E877B] mt-1">
          Requires <code className="font-mono-code">users.read</code> permission to chart account
          growth &amp; active ratio.
        </p>
      </div>
    );
  }

  if (loading) {
    return (
      <div
        className="h-[228px] rounded-[12px] bg-[#F7F3EA] animate-pulse"
        aria-label="User growth chart loading"
      />
    );
  }

  const activePoint = hoveredIdx !== null ? points[hoveredIdx] : null;
  const span = Math.max(1, maxY - minY);

  return (
    <div className="relative select-none">
      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="w-full h-[228px] overflow-visible"
        role="img"
        aria-label="User Growth and Active Ratio chart"
      >
        <defs>
          <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="rgba(46, 158, 107, 0.25)" />
            <stop offset="100%" stopColor="rgba(43, 115, 194, 0.03)" />
          </linearGradient>
        </defs>

        {yTicks.map((val, idx) => {
          const y = margin.top + plotH - ((val - minY) / span) * plotH;
          return (
            <g key={idx}>
              <line
                x1={margin.left}
                x2={width - margin.right}
                y1={y}
                y2={y}
                stroke={idx === 0 ? '#DDD6C8' : '#EFECE4'}
                strokeWidth="1"
              />
              <text
                x={margin.left - 8}
                y={y + 3}
                textAnchor="end"
                className="fill-[#7A746B] text-[10px]"
              >
                {val}
              </text>
            </g>
          );
        })}

        {totalAreaPath && <path d={totalAreaPath} fill={`url(#${gradId})`} />}

        {totalPath && (
          <path
            d={totalPath}
            fill="none"
            stroke="#2E9E6B"
            strokeWidth="2.25"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        )}

        {activePath && (
          <path
            d={activePath}
            fill="none"
            stroke="#2B73C2"
            strokeWidth="2"
            strokeDasharray="4 4"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        )}

        {points.map((pt) => (
          <rect
            key={pt.bucket.key}
            x={pt.slotX}
            y={margin.top}
            width={pt.slotW}
            height={plotH}
            fill="transparent"
            className="cursor-crosshair"
            onMouseEnter={() => setHoveredIdx(pt.index)}
            onMouseLeave={() => setHoveredIdx((prev) => (prev === pt.index ? null : prev))}
          />
        ))}

        {activePoint && (
          <g className="pointer-events-none">
            <line
              x1={activePoint.x}
              x2={activePoint.x}
              y1={margin.top}
              y2={margin.top + plotH}
              stroke="#2E9E6B"
              strokeWidth="1"
              strokeDasharray="3 3"
            />
            <circle
              cx={activePoint.x}
              cy={activePoint.totalY}
              r="3.5"
              fill="#2E9E6B"
              stroke="#FFFFFF"
              strokeWidth="1.5"
            />
            <circle
              cx={activePoint.x}
              cy={activePoint.activeY}
              r="3.5"
              fill="#2B73C2"
              stroke="#FFFFFF"
              strokeWidth="1.5"
            />
          </g>
        )}

        {xTickIndices.map((idx) => {
          const item = points[idx];
          if (!item) return null;
          return (
            <text
              key={item.bucket.key}
              x={item.x}
              y={height - 6}
              textAnchor="middle"
              className="fill-[#7A746B] text-[10px]"
            >
              {item.bucket.label}
            </text>
          );
        })}
      </svg>

      {activePoint && (
        <div
          className="pointer-events-none absolute top-2 z-10 rounded-[10px] border border-[#2C2722] bg-[#14110F] px-3 py-2 text-[11px] text-[#FAF6EF] shadow-lg"
          style={{
            left: `${Math.min(72, Math.max(8, (activePoint.x / width) * 100))}%`,
            transform: 'translateX(-50%)',
          }}
        >
          <p className="font-semibold text-[#FFD64A]">{activePoint.bucket.fullDateLabel}</p>
          <div className="mt-1 space-y-0.5 tabular-nums">
            <p className="text-[#7BE0AD]">
              Total Users: {activePoint.bucket.totalUsers.toLocaleString('en-IN')}
            </p>
            <p className="text-[#8EC5FF]">
              Active Users: {activePoint.bucket.activeUsers.toLocaleString('en-IN')} (
              {activePoint.bucket.activeRatioPercent}%)
            </p>
            {activePoint.bucket.newUsers > 0 && (
              <p className="text-[#C7BFA9]">+{activePoint.bucket.newUsers} registered</p>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

export function UserRoleDonutChart({
  split,
  loading,
}: {
  split: RoleSplitBreakdown;
  loading: boolean;
}) {
  const size = 148;
  const strokeWidth = 22;
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;

  const segments = useMemo(() => {
    const raw = [
      { key: 'creators', label: 'Creators', value: split.creators, color: '#14110F' },
      { key: 'brands', label: 'Brands', value: split.brands, color: '#B3831D' },
      { key: 'admins', label: 'Admins', value: split.admins, color: '#6E6A63' },
      { key: 'other', label: 'Unassigned', value: split.other, color: '#D8D1C4' },
    ].filter((s) => s.value > 0);

    const sum = raw.reduce((acc, s) => acc + s.value, 0);
    if (sum === 0) return [];

    let offset = 0;
    return raw.map((seg) => {
      const length = (seg.value / sum) * circumference;
      const gap = raw.length > 1 ? Math.min(3, length * 0.12) : 0;
      const dashLength = Math.max(1, length - gap);
      const dashOffset = -offset;
      offset += length;
      return {
        ...seg,
        dashArray: `${dashLength.toFixed(2)} ${(circumference - dashLength).toFixed(2)}`,
        dashOffset: dashOffset.toFixed(2),
      };
    });
  }, [split, circumference]);

  if (loading) {
    return (
      <div className="flex items-center gap-6 py-2">
        <div className="w-[148px] h-[148px] rounded-full border-[18px] border-[#EFECE4] animate-pulse shrink-0" />
        <div className="flex-1 space-y-2.5">
          {[1, 2, 3, 4].map((n) => (
            <div key={n} className="h-4 rounded bg-[#F5F1E9] animate-pulse" />
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col sm:flex-row sm:items-center gap-5">
      <div className="relative w-[148px] h-[148px] mx-auto sm:mx-0 shrink-0">
        <svg
          viewBox={`0 0 ${size} ${size}`}
          className="w-full h-full -rotate-90"
          role="img"
          aria-label={`User Role Distribution total ${split.totalUsers} users`}
        >
          <circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            fill="none"
            stroke="#EFECE4"
            strokeWidth={strokeWidth}
          />
          {segments.map((seg) => (
            <circle
              key={seg.key}
              cx={size / 2}
              cy={size / 2}
              r={radius}
              fill="none"
              stroke={seg.color}
              strokeWidth={strokeWidth}
              strokeDasharray={seg.dashArray}
              strokeDashoffset={seg.dashOffset}
            />
          ))}
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
          <span className="text-2xl font-bold text-[#14110F] tabular-nums leading-none">
            {split.totalUsers.toLocaleString('en-IN')}
          </span>
          <span className="text-[11px] font-medium text-[#7A746B] mt-1">Users</span>
        </div>
      </div>

      <div className="flex-1 space-y-2.5 text-sm">
        <div className="flex items-center justify-between gap-3">
          <span className="flex items-center gap-2 text-[#14110F]">
            <span className="w-2.5 h-2.5 rounded-full bg-[#14110F] shrink-0" />
            Creators
          </span>
          <span className="font-semibold text-[#14110F] tabular-nums">
            {split.creators.toLocaleString('en-IN')}
          </span>
        </div>
        <div className="flex items-center justify-between gap-3">
          <span className="flex items-center gap-2 text-[#14110F]">
            <span className="w-2.5 h-2.5 rounded-full bg-[#B3831D] shrink-0" />
            Brands
          </span>
          <span className="font-semibold text-[#14110F] tabular-nums">
            {split.brands.toLocaleString('en-IN')}
          </span>
        </div>
        <div className="flex items-center justify-between gap-3">
          <span className="flex items-center gap-2 text-[#14110F]">
            <span className="w-2.5 h-2.5 rounded-full bg-[#6E6A63] shrink-0" />
            Admins
          </span>
          <span className="font-semibold text-[#14110F] tabular-nums">
            {split.admins.toLocaleString('en-IN')}
          </span>
        </div>
        {split.other > 0 && (
          <div className="flex items-center justify-between gap-3">
            <span className="flex items-center gap-2 text-[#544F47]">
              <span className="w-2.5 h-2.5 rounded-full bg-[#D8D1C4] shrink-0" />
              Unassigned
            </span>
            <span className="font-semibold text-[#544F47] tabular-nums">
              {split.other.toLocaleString('en-IN')}
            </span>
          </div>
        )}
        <div className="pt-1 border-t border-[#EFECE4] flex items-center justify-between gap-3">
          <span className="flex items-center gap-2 text-[#14110F]">
            <span className="w-2.5 h-2.5 rounded-full bg-[#2E9E6B] shrink-0" />
            Verified
          </span>
          <span className="font-semibold text-[#14110F] tabular-nums">
            {split.verifiedPercent !== null ? `${split.verifiedPercent}%` : '—'}
          </span>
        </div>
      </div>
    </div>
  );
}
