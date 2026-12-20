"use client";

import React, { useState } from "react";
import type { LabelCountValueDto, MonthlyGrowthPointDto } from "@/types/crm";

const PALETTE = [
  "#10b981", // emerald
  "#3b82f6", // blue
  "#8b5cf6", // violet
  "#f59e0b", // amber
  "#ec4899", // pink
  "#06b6d4", // cyan
  "#64748b", // slate
];

export function GrowthTrendChart({
  data,
  emptyLabel = "Aucune donnée disponible",
}: {
  data: MonthlyGrowthPointDto[];
  emptyLabel?: string;
}) {
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);

  if (!data || data.length === 0) {
    return (
      <div className="h-56 flex items-center justify-center text-sm text-muted-foreground">
        {emptyLabel}
      </div>
    );
  }

  const maxVal = Math.max(
    1,
    ...data.map((d) => Math.max(d.newCustomers, d.conversions, d.cumulativeTotal))
  );
  const width = 560;
  const height = 210;
  const padX = 36;
  const padTop = 20;
  const padBottom = 32;
  const plotW = width - padX * 2;
  const plotH = height - padTop - padBottom;

  const getX = (i: number) =>
    data.length === 1 ? padX + plotW / 2 : padX + (i / (data.length - 1)) * plotW;
  const getY = (val: number) => padTop + plotH - (val / maxVal) * plotH;

  const linePoints = data.map((d, i) => `${getX(i)},${getY(d.cumulativeTotal)}`).join(" ");
  const areaPath = `M ${getX(0)},${padTop + plotH} L ${data
    .map((d, i) => `${getX(i)},${getY(d.cumulativeTotal)}`)
    .join(" L ")} L ${getX(data.length - 1)},${padTop + plotH} Z`;

  return (
    <div className="w-full">
      <div className="flex items-center justify-end gap-4 text-xs text-muted-foreground mb-2">
        <span className="flex items-center gap-1.5">
          <span className="w-2.5 h-2.5 rounded-full bg-emerald-500" />
          Cumul clients
        </span>
        <span className="flex items-center gap-1.5">
          <span className="w-2.5 h-2.5 rounded-sm bg-blue-500/80" />
          Nouveaux / mois
        </span>
        <span className="flex items-center gap-1.5">
          <span className="w-2.5 h-2.5 rounded-sm bg-violet-500/80" />
          Conversions
        </span>
      </div>
      <div className="relative w-full overflow-x-auto">
        <svg viewBox={`0 0 ${width} ${height}`} className="w-full h-56 overflow-visible">
          <defs>
            <linearGradient id="crmGrowthFill" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#10b981" stopOpacity="0.28" />
              <stop offset="100%" stopColor="#10b981" stopOpacity="0.02" />
            </linearGradient>
          </defs>

          {[0, 0.25, 0.5, 0.75, 1].map((ratio, idx) => {
            const y = padTop + plotH * (1 - ratio);
            const label = Math.round(maxVal * ratio);
            return (
              <g key={idx}>
                <line
                  x1={padX}
                  x2={width - padX}
                  y1={y}
                  y2={y}
                  stroke="var(--chart-grid)"
                  strokeDasharray="3 3"
                />
                <text
                  x={padX - 8}
                  y={y + 4}
                  textAnchor="end"
                  fontSize="10"
                  fill="var(--chart-text)"
                >
                  {label}
                </text>
              </g>
            );
          })}

          <path d={areaPath} fill="url(#crmGrowthFill)" />
          <polyline
            fill="none"
            stroke="#10b981"
            strokeWidth="2.5"
            strokeLinecap="round"
            strokeLinejoin="round"
            points={linePoints}
          />

          {data.map((d, i) => {
            const cx = getX(i);
            const cy = getY(d.cumulativeTotal);
            const newBarH = (d.newCustomers / maxVal) * plotH;
            const convBarH = (d.conversions / maxVal) * plotH;
            const isHovered = hoveredIdx === i;

            return (
              <g
                key={d.month}
                onMouseEnter={() => setHoveredIdx(i)}
                onMouseLeave={() => setHoveredIdx(null)}
                className="cursor-pointer"
              >
                <rect
                  x={cx - 11}
                  y={padTop + plotH - newBarH}
                  width="9"
                  height={Math.max(2, newBarH)}
                  rx="2"
                  fill="#3b82f6"
                  opacity={isHovered ? 1 : 0.75}
                />
                <rect
                  x={cx + 2}
                  y={padTop + plotH - convBarH}
                  width="9"
                  height={Math.max(2, convBarH)}
                  rx="2"
                  fill="#8b5cf6"
                  opacity={isHovered ? 1 : 0.75}
                />
                <circle
                  cx={cx}
                  cy={cy}
                  r={isHovered ? 5.5 : 4}
                  fill="#10b981"
                  stroke="var(--card)"
                  strokeWidth="2"
                />
                <text
                  x={cx}
                  y={height - 10}
                  textAnchor="middle"
                  fontSize="11"
                  fill="var(--chart-text)"
                >
                  {d.month.slice(5)}/{d.month.slice(2, 4)}
                </text>
              </g>
            );
          })}
        </svg>

        {hoveredIdx !== null && data[hoveredIdx] && (
          <div className="mt-1 flex items-center justify-center gap-4 text-xs bg-secondary/70 border border-border rounded-lg py-1.5 px-3 font-mono tabular-nums">
            <span className="font-semibold text-foreground">{data[hoveredIdx].month}</span>
            <span className="text-emerald-600 dark:text-emerald-400">
              Total: {data[hoveredIdx].cumulativeTotal}
            </span>
            <span className="text-blue-600 dark:text-blue-400">
              Nouveaux: +{data[hoveredIdx].newCustomers}
            </span>
            <span className="text-violet-600 dark:text-violet-400">
              Conversions: {data[hoveredIdx].conversions}
            </span>
          </div>
        )}
      </div>
    </div>
  );
}

export function HorizontalBarChart({
  data,
  valueFormatter,
  labelMap,
  colorByIndex = true,
  emptyLabel = "Aucune donnée",
}: {
  data: LabelCountValueDto[];
  valueFormatter?: (item: LabelCountValueDto) => string;
  labelMap?: Record<string, string>;
  colorByIndex?: boolean;
  emptyLabel?: string;
}) {
  if (!data || data.length === 0) {
    return (
      <div className="h-48 flex items-center justify-center text-sm text-muted-foreground">
        {emptyLabel}
      </div>
    );
  }

  const maxVal = Math.max(1, ...data.map((d) => (d.value > 0 ? d.value : d.count)));

  return (
    <div className="space-y-3">
      {data.map((item, idx) => {
        const metric = item.value > 0 ? item.value : item.count;
        const pct = Math.max(metric > 0 ? 4 : 0, Math.round((metric / maxVal) * 100));
        const color = colorByIndex ? PALETTE[idx % PALETTE.length] : "#10b981";
        const displayLabel = labelMap?.[item.label] ?? item.label;

        return (
          <div key={item.label} className="space-y-1">
            <div className="flex items-center justify-between text-xs gap-2">
              <span className="font-medium text-foreground truncate">{displayLabel}</span>
              <span className="font-mono tabular-nums text-muted-foreground shrink-0">
                {valueFormatter ? valueFormatter(item) : `${item.count}`}
              </span>
            </div>
            <div className="h-2.5 w-full rounded-full bg-secondary overflow-hidden">
              <div
                className="h-full rounded-full transition-[width] duration-500"
                style={{ width: `${pct}%`, backgroundColor: color }}
              />
            </div>
          </div>
        );
      })}
    </div>
  );
}

export function DonutChart({
  data,
  labelMap,
  emptyLabel = "Aucune donnée",
}: {
  data: LabelCountValueDto[];
  labelMap?: Record<string, string>;
  emptyLabel?: string;
}) {
  const nonZero = (data || []).filter((d) => d.count > 0);
  const total = nonZero.reduce((sum, d) => sum + d.count, 0);

  if (total === 0) {
    return (
      <div className="h-48 flex items-center justify-center text-sm text-muted-foreground">
        {emptyLabel}
      </div>
    );
  }

  const radius = 56;
  const circumference = 2 * Math.PI * radius;
  const segments = nonZero.reduce<
    { label: string; dash: number; offset: number; color: string }[]
  >((acc, item, idx) => {
    const prev = acc[acc.length - 1];
    const currentOffset = prev ? prev.offset + prev.dash : 0;
    const dash = (item.count / total) * circumference;
    acc.push({
      label: item.label,
      dash,
      offset: currentOffset,
      color: PALETTE[idx % PALETTE.length],
    });
    return acc;
  }, []);

  return (
    <div className="flex flex-col sm:flex-row items-center gap-6">
      <div className="relative w-36 h-36 shrink-0">
        <svg viewBox="0 0 140 140" className="w-full h-full -rotate-90">
          {segments.map((seg) => (
            <circle
              key={seg.label}
              cx="70"
              cy="70"
              r={radius}
              fill="transparent"
              stroke={seg.color}
              strokeWidth="16"
              strokeDasharray={`${seg.dash} ${circumference - seg.dash}`}
              strokeDashoffset={-seg.offset}
            />
          ))}
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center">
          <span className="text-2xl font-bold font-mono tabular-nums text-foreground">{total}</span>
          <span className="text-[10px] uppercase tracking-wider text-muted-foreground">Total</span>
        </div>
      </div>

      <div className="flex-1 w-full space-y-2">
        {nonZero.map((item, idx) => {
          const pct = Math.round((item.count / total) * 100);
          return (
            <div key={item.label} className="flex items-center justify-between text-xs gap-2">
              <span className="flex items-center gap-2 min-w-0">
                <span
                  className="w-2.5 h-2.5 rounded-full shrink-0"
                  style={{ backgroundColor: PALETTE[idx % PALETTE.length] }}
                />
                <span className="text-foreground truncate">
                  {labelMap?.[item.label] ?? item.label}
                </span>
              </span>
              <span className="font-mono tabular-nums text-muted-foreground shrink-0">
                {item.count} ({pct}%)
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}
