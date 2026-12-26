"use client";

import React, { useState } from "react";
import {
  AlertTriangle,
  Megaphone,
  Plus,
  RefreshCw,
  ShieldCheck,
  TrendingUp,
} from "lucide-react";
import type { SosComputedStats, SosProfile } from "@/lib/sos";

const ALT_NEWS_QUOTES = [
  "Mẹo: Đặt điện thoại cách giường 2 mét giảm 70% nguy cơ mất lý trí sau 23h.",
  "Thông báo nội bộ: Uống 1 cốc nước lạnh giúp não bộ tỉnh táo lại sau 30 giây.",
  "Cảnh báo: Thuật toán video ngắn hoạt động mạnh nhất khi bạn nằm trên giường.",
];

export function SosDashboardTab({
  sosProfile,
  stats,
  onQuickLog,
}: {
  sosProfile: SosProfile;
  stats: SosComputedStats;
  onQuickLog: () => void;
}) {
  const [newsIdx, setNewsIdx] = useState(0);
  const allNews = [stats.internalNews, ...ALT_NEWS_QUOTES];
  const currentNews = allNews[newsIdx % allNews.length];

  // SVG chart coordinates for Willpower Stock
  const chartW = 520;
  const chartH = 140;
  const padX = 16;
  const padY = 16;
  const series = stats.willpowerSeries;
  const pts = series.map((pt, idx) => {
    const x =
      series.length <= 1
        ? chartW / 2
        : padX + (idx / (series.length - 1)) * (chartW - padX * 2);
    const y = chartH - padY - (pt.value / 100) * (chartH - padY * 2);
    return { x, y, ...pt };
  });
  const linePath = pts
    .map((p, i) => `${i === 0 ? "M" : "L"} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`)
    .join(" ");
  const areaPath =
    pts.length > 0
      ? `${linePath} L ${pts[pts.length - 1].x.toFixed(1)} ${chartH - padY} L ${pts[0].x.toFixed(1)} ${chartH - padY} Z`
      : "";

  const maxBucketCount = Math.max(1, ...stats.hourBuckets.map((b) => b.count));

  return (
    <div className="space-y-4">
      {/* Header Banner */}
      <div className="rounded-3xl bg-white/85 border border-theme-border p-5 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <span className="text-[10px] font-black uppercase tracking-wider text-rose-600">
            BẢN TIN NÓNG • THEO DÕI NGHỊ LỰC
          </span>
          <h2 className="text-lg md:text-xl font-black text-theme-text mt-0.5 leading-snug">
            Chào người có đôi tay bận rộn nhất hệ mặt trời.
          </h2>
        </div>
        <span className="self-start sm:self-center inline-flex items-center gap-1.5 rounded-full bg-emerald-50 border border-emerald-200 px-3 py-1 text-xs font-extrabold text-emerald-700 shrink-0">
          <span className="h-2 w-2 rounded-full bg-emerald-500 animate-pulse" />
          Còn thở
        </span>
      </div>

      {/* Internal News Alert */}
      <div className="rounded-2xl bg-amber-50/90 border border-amber-200 px-4 py-3 flex items-center justify-between gap-3">
        <div className="flex items-start gap-2.5 min-w-0">
          <Megaphone className="h-4 w-4 text-amber-700 shrink-0 mt-0.5" />
          <div className="min-w-0">
            <div className="text-[10px] font-black uppercase tracking-wider text-amber-800">
              Tin tức nội bộ
            </div>
            <p className="text-xs font-bold text-amber-950 leading-relaxed">
              {currentNews}
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => setNewsIdx((i) => i + 1)}
          className="rounded-xl bg-white/80 border border-amber-200 p-2 text-amber-800 hover:bg-white transition shrink-0"
          aria-label="Đổi tin tức"
        >
          <RefreshCw className="h-3.5 w-3.5" />
        </button>
      </div>

      {/* 8-Card KPI Grid */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <div className="rounded-2xl bg-white/85 border border-theme-border p-3.5 shadow-xs">
          <div className="flex items-center justify-between text-[11px] font-bold text-theme-text/55">
            <span>Ngày làm người tử tế</span>
            <ShieldCheck className="h-3.5 w-3.5 text-emerald-600" />
          </div>
          <div className="mt-1.5 flex items-baseline gap-2">
            <span className="text-2xl font-black text-theme-text">
              {stats.cleanDays} ngày
            </span>
            {stats.cleanDays >= 7 && (
              <span className="text-[11px] font-extrabold text-emerald-600">
                Kỳ tích
              </span>
            )}
          </div>
        </div>

        <div className="rounded-2xl bg-white/85 border border-theme-border p-3.5 shadow-xs">
          <div className="text-[11px] font-bold text-theme-text/55">
            Độ ế toàn phần
          </div>
          <div className="mt-1.5 flex items-baseline gap-2">
            <span className="text-2xl font-black text-amber-600">
              {stats.lonelinessPct}%
            </span>
            <span className="text-[11px] font-bold text-theme-text/45">
              Ổn định
            </span>
          </div>
        </div>

        <div className="rounded-2xl bg-white/85 border border-theme-border p-3.5 shadow-xs">
          <div className="text-[11px] font-bold text-theme-text/55">
            Tổng số lần tự hủy
          </div>
          <div className="mt-1.5 text-2xl font-black text-rose-600">
            {stats.totalRelapses} lần
          </div>
        </div>

        <div className="rounded-2xl bg-white/85 border border-theme-border p-3.5 shadow-xs">
          <div className="text-[11px] font-bold text-theme-text/55">
            Nghị lực còn sót lại
          </div>
          <div
            className={`mt-1.5 text-2xl font-black ${
              stats.willpowerPct >= 60
                ? "text-emerald-600"
                : stats.willpowerPct >= 30
                ? "text-amber-600"
                : "text-rose-600"
            }`}
          >
            {stats.willpowerPct}%
          </div>
        </div>

        <div className="rounded-2xl bg-white/85 border border-theme-border p-3.5 shadow-xs">
          <div className="text-[11px] font-bold text-theme-text/55">
            Số lần hứa sẽ bỏ
          </div>
          <div className="mt-1.5 text-xl font-black text-theme-text">
            {sosProfile.pledgeCount} lần
          </div>
        </div>

        <div className="rounded-2xl bg-white/85 border border-theme-border p-3.5 shadow-xs">
          <div className="text-[11px] font-bold text-theme-text/55">
            Số lần thất hứa
          </div>
          <div className="mt-1.5 text-xl font-black text-rose-600">
            {sosProfile.brokenPledgeCount} lần
          </div>
        </div>

        <div className="rounded-2xl bg-white/85 border border-theme-border p-3.5 shadow-xs">
          <div className="text-[11px] font-bold text-theme-text/55">
            KPI làm người (ngày đã khai)
          </div>
          <div className="mt-1.5 text-xl font-black text-theme-accent">
            {stats.kpiHumanPct}%
          </div>
        </div>

        <div className="rounded-2xl bg-white/85 border border-theme-border p-3.5 shadow-xs">
          <div className="text-[11px] font-bold text-theme-text/55">
            Tình trạng đôi tay
          </div>
          <div
            className={`mt-1.5 inline-flex items-center gap-1 text-base font-black ${
              stats.handStatus === "Đang nghỉ"
                ? "text-emerald-600"
                : "text-rose-600"
            }`}
          >
            {stats.handStatus === "Cảnh báo" && (
              <AlertTriangle className="h-4 w-4" />
            )}
            {stats.handStatus}
          </div>
        </div>
      </div>

      {/* Chart 1: Willpower Stock */}
      <section className="rounded-3xl bg-white/85 border border-theme-border p-5 shadow-sm space-y-2">
        <div className="flex items-start justify-between gap-2">
          <div>
            <h3 className="text-sm font-black text-theme-text">
              Biến động cổ phiếu nghị lực
            </h3>
            <p className="text-[11px] font-semibold text-theme-text/55">
              Xu hướng 10 ngày gần nhất (lên khi giữ chuỗi, giảm khi tái phạm).
            </p>
          </div>
          <span
            className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-extrabold ${
              stats.willpowerDeltaPct >= 0
                ? "bg-emerald-50 text-emerald-700"
                : "bg-rose-50 text-rose-700"
            }`}
          >
            <TrendingUp className="h-3.5 w-3.5" />
            {stats.willpowerDeltaPct >= 0 ? "+" : ""}
            {stats.willpowerDeltaPct}%
          </span>
        </div>

        <div className="w-full overflow-hidden">
          <svg
            viewBox={`0 0 ${chartW} ${chartH}`}
            className="w-full h-36"
            role="img"
            aria-label="Biểu đồ cổ phiếu nghị lực"
          >
            <defs>
              <linearGradient id="sosWillpowerGrad" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="currentColor" stopOpacity="0.28" />
                <stop offset="100%" stopColor="currentColor" stopOpacity="0.02" />
              </linearGradient>
            </defs>
            <g className="text-theme-accent">
              {areaPath && (
                <path d={areaPath} fill="url(#sosWillpowerGrad)" />
              )}
              {linePath && (
                <path
                  d={linePath}
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="3"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              )}
              {pts.length > 0 && (
                <circle
                  cx={pts[pts.length - 1].x}
                  cy={pts[pts.length - 1].y}
                  r="5"
                  className="fill-emerald-500 stroke-white"
                  strokeWidth="2"
                />
              )}
            </g>
          </svg>
          <div className="flex justify-between px-2 text-[10px] font-bold text-theme-text/45">
            <span>{series[0]?.label}</span>
            <span>{series[Math.floor(series.length / 2)]?.label}</span>
            <span>{series[series.length - 1]?.label}</span>
          </div>
        </div>
      </section>

      {/* Bottom 2 Charts: 12-week Heatmap + Golden Hour */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* 12-week Heatmap */}
        <section className="rounded-3xl bg-white/85 border border-theme-border p-5 shadow-sm space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-black text-theme-text">
              Những ngày không muốn nhắc lại
            </h3>
            <span className="text-[11px] font-bold text-theme-text/50">
              12 tuần
            </span>
          </div>

          <div className="grid grid-cols-12 gap-1.5">
            {stats.heatmapDays.map((day) => {
              const colorClass =
                day.status === "relapse"
                  ? "bg-rose-400"
                  : day.status === "today"
                  ? "bg-theme-accent ring-2 ring-theme-accent/30"
                  : day.status === "resisted"
                  ? "bg-emerald-500"
                  : day.status === "unknown"
                  ? "bg-theme-text/10"
                  : "bg-emerald-300/70";
              return (
                <div
                  key={day.date}
                  title={`${day.date} — ${
                    day.status === "relapse"
                      ? "Mất lý trí"
                      : day.status === "resisted"
                      ? "Vượt qua cám dỗ"
                      : day.status === "unknown"
                      ? "Chưa khai báo"
                      : "Tử tế"
                  }`}
                  className={`aspect-square rounded-md ${colorClass}`}
                />
              );
            })}
          </div>

          <div className="flex items-center justify-between text-[11px] font-bold text-theme-text/55 pt-1">
            <span>Xanh: Tử tế • Đỏ: Mất lý trí • Xám: Chưa khai</span>
            <span className="text-amber-700">
              {stats.totalRelapses === 0 ? "Thị trường đẹp" : "Thị trường ổn"}
            </span>
          </div>
        </section>

        {/* Golden Hour Histogram */}
        <section className="rounded-3xl bg-white/85 border border-theme-border p-5 shadow-sm flex flex-col justify-between space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-black text-theme-text">
              Giờ vàng mất nhân tính
            </h3>
            <span className="text-xs font-extrabold text-rose-600">
              Đỉnh: {stats.peakHourLabel}
            </span>
          </div>

          <div className="flex items-end justify-between gap-2 h-32 pt-3">
            {stats.hourBuckets.map((bucket) => {
              const pct =
                bucket.count === 0
                  ? 12
                  : Math.max(22, Math.round((bucket.count / maxBucketCount) * 100));
              return (
                <div
                  key={bucket.label}
                  className="flex-1 flex flex-col items-center gap-1.5 h-full justify-end"
                >
                  <span className="text-[10px] font-extrabold text-theme-text/55">
                    {bucket.count > 0 ? bucket.count : ""}
                  </span>
                  <div
                    className={`w-full rounded-t-xl transition-all ${
                      bucket.isPeak
                        ? "bg-rose-400"
                        : bucket.count > 0
                        ? "bg-theme-accent/70"
                        : "bg-theme-border/60"
                    }`}
                    style={{ height: `${pct}%` }}
                  />
                  <span className="text-[11px] font-bold text-theme-text/60">
                    {bucket.label}
                  </span>
                </div>
              );
            })}
          </div>

          <button
            type="button"
            onClick={onQuickLog}
            className="w-full inline-flex items-center justify-center gap-1.5 rounded-2xl bg-theme-accent py-2.5 text-xs font-black text-white shadow-sm hover:opacity-95 transition"
          >
            <Plus className="h-4 w-4" />
            Lại Lọ nữa rồi! (Khai báo ngay)
          </button>
        </section>
      </div>
    </div>
  );
}
