"use client";

import React, { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import confetti from "canvas-confetti";
import {
  Bot,
  CheckCircle2,
  ClipboardList,
  GraduationCap,
  LayoutDashboard,
  Shield,
  ShieldAlert,
} from "lucide-react";
import { GuideButton } from "@/components/guide/GuideButton";
import { Page, PageHeader } from "@/components/shell/Page";
import { SosOnboarding } from "@/components/sos/SosOnboarding";
import { SosDashboardTab } from "@/components/sos/SosDashboardTab";
import { SosLogTab } from "@/components/sos/SosLogTab";
import { SosPledgeTab } from "@/components/sos/SosPledgeTab";
import { SosAcademyTab } from "@/components/sos/SosAcademyTab";
import { SosChatTab } from "@/components/sos/SosChatTab";
import { useSosText } from "@/components/sos/useSosText";
import {
  computeSosStats,
  dateInTimezone,
  undeclaredPastDays,
  type SosBackfillEntry,
  type SosCourseCompletion,
  type SosIncident,
  type SosPageData,
  type SosProfile,
} from "@/lib/sos";
import {
  backfillSosDaysAction,
  completeSosCourseAction,
  completeSosOnboardingAction,
  deleteSosIncidentAction,
  logSosIncidentAction,
  makeSosPledgeAction,
} from "@/app/[locale]/actions";

/** Newest first, matching the server order (backfilled entries land in the past). */
function sortIncidents(list: SosIncident[]): SosIncident[] {
  return [...list].sort((a, b) => Date.parse(b.occurredAt) - Date.parse(a.occurredAt));
}

type SosTab = "dashboard" | "log" | "pledge" | "academy" | "chat";

const TABS: {
  id: SosTab;
  Icon: React.ComponentType<{ className?: string }>;
}[] = [
  { id: "dashboard", Icon: LayoutDashboard },
  { id: "log", Icon: ClipboardList },
  { id: "pledge", Icon: Shield },
  { id: "academy", Icon: GraduationCap },
  { id: "chat", Icon: Bot },
];

export function SosView({
  data,
  initialTab = "dashboard",
}: {
  data: SosPageData;
  initialTab?: SosTab;
}) {
  const router = useRouter();
  const locale = useLocale();
  const t = useTranslations("Sos");
  const text = useSosText();
  const [isPending, startTransition] = useTransition();

  const [sosProfile, setSosProfile] = useState<SosProfile>(data.sosProfile);
  const [incidents, setIncidents] = useState<SosIncident[]>(data.incidents);
  const [cleanDates, setCleanDates] = useState<string[] | null>(data.cleanDates);
  const [completions, setCompletions] = useState<SosCourseCompletion[]>(
    data.courseCompletions
  );
  const [activeTab, setActiveTab] = useState<SosTab>(initialTab);
  const [toast, setToast] = useState<{
    type: "ok" | "err";
    text: string;
  } | null>(null);

  const stats = useMemo(
    () => computeSosStats(sosProfile, incidents, completions, data.today, cleanDates),
    [sosProfile, incidents, completions, data.today, cleanDates]
  );

  // Newest first, today included until it has been declared.
  const undeclaredDays = useMemo(() => {
    if (!sosProfile.onboardedAt) return [];
    const declared = new Set([
      ...incidents.map((i) => i.localDate),
      ...(cleanDates ?? []),
    ]);
    const past = undeclaredPastDays(
      dateInTimezone(sosProfile.onboardedAt, data.timezone),
      data.today,
      declared
    );
    return declared.has(data.today) ? past : [data.today, ...past];
  }, [sosProfile.onboardedAt, incidents, cleanDates, data.today, data.timezone]);

  const showToast = (type: "ok" | "err", text: string) => {
    setToast({ type, text });
    window.setTimeout(() => {
      setToast((cur) => (cur?.text === text ? null : cur));
    }, 3500);
  };

  const handleCompleteOnboarding = () => {
    startTransition(async () => {
      const res = await completeSosOnboardingAction();
      if (res.error) {
        showToast("err", res.error);
        return;
      }
      if (res.sosProfile) setSosProfile(res.sosProfile);
      confetti({ particleCount: 40, spread: 55, origin: { y: 0.7 } });
      showToast("ok", t("toast.welcome"));
    });
  };

  const handleSubmitIncident = (payload: {
    occurredAtIso: string;
    localDate: string;
    localHour: number;
    moodBefore: string;
    moodAfter: string;
    triggerReason: string;
    note: string;
    wasResisted: boolean;
  }) => {
    startTransition(async () => {
      const res = await logSosIncidentAction(payload);
      if (res.error) {
        showToast("err", res.error);
        return;
      }
      if (res.incident) {
        const added = res.incident;
        setIncidents((prev) => sortIncidents([added, ...prev]));
        if (!added.wasResisted) {
          setCleanDates((prev) => prev?.filter((d) => d !== added.localDate) ?? null);
        }
      }
      if (res.sosProfile) setSosProfile(res.sosProfile);

      if (payload.wasResisted) {
        confetti({ particleCount: 50, spread: 60, origin: { y: 0.7 } });
        showToast(
          "ok",
          t("toast.resisted", { xp: res.xpAwarded ?? 50 })
        );
      } else {
        showToast(
          "ok",
          t("toast.logged")
        );
      }
    });
  };

  const handleBackfill = (entries: SosBackfillEntry[]) => {
    startTransition(async () => {
      const res = await backfillSosDaysAction(entries);
      if (res.error) {
        showToast("err", res.error);
        return;
      }
      const added = res.incidents ?? [];
      const relapseDates = new Set(added.map((i) => i.localDate));
      setIncidents((prev) => sortIncidents([...added, ...prev]));
      setCleanDates((prev) =>
        prev
          ? [...new Set([...prev, ...(res.cleanDates ?? [])])].filter(
              (d) => !relapseDates.has(d)
            )
          : prev
      );
      if (res.sosProfile) setSosProfile(res.sosProfile);
      showToast(
        "ok",
        added.length > 0
          ? t("toast.backfilledSlip")
          : t("toast.backfilled")
      );
    });
  };

  const handleDeleteIncident = (id: string) => {
    startTransition(async () => {
      const res = await deleteSosIncidentAction(id);
      if (res.error) {
        showToast("err", res.error);
        return;
      }
      setIncidents((prev) => prev.filter((i) => i.id !== id));
      if (res.cleanSince) {
        const cleanSince = res.cleanSince;
        setSosProfile((prev) => ({ ...prev, cleanSince }));
      }
      showToast("ok", t("toast.deleted"));
    });
  };

  const handleMakePledge = () => {
    startTransition(async () => {
      const res = await makeSosPledgeAction();
      if (res.error) {
        showToast("err", res.error);
        return;
      }
      if (res.sosProfile) setSosProfile(res.sosProfile);
      if ((res.xpAwarded ?? 0) > 0) {
        confetti({ particleCount: 45, spread: 55, origin: { y: 0.7 } });
        showToast("ok", t("toast.pledged", { xp: res.xpAwarded ?? 0 }));
      }
    });
  };

  const handleCompleteCourse = (courseId: string) => {
    startTransition(async () => {
      const res = await completeSosCourseAction(courseId);
      if (res.error) {
        showToast("err", res.error);
        return;
      }
      if (res.completion) {
        setCompletions((prev) => [res.completion!, ...prev]);
      }
      if (res.sosProfile) setSosProfile(res.sosProfile);
      confetti({ particleCount: 50, spread: 65, origin: { y: 0.7 } });
      showToast(
        "ok",
        t("toast.courseDone", { xp: res.xpAwarded ?? 100 })
      );
    });
  };

  const missedCount = undeclaredDays.filter((d) => d !== data.today).length;
  const openMeditation = () => router.push(`/${locale}/meditation`);

  return (
    <Page>
          <PageHeader Icon={ShieldAlert} title={t("header.title")} subtitle={t("header.subtitle")}>
            {sosProfile.onboardedAt && (
              <div className="flex shrink-0 items-center gap-2">
                <GuideButton id="sos" auto />
                <span className="rounded-full bg-amber-50 border border-amber-200 px-3 py-1.5 text-xs font-black text-amber-800">
                  {text.number(sosProfile.xp)} XP
                </span>
              </div>
            )}
          </PageHeader>

          {/* Toast */}
          {toast && (
            <div
              className={`flex items-center gap-2 rounded-2xl border px-4 py-2.5 text-xs font-bold shadow-xs ${
                toast.type === "ok"
                  ? "bg-emerald-50 border-emerald-200 text-emerald-800"
                  : "bg-rose-50 border-rose-200 text-rose-800"
              }`}
            >
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              <span>{toast.text}</span>
            </div>
          )}

          {/* Onboarding Gate vs Main 5-Tab App */}
          {!sosProfile.onboardedAt ? (
            <SosOnboarding
              isPending={isPending}
              onStart={handleCompleteOnboarding}
            />
          ) : (
            <>
              {/* Desktop / Tablet Segmented Tab Bar */}
              <nav className="grid grid-cols-5 gap-1.5 rounded-2xl bg-white/80 border border-theme-border p-1.5 shadow-xs">
                {TABS.map(({ id, Icon }) => {
                  const active = activeTab === id;
                  return (
                    <button
                      key={id}
                      type="button"
                      onClick={() => setActiveTab(id)}
                      className={`flex flex-col sm:flex-row items-center justify-center gap-1 sm:gap-2 rounded-xl py-2 px-2 text-[11px] sm:text-xs font-extrabold transition ${
                        active
                          ? "bg-theme-accent text-white shadow-xs"
                          : "text-theme-text/65 hover:bg-theme-bg hover:text-theme-text"
                      }`}
                    >
                      <Icon className="h-4 w-4 shrink-0" />
                      <span className="truncate">{t(`tabs.${id}`)}</span>
                      {id === "log" && missedCount > 0 && (
                        <span className="rounded-full bg-rose-500 px-1.5 text-[10px] font-black text-white">
                          {missedCount}
                        </span>
                      )}
                    </button>
                  );
                })}
              </nav>

              {/* Tab Content */}
              {activeTab === "dashboard" && (
                <SosDashboardTab
                  sosProfile={sosProfile}
                  stats={stats}
                  onQuickLog={() => setActiveTab("log")}
                />
              )}

              {activeTab === "log" && (
                <SosLogTab
                  today={data.today}
                  incidents={incidents}
                  isPending={isPending}
                  undeclaredDays={undeclaredDays}
                  onBackfill={handleBackfill}
                  onSubmitIncident={handleSubmitIncident}
                  onDeleteIncident={handleDeleteIncident}
                />
              )}

              {activeTab === "pledge" && (
                <SosPledgeTab
                  today={data.today}
                  sosProfile={sosProfile}
                  isPending={isPending}
                  onMakePledge={handleMakePledge}
                  onOpenMeditation={openMeditation}
                  onGoToLog={() => setActiveTab("log")}
                />
              )}

              {activeTab === "academy" && (
                <SosAcademyTab
                  sosProfile={sosProfile}
                  stats={stats}
                  completions={completions}
                  isPending={isPending}
                  onCompleteCourse={handleCompleteCourse}
                  onOpenMeditation={openMeditation}
                />
              )}

              {activeTab === "chat" && (
                <SosChatTab
                  sosProfile={sosProfile}
                  stats={stats}
                  incidents={incidents}
                  onOpenMeditation={openMeditation}
                />
              )}
            </>
          )}
    </Page>
  );
}
