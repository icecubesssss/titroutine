"use client";

import React, { useState } from "react";
import {
  ArrowLeft,
  Award,
  CheckCircle2,
  ChevronRight,
  Flower2,
  GraduationCap,
  Trophy,
} from "lucide-react";
import {
  SOS_COURSES,
  SOS_RANKS,
  getRankForXp,
  type SosComputedStats,
  type SosCourse,
  type SosCourseCompletion,
  type SosProfile,
} from "@/lib/sos";

type SubView = "main" | "ranks" | "badges" | "course";

export function SosAcademyTab({
  sosProfile,
  stats,
  completions,
  isPending,
  onCompleteCourse,
  onOpenMeditation,
}: {
  sosProfile: SosProfile;
  stats: SosComputedStats;
  completions: SosCourseCompletion[];
  isPending: boolean;
  onCompleteCourse: (courseId: string) => void;
  onOpenMeditation: () => void;
}) {
  const [subView, setSubView] = useState<SubView>("main");
  const [activeCourse, setActiveCourse] = useState<SosCourse | null>(null);

  const rankInfo = getRankForXp(sosProfile.xp);
  const completedIds = new Set(completions.map((c) => c.courseId));

  // Subview: 12-level Rank Roadmap
  if (subView === "ranks") {
    return (
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <button
            type="button"
            onClick={() => setSubView("main")}
            className="inline-flex items-center gap-1.5 rounded-xl bg-white/85 border border-theme-border px-3 py-1.5 text-xs font-extrabold text-theme-text hover:bg-white"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Quay lại Học viện
          </button>
          <span className="text-xs font-black text-amber-700">
            Cấp {rankInfo.current.level}/12
          </span>
        </div>

        {/* Current Rank Card */}
        <section className="rounded-3xl bg-white/85 border border-amber-200 p-5 shadow-sm space-y-3">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-amber-100 text-amber-700">
                <Award className="h-6 w-6" />
              </div>
              <div>
                <div className="text-[10px] font-black uppercase tracking-wider text-amber-700">
                  Danh hiệu hiện tại
                </div>
                <h2 className="text-lg font-black text-theme-text">
                  {rankInfo.current.title}
                </h2>
              </div>
            </div>
            <span className="text-sm font-black text-amber-700">
              {sosProfile.xp.toLocaleString("vi-VN")} XP
            </span>
          </div>

          <div className="h-2.5 w-full rounded-full bg-amber-100 overflow-hidden">
            <div
              className="h-full rounded-full bg-amber-500 transition-all"
              style={{ width: `${rankInfo.progressPct}%` }}
            />
          </div>

          <p className="text-xs font-semibold text-theme-text/60">
            {rankInfo.next
              ? `Còn ${rankInfo.xpToNext.toLocaleString("vi-VN")} XP nữa để lên chức ${rankInfo.next.title}.`
              : "Bạn đã đạt cảnh giới tối thượng!"}
          </p>
        </section>

        {/* 12-level list */}
        <section className="rounded-3xl bg-white/85 border border-theme-border p-5 shadow-sm space-y-2.5">
          <h3 className="text-sm font-black text-theme-text">
            Hệ thống cấp bậc Lọ Vương (12 cấp)
          </h3>
          <div className="space-y-2">
            {SOS_RANKS.map((rank) => {
              const isCurrent = rank.level === rankInfo.current.level;
              const isPassed = rank.level < rankInfo.current.level;
              return (
                <div
                  key={rank.level}
                  className={`flex items-center justify-between gap-3 rounded-2xl border px-4 py-3 ${
                    isCurrent
                      ? "bg-amber-50 border-amber-300"
                      : isPassed
                      ? "bg-emerald-50/70 border-emerald-200"
                      : "bg-theme-bg/45 border-theme-border"
                  }`}
                >
                  <div className="text-xs font-black text-theme-text">
                    Cấp {rank.level}: {rank.title}
                  </div>
                  <span
                    className={`text-xs font-extrabold shrink-0 ${
                      isCurrent
                        ? "text-amber-700"
                        : isPassed
                        ? "text-emerald-700"
                        : "text-theme-text/50"
                    }`}
                  >
                    {isCurrent
                      ? "Hiện tại"
                      : isPassed
                      ? "Đã qua"
                      : rank.badge ??
                        `${rank.minXp.toLocaleString("vi-VN")} XP`}
                  </span>
                </div>
              );
            })}
          </div>
        </section>
      </div>
    );
  }

  // Subview: 10 Badges
  if (subView === "badges") {
    return (
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <button
            type="button"
            onClick={() => setSubView("main")}
            className="inline-flex items-center gap-1.5 rounded-xl bg-white/85 border border-theme-border px-3 py-1.5 text-xs font-extrabold text-theme-text hover:bg-white"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Quay lại Học viện
          </button>
          <span className="text-xs font-black text-theme-accent">
            {stats.unlockedBadgeCount}/{stats.badges.length} huy hiệu
          </span>
        </div>

        <section className="rounded-3xl bg-white/85 border border-theme-border p-5 shadow-sm space-y-3">
          <h3 className="text-base font-black text-theme-text">
            Bộ sưu tập thành tựu
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {stats.badges.map((b) => (
              <div
                key={b.id}
                className={`flex items-start gap-3 rounded-2xl border p-3.5 ${
                  b.unlocked
                    ? "bg-emerald-50/70 border-emerald-200"
                    : "bg-theme-bg/40 border-theme-border opacity-60"
                }`}
              >
                <span className="text-2xl leading-none">{b.emoji}</span>
                <div>
                  <div className="text-xs font-black text-theme-text">
                    {b.title}
                  </div>
                  <div className="text-[11px] font-semibold text-theme-text/60 mt-0.5">
                    {b.description}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </section>
      </div>
    );
  }

  // Subview: Course Detail
  if (subView === "course" && activeCourse) {
    return (
      <div className="space-y-4">
        <button
          type="button"
          onClick={() => {
            setSubView("main");
            setActiveCourse(null);
          }}
          className="inline-flex items-center gap-1.5 rounded-xl bg-white/85 border border-theme-border px-3 py-1.5 text-xs font-extrabold text-theme-text hover:bg-white"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Quay lại Học viện
        </button>

        <section className="rounded-3xl bg-white/85 border border-theme-border p-6 shadow-sm space-y-4">
          <div>
            <span className="text-[10px] font-black uppercase tracking-wider text-theme-accent">
              {activeCourse.code} • {activeCourse.durationLabel} • +
              {activeCourse.xp} XP
            </span>
            <h2 className="text-xl font-black text-theme-text mt-1">
              {activeCourse.title}
            </h2>
            <p className="text-xs font-semibold text-theme-text/60 mt-1">
              {activeCourse.description}
            </p>
          </div>

          <div className="space-y-2.5">
            {activeCourse.steps.map((step, idx) => (
              <div
                key={idx}
                className="flex items-start gap-3 rounded-2xl bg-theme-bg/60 border border-theme-border p-3.5"
              >
                <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-theme-accent text-white text-xs font-black">
                  {idx + 1}
                </span>
                <p className="text-xs font-bold text-theme-text/85 leading-relaxed">
                  {step}
                </p>
              </div>
            ))}
          </div>

          <div className="flex flex-col sm:flex-row gap-2.5 pt-2">
            {activeCourse.redirectToMeditation && (
              <button
                type="button"
                onClick={onOpenMeditation}
                className="flex-1 inline-flex items-center justify-center gap-2 rounded-2xl bg-theme-accent py-3 text-xs font-black text-white shadow-sm hover:opacity-95"
              >
                <Flower2 className="h-4 w-4" />
                Mở phòng Thiền định
              </button>
            )}
            <button
              type="button"
              disabled={isPending}
              onClick={() => {
                onCompleteCourse(activeCourse.id);
                setSubView("main");
                setActiveCourse(null);
              }}
              className="flex-1 inline-flex items-center justify-center gap-2 rounded-2xl bg-emerald-600 py-3 text-xs font-black text-white shadow-sm hover:bg-emerald-700 disabled:opacity-60"
            >
              <CheckCircle2 className="h-4 w-4" />
              Hoàn thành (+{activeCourse.xp} XP)
            </button>
          </div>
        </section>
      </div>
    );
  }

  // Main Academy View
  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="rounded-3xl bg-white/85 border border-theme-border p-5 shadow-sm flex items-start justify-between gap-3">
        <div>
          <span className="text-[10px] font-black uppercase tracking-wider text-amber-700">
            ĐÀO TẠO NHÂN PHẨM
          </span>
          <h2 className="text-lg md:text-xl font-black text-theme-text mt-0.5 flex items-center gap-2">
            <GraduationCap className="h-5 w-5 text-theme-accent" />
            HỌC VIỆN CAI LỌ
          </h2>
          <p className="text-xs font-semibold text-theme-text/55">
            Nơi rèn luyện kỷ luật và tích lũy XP thăng cấp Lọ Vương.
          </p>
        </div>
        <span className="rounded-full bg-amber-50 border border-amber-200 px-3 py-1 text-xs font-black text-amber-800 shrink-0">
          {sosProfile.xp.toLocaleString("vi-VN")} XP
        </span>
      </div>

      {/* Rank + Badges summary buttons */}
      <div className="grid grid-cols-2 gap-3">
        <button
          type="button"
          onClick={() => setSubView("ranks")}
          className="rounded-2xl bg-white/85 border border-theme-border p-4 text-left shadow-xs hover:border-theme-accent transition flex items-center justify-between gap-2"
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <Award className="h-5 w-5 text-amber-600 shrink-0" />
            <div className="min-w-0">
              <div className="text-xs font-black text-theme-text">Cấp bậc</div>
              <div className="text-[11px] font-bold text-theme-text/55 truncate">
                Cấp {rankInfo.current.level}/12 • {rankInfo.current.title}
              </div>
            </div>
          </div>
          <ChevronRight className="h-4 w-4 text-theme-text/40 shrink-0" />
        </button>

        <button
          type="button"
          onClick={() => setSubView("badges")}
          className="rounded-2xl bg-white/85 border border-theme-border p-4 text-left shadow-xs hover:border-theme-accent transition flex items-center justify-between gap-2"
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <Trophy className="h-5 w-5 text-theme-accent shrink-0" />
            <div className="min-w-0">
              <div className="text-xs font-black text-theme-text">Thành tựu</div>
              <div className="text-[11px] font-bold text-theme-text/55">
                {stats.unlockedBadgeCount}/{stats.badges.length} huy hiệu
              </div>
            </div>
          </div>
          <ChevronRight className="h-4 w-4 text-theme-text/40 shrink-0" />
        </button>
      </div>

      {/* Courses List */}
      <div className="space-y-3">
        {SOS_COURSES.map((course) => {
          const isDone = completedIds.has(course.id);
          const badgeClass =
            course.badgeTone === "rose"
              ? "bg-rose-50 text-rose-700 border-rose-200"
              : course.badgeTone === "purple"
              ? "bg-theme-accent-light text-theme-accent border-theme-accent/20"
              : "bg-emerald-50 text-emerald-700 border-emerald-200";
          return (
            <section
              key={course.id}
              className="rounded-3xl bg-white/85 border border-theme-border p-5 shadow-sm space-y-3"
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h3 className="text-sm font-black text-theme-text">
                    {course.code} – {course.title}
                  </h3>
                  <div className="text-[11px] font-bold text-theme-text/50 mt-0.5">
                    {course.durationLabel} • {course.difficulty} • +{course.xp}{" "}
                    XP
                  </div>
                </div>
                <span
                  className={`rounded-full border px-2.5 py-0.5 text-[10px] font-extrabold shrink-0 ${
                    isDone
                      ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                      : badgeClass
                  }`}
                >
                  {isDone ? "Đã học" : course.badge}
                </span>
              </div>

              <p className="text-xs font-semibold text-theme-text/65 leading-relaxed">
                {course.description}
              </p>

              <div className="flex items-center justify-end gap-2">
                {course.redirectToMeditation && (
                  <button
                    type="button"
                    onClick={onOpenMeditation}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-theme-accent px-4 py-2 text-xs font-black text-white shadow-xs hover:opacity-95"
                  >
                    <Flower2 className="h-3.5 w-3.5" />
                    {course.actionLabel}
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    setActiveCourse(course);
                    setSubView("course");
                  }}
                  className={`rounded-xl px-4 py-2 text-xs font-black transition ${
                    course.redirectToMeditation
                      ? "bg-white border border-theme-border text-theme-text/75 hover:bg-theme-bg"
                      : "bg-theme-accent text-white shadow-xs hover:opacity-95"
                  }`}
                >
                  {course.redirectToMeditation ? "Xem giáo án" : course.actionLabel}
                </button>
              </div>
            </section>
          );
        })}
      </div>
    </div>
  );
}
