"use client";

import React, { useRef, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { Bot, Flower2, Loader2, Send } from "lucide-react";
import { useSosText } from "@/components/sos/useSosText";
import {
  getRankForXp,
  type SosComputedStats,
  type SosIncident,
  type SosProfile,
} from "@/lib/sos";

interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
}

export function SosChatTab({
  sosProfile,
  stats,
  incidents,
  onOpenMeditation,
}: {
  sosProfile: SosProfile;
  stats: SosComputedStats;
  incidents: SosIncident[];
  onOpenMeditation: () => void;
}) {
  const t = useTranslations("Sos");
  const locale = useLocale();
  const text = useSosText();
  const quickPrompts = [t("chat.prompt1"), t("chat.prompt2"), t("chat.prompt3")];
  const rankInfo = getRankForXp(sosProfile.xp);
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      id: "welcome",
      role: "assistant",
      content: t("chat.welcome", { days: stats.cleanDays, time: stats.peakHourLabel }),
    },
  ]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const bottomRef = useRef<HTMLDivElement | null>(null);

  const topTriggers = Array.from(
    new Set(incidents.filter((i) => !i.wasResisted).map((i) => i.triggerReason))
  ).slice(0, 3);

  const sendMessage = async (raw: string) => {
    const trimmed = raw.trim();
    if (!trimmed || loading) return;

    const userMsg: ChatMessage = {
      id: `u-${Date.now()}`,
      role: "user",
      content: trimmed,
    };
    const nextHistory = [...messages, userMsg];
    setMessages(nextHistory);
    setInput("");
    setLoading(true);

    window.setTimeout(() => {
      bottomRef.current?.scrollIntoView({ behavior: "smooth" });
    }, 30);

    try {
      const res = await fetch("/api/sos/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          locale,
          messages: nextHistory.map((m) => ({
            role: m.role,
            content: m.content,
          })),
          context: {
            cleanDays: stats.cleanDays,
            totalRelapses: stats.totalRelapses,
            totalResisted: stats.totalResisted,
            willpowerPct: stats.willpowerPct,
            peakHourLabel: stats.peakHourLabel,
            rankTitle: t(`ranks.${rankInfo.current.level}`),
            xp: sosProfile.xp,
            topTriggers: topTriggers.map(text.option),
          },
        }),
      });

      const data = (await res.json()) as { reply?: string; error?: string };
      const replyContent = res.ok && data.reply
        ? data.reply
        : data.error || t("chat.busy");

      setMessages((prev) => [
        ...prev,
        {
          id: `a-${Date.now()}`,
          role: "assistant",
          content: replyContent,
        },
      ]);
    } catch {
      setMessages((prev) => [
        ...prev,
        {
          id: `err-${Date.now()}`,
          role: "assistant",
          content: t("chat.offline"),
        },
      ]);
    } finally {
      setLoading(false);
      window.setTimeout(() => {
        bottomRef.current?.scrollIntoView({ behavior: "smooth" });
      }, 30);
    }
  };

  return (
    <div className="rounded-3xl bg-white/85 border border-theme-border shadow-sm overflow-hidden flex flex-col h-[70vh] min-h-[460px]">
      {/* Header */}
      <div className="flex items-center justify-between gap-3 border-b border-theme-border px-5 py-3.5 bg-white/70">
        <div className="flex items-center gap-3 min-w-0">
          <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-theme-accent text-white shrink-0">
            <Bot className="h-5 w-5" />
          </div>
          <div className="min-w-0">
            <h2 className="text-sm font-black text-theme-text">{t("chat.name")}</h2>
            <p className="text-[11px] font-semibold text-theme-text/65 truncate">
              {t("chat.tagline")}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={onOpenMeditation}
            className="hidden sm:inline-flex items-center gap-1 rounded-xl border border-theme-border bg-white px-2.5 py-1.5 text-[11px] font-extrabold text-theme-text/75 hover:text-theme-accent"
          >
            <Flower2 className="h-3.5 w-3.5" />
            {t("chat.meditation")}
          </button>
          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 border border-emerald-200 px-2.5 py-1 text-[11px] font-extrabold text-emerald-700">
            <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
            {t("chat.online")}
          </span>
        </div>
      </div>

      {/* Messages */}
      <div className="flex-1 overflow-y-auto p-4 md:p-5 space-y-3 bg-theme-bg/35">
        {messages.map((m) => (
          <div
            key={m.id}
            className={`flex ${
              m.role === "user" ? "justify-end" : "justify-start"
            }`}
          >
            <div
              className={`max-w-[85%] rounded-2xl px-4 py-3 text-xs font-semibold leading-relaxed whitespace-pre-line shadow-xs ${
                m.role === "user"
                  ? "bg-theme-accent text-white rounded-br-sm"
                  : "bg-white border border-theme-border text-theme-text rounded-bl-sm"
              }`}
            >
              {m.role === "assistant" && (
                <div className="text-[10px] font-black uppercase tracking-wider text-theme-accent mb-1">
                  {t("chat.byline")}
                </div>
              )}
              {m.content}
            </div>
          </div>
        ))}

        {loading && (
          <div className="flex justify-start">
            <div className="inline-flex items-center gap-2 rounded-2xl bg-white border border-theme-border px-4 py-2.5 text-xs font-bold text-theme-text/65">
              <Loader2 className="h-3.5 w-3.5 animate-spin text-theme-accent" />
              {t("chat.thinking")}
            </div>
          </div>
        )}
        <div ref={bottomRef} />
      </div>

      {/* Quick Prompts + Input */}
      <div className="border-t border-theme-border bg-white/85 p-3.5 space-y-2.5">
        <div className="flex gap-2 overflow-x-auto no-scrollbar pb-0.5">
          {quickPrompts.map((q) => (
            <button
              key={q}
              type="button"
              disabled={loading}
              onClick={() => sendMessage(q)}
              className="shrink-0 rounded-full border border-theme-border bg-theme-bg/70 px-3 py-1.5 text-[11px] font-bold text-theme-text/75 hover:border-theme-accent hover:text-theme-accent transition"
            >
              {q}
            </button>
          ))}
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            sendMessage(input);
          }}
          className="flex items-center gap-2"
        >
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder={t("chat.placeholder")}
            className="flex-1 rounded-2xl border border-theme-border bg-white px-4 py-2.5 text-xs font-semibold text-theme-text outline-none focus:border-theme-accent"
          />
          <button
            type="submit"
            disabled={loading || !input.trim()}
            aria-label={t("chat.send")}
            className="inline-flex h-10 w-10 items-center justify-center rounded-2xl bg-theme-accent text-white shadow-sm hover:opacity-95 disabled:opacity-50 shrink-0"
          >
            <Send className="h-4 w-4" />
          </button>
        </form>
      </div>
    </div>
  );
}
