"use client";

import React, { useId } from "react";
import { useTranslations } from "next-intl";

export interface VinylPlayerProps {
  isSpinning: boolean;
  progress: number;
  label: string;
  title: string;
  accent: string;
  size?: number;
  className?: string;
}

const GROOVE_RADII = [
  93, 90, 87, 84, 81, 78, 75, 72, 69, 66, 63, 60, 57, 54, 51, 48, 45,
] as const;

function truncateTitle(raw: string, maxChars = 14): string {
  const chars = Array.from(raw.trim());
  if (chars.length <= maxChars) return chars.join("");
  return `${chars.slice(0, maxChars - 1).join("").trimEnd()}…`;
}

function getContrastInk(color: string): string {
  const match = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(color.trim());
  if (!match) return "#ffffff";
  const raw = match[1];
  const full =
    raw.length === 3
      ? raw
          .split("")
          .map((c) => c + c)
          .join("")
      : raw;
  const r = parseInt(full.slice(0, 2), 16) / 255;
  const g = parseInt(full.slice(2, 4), 16) / 255;
  const b = parseInt(full.slice(4, 6), 16) / 255;
  const luminance = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  return luminance > 0.58 ? "#1c1917" : "#ffffff";
}

export function VinylPlayer({
  isSpinning,
  progress,
  label,
  title,
  accent,
  size = 148,
  className,
}: VinylPlayerProps) {
  const t = useTranslations("Vinyl");
  const rawId = useId();
  const uid = rawId.replace(/[^a-zA-Z0-9_-]/g, "");

  const safeSize = Number.isFinite(size) && size > 40 ? size : 148;
  const clampedProgress = Number.isFinite(progress)
    ? Math.min(1, Math.max(0, progress))
    : 0;

  const radius = safeSize / 2;
  const padX = Math.max(72, Math.round(safeSize * 0.5));
  const padY = Math.max(36, Math.round(safeSize * 0.26));
  const stageW = safeSize + padX;
  const stageH = safeSize + padY;
  const cx = stageW / 2;
  const cy = stageH / 2;

  const ringR = radius + Math.max(7, safeSize * 0.055);
  const ringStroke = Math.max(3, safeSize * 0.024);
  const circumference = 2 * Math.PI * ringR;
  const dashOffset = circumference * (1 - clampedProgress);

  // Tonearm pivot sits top-right outside the progress ring so it swings cleanly across the grooves.
  const px = cx + radius + Math.max(18, safeSize * 0.14);
  const py = cy - radius * 0.72;
  const armLen = radius * 1.18;
  const armAngle = isSpinning ? 23 + clampedProgress * 19 : -4;
  const armStroke = Math.max(2, safeSize * 0.015);
  const pivotOuterR = Math.max(7, safeSize * 0.054);
  const pivotInnerR = Math.max(3, safeSize * 0.024);

  const restAngleRad = (-4 * Math.PI) / 180;
  const restDist = armLen * 0.72;
  const restX = px - restDist * Math.sin(restAngleRad);
  const restY = py + restDist * Math.cos(restAngleRad);
  const restRadius = Math.max(2.5, safeSize * 0.02);

  const trimmedTitle = title.trim();
  const accessibleTitle = trimmedTitle || t("untitled");
  const discTitle = truncateTitle(accessibleTitle, 14);
  const labelInk = getContrastInk(accent);

  const animName = `vinyl-spin-${uid}`;
  const discClass = `vinyl-disc-${uid}`;
  const arcId = `vinyl-arc-${uid}`;

  return (
    <div
      className={`inline-flex select-none flex-col items-center ${className ?? "text-theme-text"}`}
    >
      <style>{`
        @keyframes ${animName} {
          from { transform: rotate(0deg); }
          to { transform: rotate(360deg); }
        }
        .${discClass} {
          animation: ${animName} 4s linear infinite;
          will-change: transform;
        }
        @media (prefers-reduced-motion: reduce) {
          .${discClass} {
            animation: none !important;
            transform: none !important;
          }
        }
      `}</style>

      <div
        role="img"
        aria-label={t("record", { title: accessibleTitle })}
        className="relative"
        style={{ width: stageW, height: stageH }}
      >
        <div
          aria-hidden="true"
          className={`absolute overflow-hidden rounded-full shadow-md ${discClass}`}
          style={{
            width: safeSize,
            height: safeSize,
            left: cx - radius,
            top: cy - radius,
            animationPlayState: isSpinning ? "running" : "paused",
          }}
        >
          <svg
            viewBox="0 0 200 200"
            width={safeSize}
            height={safeSize}
            className="block"
          >
            <circle cx="100" cy="100" r="98" fill="#141210" />
            <circle
              cx="100"
              cy="100"
              r="97"
              fill="none"
              stroke="#292524"
              strokeWidth="1.2"
            />
            {GROOVE_RADII.map((r, idx) => (
              <circle
                key={r}
                cx="100"
                cy="100"
                r={r}
                fill="none"
                stroke={idx % 2 === 0 ? "#24211e" : "#1c1917"}
                strokeWidth="0.65"
              />
            ))}
            <path
              d="M 38,56 A 76,76 0 0,1 82,26"
              fill="none"
              stroke="rgba(255,255,255,0.09)"
              strokeWidth="2.2"
              strokeLinecap="round"
            />
            <path
              d="M 162,144 A 76,76 0 0,1 118,174"
              fill="none"
              stroke="rgba(255,255,255,0.09)"
              strokeWidth="2.2"
              strokeLinecap="round"
            />
            <circle
              cx="100"
              cy="100"
              r="41"
              fill="none"
              stroke="#2c2825"
              strokeWidth="1"
            />
            <circle cx="100" cy="100" r="37" fill={accent} />
            <circle
              cx="100"
              cy="100"
              r="34"
              fill="none"
              stroke={labelInk}
              strokeOpacity="0.25"
              strokeWidth="0.8"
            />
            <defs>
              <path id={arcId} d="M 74,100 A 26,26 0 1,1 126,100" />
            </defs>
            <text
              fill={labelInk}
              fontSize="8.2"
              fontWeight="600"
              letterSpacing="0.03em"
            >
              <textPath href={`#${arcId}`} startOffset="50%" textAnchor="middle">
                {discTitle}
              </textPath>
            </text>
            <path
              d="M 84,116 A 22,22 0 0,0 116,116"
              fill="none"
              stroke={labelInk}
              strokeOpacity="0.35"
              strokeWidth="0.9"
              strokeLinecap="round"
            />
            <circle cx="100" cy="100" r="5" fill="#141210" />
            <circle
              cx="100"
              cy="100"
              r="5"
              fill="none"
              stroke="#d6d3d1"
              strokeWidth="1"
            />
          </svg>
        </div>

        <svg
          aria-hidden="true"
          viewBox={`0 0 ${stageW} ${stageH}`}
          width={stageW}
          height={stageH}
          className="pointer-events-none relative block overflow-visible"
        >
          <circle
            cx={cx}
            cy={cy}
            r={ringR}
            fill="none"
            stroke="currentColor"
            strokeOpacity="0.16"
            strokeWidth={ringStroke}
          />
          <circle
            cx={cx}
            cy={cy}
            r={ringR}
            fill="none"
            stroke={accent}
            strokeWidth={ringStroke}
            strokeLinecap="round"
            strokeDasharray={circumference}
            strokeDashoffset={dashOffset}
            strokeOpacity={clampedProgress > 0 ? 1 : 0}
            transform={`rotate(-90 ${cx} ${cy})`}
            className="transition-[stroke-dashoffset] duration-300 ease-linear motion-reduce:transition-none"
          />
          <circle
            cx={restX}
            cy={restY}
            r={restRadius}
            fill="#44403c"
            stroke="#78716c"
            strokeWidth="1"
          />
          <g transform={`translate(${px}, ${py})`}>
            <g
              className="transition-transform duration-500 ease-out motion-reduce:transition-none"
              style={{
                transform: `rotate(${armAngle}deg)`,
                transformOrigin: "0px 0px",
              }}
            >
              <rect
                x={-5}
                y={-15}
                width={10}
                height={9}
                rx={2.5}
                fill="#57534e"
                stroke="#a8a29e"
                strokeWidth="0.8"
              />
              <line
                x1={0}
                y1={-6}
                x2={0}
                y2={armLen - 11}
                stroke="#d6d3d1"
                strokeWidth={armStroke}
                strokeLinecap="round"
              />
              <rect
                x={-3.5}
                y={armLen - 12}
                width={7}
                height={12}
                rx={2}
                fill="#292524"
                stroke="#a8a29e"
                strokeWidth="0.9"
              />
              <circle cx={0} cy={armLen} r={2} fill={accent} />
            </g>
            <circle
              cx={0}
              cy={0}
              r={pivotOuterR}
              fill="#44403c"
              stroke="#a8a29e"
              strokeWidth="1.2"
            />
            <circle cx={0} cy={0} r={pivotInnerR} fill="#d6d3d1" />
          </g>
        </svg>
      </div>

      {label.trim().length > 0 && (
        <div className="mt-2 text-center text-xl font-semibold tracking-tight tabular-nums">
          {label}
        </div>
      )}
    </div>
  );
}
