"use client";

import React, { useState } from "react";
import { ArrowRight, CheckCircle2, ShieldAlert, Sparkles } from "lucide-react";
import { ONBOARDING_TRUTHS } from "@/lib/sos";

export function SosOnboarding({
  isPending,
  onStart,
}: {
  isPending: boolean;
  onStart: () => void;
}) {
  const [stepIdx, setStepIdx] = useState(0);
  const [confirmed18, setConfirmed18] = useState(true);

  const current = ONBOARDING_TRUTHS[stepIdx];

  return (
    <div className="mx-auto max-w-lg py-6 space-y-5">
      {/* Top badges */}
      <div className="flex items-center justify-between text-xs font-bold">
        <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 border border-emerald-200 px-3 py-1 text-emerald-700">
          <span className="h-2 w-2 rounded-full bg-emerald-500" />
          Lọ SOS v4.0
        </span>
        <span className="rounded-full bg-white/80 border border-theme-border px-3 py-1 text-theme-text/60">
          18+ • Riêng tư
        </span>
      </div>

      {/* Hero Card */}
      <div className="rounded-3xl bg-white/85 backdrop-blur-md border border-theme-border p-6 md:p-7 shadow-sm text-center space-y-5">
        <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-theme-accent text-white shadow-md">
          <ShieldAlert className="h-8 w-8" />
        </div>

        <div className="space-y-2">
          <h1 className="text-2xl md:text-3xl font-black tracking-tight text-theme-text">
            BẠN LẠI LỌ À?
          </h1>
          <p className="text-sm font-bold text-theme-accent">
            Không sao, chúng tôi có cả một hệ thống quản trị dành riêng cho bạn.
          </p>
          <p className="text-xs font-semibold text-theme-text/55">
            “Ứng dụng không giúp bạn có người yêu, nhưng ít nhất giúp bạn có số liệu.”
          </p>
        </div>

        {/* Truth Carousel Card */}
        <div className="rounded-2xl bg-theme-bg/75 border border-theme-border p-4 text-left space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-black uppercase tracking-wider text-theme-text/50">
              {current.code}
            </span>
            <div className="flex items-center gap-1.5">
              {ONBOARDING_TRUTHS.map((_, idx) => (
                <button
                  key={idx}
                  type="button"
                  onClick={() => setStepIdx(idx)}
                  aria-label={`Sự thật ${idx + 1}`}
                  className={`h-1.5 rounded-full transition-all ${
                    idx === stepIdx
                      ? "w-5 bg-theme-accent"
                      : "w-1.5 bg-theme-text/20"
                  }`}
                />
              ))}
            </div>
          </div>

          <p className="text-base font-black text-theme-text leading-snug">
            {current.quote}
          </p>

          <div className="flex items-center justify-between gap-2 pt-2 border-t border-theme-border/70">
            <span className="text-xs font-semibold text-theme-text/60">
              {current.sub}
            </span>
            <button
              type="button"
              onClick={() =>
                setStepIdx((i) => (i + 1) % ONBOARDING_TRUTHS.length)
              }
              className="inline-flex items-center gap-1 text-xs font-black text-theme-accent hover:underline shrink-0"
            >
              Tiếp <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>

        {/* 18+ confirmation */}
        <label className="flex items-start gap-3 rounded-2xl bg-theme-bg/50 border border-theme-border p-3.5 text-left cursor-pointer">
          <input
            type="checkbox"
            checked={confirmed18}
            onChange={(e) => setConfirmed18(e.target.checked)}
            className="mt-0.5 h-4 w-4 accent-theme-accent rounded"
          />
          <span className="text-xs font-semibold text-theme-text/75 leading-relaxed">
            Tôi xác nhận đã <strong className="text-theme-text">đủ 18 tuổi</strong> và
            sẵn sàng đối mặt với sự thật phũ phàng của bản thân.
          </span>
        </label>

        {/* Actions */}
        <div className="space-y-2.5 pt-1">
          <button
            type="button"
            disabled={!confirmed18 || isPending}
            onClick={onStart}
            className="w-full inline-flex items-center justify-center gap-2 rounded-2xl bg-theme-accent py-3 text-sm font-black text-white shadow-sm hover:opacity-95 transition disabled:opacity-50"
          >
            <Sparkles className="h-4 w-4" />
            {isPending ? "Đang khởi tạo hồ sơ..." : "Cứu lấy cuộc đời tôi"}
          </button>

          <button
            type="button"
            disabled={!confirmed18 || isPending}
            onClick={onStart}
            className="w-full inline-flex items-center justify-center gap-2 rounded-2xl bg-white border border-theme-border py-2.5 text-xs font-extrabold text-theme-text/75 hover:bg-theme-bg transition disabled:opacity-50"
          >
            <CheckCircle2 className="h-4 w-4 text-emerald-600" />
            Tôi là khách quen
          </button>
        </div>
      </div>
    </div>
  );
}
