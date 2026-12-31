"use client";

import React, { useMemo, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { format, parseISO } from "date-fns";
import type { WeightLog } from "@/lib/health";

const DATE_PATTERNS: Record<string, { full: string; short: string }> = {
  vi: { full: "dd/MM/yyyy", short: "dd/MM" },
  en: { full: "MMM d, yyyy", short: "MMM d" },
  zh: { full: "yyyy年M月d日", short: "M月d日" },
};

export function formatLogDate(
  iso: string,
  locale: string,
  style: "full" | "short" = "full"
): string {
  return format(parseISO(iso), (DATE_PATTERNS[locale] ?? DATE_PATTERNS.vi)[style]);
}

export function WeightTrendChart({
  logs,
  targetWeightKg,
}: {
  logs: WeightLog[];
  targetWeightKg: number | null;
}) {
  const t = useTranslations("Health");
  const locale = useLocale();
  const [selectedIdx, setSelectedIdx] = useState<number | null>(null);

  // Show up to last 30 weigh-ins in chronological order (oldest -> newest)
  const points = useMemo(() => {
    return [...logs]
      .sort((a, b) => a.date.localeCompare(b.date))
      .slice(-30);
  }, [logs]);

  if (points.length === 0) {
    return (
      <div className="h-48 rounded-2xl bg-white/60 border border-dashed border-amber-200/80 flex flex-col items-center justify-center text-center px-4">
        <span className="text-2xl mb-1">⚖️</span>
        <p className="text-xs font-bold text-theme-text/65">
          {t("chartEmpty")}
        </p>
      </div>
    );
  }

  const width = 560;
  const height = 200;
  const padL = 42;
  const padR = 18;
  const padT = 18;
  const padB = 28;
  const innerW = width - padL - padR;
  const innerH = height - padT - padB;

  const allValues = points.map((p) => p.weightKg);
  if (targetWeightKg !== null) allValues.push(targetWeightKg);

  const rawMin = Math.min(...allValues);
  const rawMax = Math.max(...allValues);
  const span = Math.max(2, rawMax - rawMin);
  const minY = Math.floor((rawMin - span * 0.15) * 10) / 10;
  const maxY = Math.ceil((rawMax + span * 0.15) * 10) / 10;

  const xFor = (idx: number) => {
    if (points.length === 1) return padL + innerW / 2;
    return padL + (idx / (points.length - 1)) * innerW;
  };
  const yFor = (val: number) => {
    const ratio = (val - minY) / Math.max(0.1, maxY - minY);
    return padT + innerH * (1 - ratio);
  };

  const linePath = points
    .map((p, i) => `${i === 0 ? "M" : "L"} ${xFor(i).toFixed(1)} ${yFor(p.weightKg).toFixed(1)}`)
    .join(" ");

  const areaPath =
    points.length > 1
      ? `${linePath} L ${xFor(points.length - 1).toFixed(1)} ${(padT + innerH).toFixed(1)} L ${xFor(0).toFixed(1)} ${(padT + innerH).toFixed(1)} Z`
      : "";

  const yTicks = [minY, (minY + maxY) / 2, maxY];
  const activeIdx = selectedIdx !== null && selectedIdx < points.length ? selectedIdx : points.length - 1;
  const activePoint = points[activeIdx];

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between text-xs px-1">
        <span className="font-bold text-theme-text/65">
          {formatLogDate(activePoint.date, locale, "short")}:{" "}
          <strong className="text-emerald-700 font-black">
            {activePoint.weightKg.toFixed(1)} kg
          </strong>
          {activePoint.note ? ` · ${activePoint.note}` : ""}
        </span>
        {targetWeightKg !== null && (
          <span className="text-[11px] font-bold text-amber-700">
            {t("chartTarget", { weight: targetWeightKg.toFixed(1) })}
          </span>
        )}
      </div>

      <div className="w-full overflow-x-auto">
        <svg
          viewBox={`0 0 ${width} ${height}`}
          className="w-full h-auto min-w-[300px]"
          role="img"
          aria-label={t("trendTitle")}
        >
          <defs>
            <linearGradient id="weightAreaGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#10b981" stopOpacity="0.24" />
              <stop offset="100%" stopColor="#10b981" stopOpacity="0.02" />
            </linearGradient>
          </defs>

          {/* Horizontal grid lines */}
          {yTicks.map((tick, idx) => {
            const y = yFor(tick);
            return (
              <g key={idx}>
                <line
                  x1={padL}
                  y1={y}
                  x2={width - padR}
                  y2={y}
                  stroke="#e7e5e4"
                  strokeDasharray="3 3"
                  strokeWidth="1"
                />
                <text
                  x={padL - 6}
                  y={y + 3.5}
                  textAnchor="end"
                  className="fill-stone-400 text-[10px] font-semibold"
                >
                  {tick.toFixed(1)}
                </text>
              </g>
            );
          })}

          {/* Target weight dashed line */}
          {targetWeightKg !== null && (
            <g>
              <line
                x1={padL}
                y1={yFor(targetWeightKg)}
                x2={width - padR}
                y2={yFor(targetWeightKg)}
                stroke="#d97706"
                strokeDasharray="5 4"
                strokeWidth="1.5"
              />
            </g>
          )}

          {/* Area under line */}
          {areaPath && <path d={areaPath} fill="url(#weightAreaGrad)" />}

          {/* Trend line */}
          {points.length > 1 && (
            <path
              d={linePath}
              fill="none"
              stroke="#059669"
              strokeWidth="2.5"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          )}

          {/* Points */}
          {points.map((p, i) => {
            const cx = xFor(i);
            const cy = yFor(p.weightKg);
            const isSelected = i === activeIdx;
            return (
              <g
                key={p.id}
                onMouseEnter={() => setSelectedIdx(i)}
                onClick={() => setSelectedIdx(i)}
                className="cursor-pointer"
              >
                <circle cx={cx} cy={cy} r={10} fill="transparent" />
                <circle
                  cx={cx}
                  cy={cy}
                  r={isSelected ? 5 : 3.2}
                  fill={isSelected ? "#059669" : "#ffffff"}
                  stroke="#059669"
                  strokeWidth={isSelected ? 2.5 : 2}
                />
              </g>
            );
          })}

          {/* X-axis labels (first, middle, last) */}
          {[0, Math.floor((points.length - 1) / 2), points.length - 1]
            .filter((v, idx, arr) => arr.indexOf(v) === idx)
            .map((idx) => (
              <text
                key={idx}
                x={xFor(idx)}
                y={height - 8}
                textAnchor="middle"
                className="fill-stone-400 text-[10px] font-semibold"
              >
                {formatLogDate(points[idx].date, locale, "short")}
              </text>
            ))}
        </svg>
      </div>
    </div>
  );
}
