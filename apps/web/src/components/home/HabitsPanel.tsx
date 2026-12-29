"use client";

import { useState, useEffect, type RefObject } from "react";
import { useLocale, useTranslations } from "next-intl";
import Link from "next/link";
import { format, parseISO, subWeeks, addWeeks } from "date-fns";
import { CalendarDays, ChevronLeft, ChevronRight, ChevronDown, Pencil, CheckCircle, XCircle, MoreHorizontal, Lock, Maximize2, Minimize2 } from "lucide-react";
import { DuoButton } from "@/components/ui/DuoButton";
import { HabitActionsSheet } from "@/components/home/HabitActionsSheet";
import { GuideButton } from "@/components/guide/GuideButton";
import { HabitMonthView } from "@/components/home/HabitMonthView";
import { MonthOverviewCalendar } from "@/components/home/MonthOverviewCalendar";
import { weeklyTarget } from "@/lib/habit_schedule";
import { TaskBoard } from "@/components/tasks/TaskBoard";
import { useIsPhone } from "@/hooks/useIsPhone";
import type { DashboardData, HabitWithLog, Task, UserPreferences } from "@/lib/types";
import { toggleHabitPrivacyAction } from "@/app/[locale]/actions";

// Bottom half of the home screen (scrolls internally). Two tabs share the pane:
// the weekly habit list + DailyBean mood grid, or the task board. The weekly
// header (week nav + day strip) is shared by both tabs; only the habits tab
// shows the completion badge. All navigation and mutations are delegated to
// HomeView via callbacks so this stays a pure view.
export function HabitsPanel({
  scrollRef,
  data,
  habits,
  activeTab,
  isNavigating,
  completedCount,
  totalCount,
  pendingIds,
  onSelectDate,
  onToday,
  onRefresh,
  onEditHabit,
  onToggle,
  onDoIt,
  onIncrement,
  onFail,
  isMaximized,
  onToggleMaximized,
  preferences,
  onUpdatePreferences,
  onSelectTab,
  onOpenPomodoro,
  autoGuide,
  onAddHabit,
}: {
  scrollRef: RefObject<HTMLElement>;
  data: DashboardData;
  habits: HabitWithLog[];
  activeTab: "habits" | "tasks";
  isNavigating: boolean;
  completedCount: number;
  totalCount: number;
  pendingIds: Set<string>;
  onSelectDate: (dateStr: string) => void;
  onToday: () => void;
  onRefresh: () => void;
  onEditHabit: (habit: HabitWithLog) => void;
  onToggle: (habit: HabitWithLog) => void;
  onDoIt: (habit: HabitWithLog) => void;
  onIncrement: (habit: HabitWithLog, amount: number) => void;
  /** Toggle the "failed" mark for the viewed day. */
  onFail: (habit: HabitWithLog) => void;
  /** Desktop only: the active tab takes the whole workspace, hiding the pet room. */
  isMaximized: boolean;
  onToggleMaximized: () => void;
  /** User calendar & display preferences */
  preferences?: UserPreferences;
  /** Persist updated UI preferences */
  onUpdatePreferences?: (patch: Partial<UserPreferences>) => void;
  /** Switch between habits and tasks tabs */
  onSelectTab?: (tab: "habits" | "tasks") => void;
  /** Open the Floating Pomodoro & Music widget for a task */
  onOpenPomodoro?: (task: Task) => void;
  /** Whether a first-time guide may open by itself right now. */
  autoGuide: boolean;
  onAddHabit: () => void;
}) {
  const t = useTranslations("Home");
  const locale = useLocale();
  const effectivePreferences = preferences ?? data.profile.preferences;
  const isPhone = useIsPhone();
  // Phones start with just the list; the 📅 button brings the calendar tools back.
  const [showCalendar, setShowCalendar] = useState(false);
  const isSimple = isPhone && !showCalendar;
  const [savedCalendarView, setCalendarViewMode] = useState<"week" | "month" | "year">(
    effectivePreferences?.calendarView ?? "week"
  );

  const calendarViewMode = isSimple ? "week" : savedCalendarView;

  useEffect(() => {
    if (effectivePreferences?.calendarView) {
      setCalendarViewMode(effectivePreferences.calendarView);
    }
  }, [effectivePreferences?.calendarView]);

  const handleSelectCalendarView = (mode: "week" | "month" | "year") => {
    setCalendarViewMode(mode);
    if (activeTab === "tasks" && (mode === "week" || mode === "month")) {
      onUpdatePreferences?.({ calendarView: mode, taskView: mode });
      return;
    }
    onUpdatePreferences?.({ calendarView: mode });
  };

  const activeTopView: "week" | "month" | "year" =
    activeTab === "tasks"
      ? calendarViewMode === "year"
        ? "year"
        : effectivePreferences?.taskView === "month"
        ? "month"
        : "week"
      : calendarViewMode;

  const [localPrivate, setLocalPrivate] = useState<Record<string, boolean>>({});
  // Habit cards whose month calendar is open.
  const [expandedIds, setExpandedIds] = useState<Set<string>>(() => new Set());

  // Habit whose "⋯" menu is open.
  const [menuHabit, setMenuHabit] = useState<HabitWithLog | null>(null);

  const toggleExpanded = (id: string) => {
    setExpandedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const handleTogglePrivacy = async (habit: HabitWithLog) => {
    const current = localPrivate[habit.id] ?? habit.isPrivate ?? false;
    const nextVal = !current;
    setLocalPrivate((prev) => ({ ...prev, [habit.id]: nextVal }));
    await toggleHabitPrivacyAction(habit.id, nextVal);
    onRefresh();
  };

  // Completions in the shown week; the viewed day uses the optimistic flag so a
  // tick updates "2/3 this week" before the server round trip.
  const weeklyDoneCount = (habit: HabitWithLog) =>
    (data.weekDates ?? []).filter((d) =>
      d === data.currentDate ? habit.isCompleted : habit.weeklyLogs?.[d]
    ).length;

  const maximizeLabel = isMaximized
    ? t(activeTab === "tasks" ? "restoreBoard" : "restoreHabits")
    : t(activeTab === "tasks" ? "maximizeBoard" : "maximizeHabits");

  // Shared weekly header: week navigation + day strip. Rendered above both tabs
  // so tasks get the same week bar; the completion badge is habits-only.
  const weekHeader = (
    <div className="mb-4 flex flex-col gap-3 md:mb-6 md:gap-4">
      {isPhone && (
        <div className="flex items-center gap-2">
          <h2 className="min-w-0 flex-1 truncate text-2xl font-black text-theme-text">
            {activeTab === "tasks"
              ? t("tasks")
              : data.isToday
              ? t("todayHeading")
              : format(parseISO(data.currentDate), "dd/MM")}
            {activeTab === "habits" && totalCount > 0 && (
              <span className="ml-2 text-base font-bold tabular-nums text-theme-text/60">
                {completedCount}/{totalCount}
              </span>
            )}
          </h2>
          {!data.isToday && activeTab === "habits" && (
            <button type="button" onClick={onToday} className="min-h-11 rounded-full px-3 text-sm font-bold text-theme-accent">
              {t("todayHeading")}
            </button>
          )}
          {(activeTab === "habits" || isSimple) && <GuideButton key={activeTab} id={activeTab} auto={autoGuide} />}
          <button
            type="button"
            aria-label={t("calendarTools")}
            aria-pressed={showCalendar}
            onClick={() => setShowCalendar((v) => !v)}
            className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-full ${
              showCalendar ? "bg-theme-accent text-white" : "text-theme-text/70"
            }`}
          >
            <CalendarDays className="h-5 w-5" />
          </button>
        </div>
      )}
      <div className={`${isSimple ? "hidden" : "flex"} items-center justify-between flex-wrap gap-2`}>
        <div className="flex items-center gap-2 flex-wrap">
          <div className="flex items-center gap-1 bg-theme-card-bg px-2 py-1 rounded-full shadow-sm border border-theme-card-border">
            <button
              type="button"
              aria-label={t("prevDay")}
              onClick={() => onSelectDate(format(subWeeks(parseISO(data.currentDate), 1), "yyyy-MM-dd"))}
              className="p-1 hover:bg-theme-accent-light rounded-full transition-colors"
            >
              <ChevronLeft className="w-5 h-5 text-theme-text/60" />
            </button>
            <div className="text-sm font-bold text-theme-accent text-center min-w-[110px]">
              {data.weekDates ? `${format(parseISO(data.weekDates[0]), "dd/MM")} - ${format(parseISO(data.weekDates[6]), "dd/MM")}` : format(parseISO(data.currentDate), "dd/MM/yyyy")}
            </div>
            <button
              type="button"
              aria-label={t("nextDay")}
              onClick={() => onSelectDate(format(addWeeks(parseISO(data.currentDate), 1), "yyyy-MM-dd"))}
              className="p-1 hover:bg-theme-accent-light rounded-full transition-colors"
            >
              <ChevronRight className="w-5 h-5 text-theme-text/60" />
            </button>
          </div>

          {/* Quick Calendar View Selector: Week / Month / Year */}
          <div className="inline-flex items-center bg-theme-card-bg p-1 rounded-full border border-theme-card-border shadow-sm text-xs font-bold">
            <button
              type="button"
              onClick={() => handleSelectCalendarView("week")}
              className={`px-2.5 py-1 rounded-full transition-all text-xs font-bold ${
                activeTopView === "week"
                  ? "bg-theme-accent text-white shadow-sm"
                  : "text-theme-text/60 hover:text-theme-accent"
              }`}
            >
              {t("viewWeek")}
            </button>
            <button
              type="button"
              onClick={() => handleSelectCalendarView("month")}
              className={`px-2.5 py-1 rounded-full transition-all text-xs font-bold ${
                activeTopView === "month"
                  ? "bg-theme-accent text-white shadow-sm"
                  : "text-theme-text/60 hover:text-theme-accent"
              }`}
            >
              {t("viewMonth")}
            </button>
            <button
              type="button"
              onClick={() => handleSelectCalendarView("year")}
              className={`px-2.5 py-1 rounded-full transition-all text-xs font-bold ${
                activeTopView === "year"
                  ? "bg-theme-accent text-white shadow-sm"
                  : "text-theme-text/60 hover:text-theme-accent"
              }`}
            >
              {t("viewYear")}
            </button>
          </div>
        </div>

        <div className="hidden items-center gap-2 md:flex">
          {!data.isToday && (
            <button
              type="button"
              onClick={onToday}
              className="bg-theme-accent text-white text-[10px] font-black px-3 py-1.5 rounded-full shadow-sm uppercase tracking-wider hover:brightness-110"
            >
              {t("todayHeading")}
            </button>
          )}
          {activeTab === "habits" && (
            <span className="text-sm font-bold text-theme-text bg-theme-card-bg px-3 py-1.5 rounded-full shadow-sm border border-theme-card-border">
              {t("completed", { completed: completedCount, total: totalCount })}
            </span>
          )}
          {!isPhone && activeTab === "habits" && <GuideButton id="habits" auto={autoGuide} />}
          <button
            type="button"
            onClick={onToggleMaximized}
            aria-label={maximizeLabel}
            title={maximizeLabel}
            className="hidden md:flex items-center justify-center w-8 h-8 rounded-full bg-theme-card-bg border border-theme-card-border shadow-sm text-theme-text/60 hover:text-theme-accent hover:bg-theme-accent-light transition-colors"
          >
            {isMaximized ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
          </button>
        </div>
      </div>

      {/* DailyBean Mood Grid: Days of Week row */}
      {data.weekDates && !(isSimple && activeTab === "tasks") && (
        <div className="flex justify-between bg-theme-card-bg p-2 rounded-3xl shadow-sm border border-theme-card-border">
          {data.weekDates.map((dateStr, i) => {
            const dateObj = parseISO(dateStr);
            const isSelected = dateStr === data.currentDate;
            const isRealToday = dateStr === data.today;
            const dayNames = t("weekdaysShort").split(",");

            // Trích xuất thông tin cảm xúc từ logs
            const moodLog = data.moodLogs?.[dateStr];

            // Đếm số công việc chưa hoàn thành có hạn vào ngày này
            const pendingTasksCount = (data.tasks || []).filter(
              (t) => t.deadline && t.deadline.slice(0, 10) === dateStr && t.status !== "done"
            ).length;

            const MOOD_DESIGNS: Record<string, { bg: string; border: string; text: string; emoji: string }> = {
              awesome: { bg: "bg-pink-100 hover:bg-pink-200 border-pink-200", border: "border-pink-300", text: "text-pink-700", emoji: "😆" },
              good: { bg: "bg-emerald-100 hover:bg-emerald-200 border-emerald-200", border: "border-emerald-300", text: "text-emerald-700", emoji: "🙂" },
              neutral: { bg: "bg-amber-100 hover:bg-amber-200 border-amber-200", border: "border-amber-300", text: "text-amber-700", emoji: "😐" },
              bad: { bg: "bg-blue-100 hover:bg-blue-200 border-blue-200", border: "border-blue-300", text: "text-blue-700", emoji: "🙁" },
              awful: { bg: "bg-red-100 hover:bg-red-200 border-red-200", border: "border-red-300", text: "text-red-700", emoji: "😭" },
            };

            const moodDesign = moodLog ? MOOD_DESIGNS[moodLog.mood] : null;

            let btnStyles = "hover:bg-theme-accent-light text-theme-text/60 border-transparent";
            if (isSelected) {
              btnStyles = "bg-theme-accent text-white shadow-md scale-105 border-transparent";
            } else if (moodDesign) {
              btnStyles = `${moodDesign.bg} ${moodDesign.text} border-2 ${moodDesign.border}`;
            }

            return (
              <button
                type="button"
                key={dateStr}
                onClick={() => onSelectDate(dateStr)}
                className={`group flex flex-col items-center justify-center w-11 h-14 rounded-2xl transition-all relative border ${btnStyles}`}
              >
                {isRealToday && !isSelected && (
                  <span className="absolute -top-1 left-1.5 w-2 h-2 bg-amber-400 rounded-full z-10 animate-pulse"></span>
                )}

                {/* Pending Tasks badge for this day */}
                {pendingTasksCount > 0 && (
                  <span
                    title={`${pendingTasksCount} việc cần làm`}
                    className={`absolute -top-1.5 -right-1 min-w-[17px] h-4 px-1 rounded-full text-[9px] font-black flex items-center justify-center shadow-sm z-10 ${
                      isSelected ? "bg-white text-theme-accent border border-theme-accent" : "bg-theme-accent text-white"
                    }`}
                  >
                    {pendingTasksCount}
                  </span>
                )}

                <span className={`text-[9px] font-bold mb-0.5 uppercase tracking-wider ${isSelected ? "text-white/70" : "text-theme-text/40"}`}>
                  {dayNames[i]}
                </span>

                {moodDesign ? (
                  <span className="text-lg leading-none animate-bounce-slow mt-0.5 select-none">{moodDesign.emoji}</span>
                ) : (
                  <span className="text-base font-black leading-none">{format(dateObj, "dd")}</span>
                )}

                {/* Dotted placeholder for missing mood */}
                {!moodDesign && !isSelected && (
                  <span className="w-1 h-1 rounded-full bg-black/10 mt-1"></span>
                )}

                {/* Interactive CSS Tooltip Card */}
                {moodLog && moodDesign && (
                  <div className="absolute bottom-full left-1/2 -translate-x-1/2 mb-2.5 w-48 hidden group-hover:block bg-white/95 border border-amber-900/10 p-3 rounded-2xl shadow-xl z-50 text-left pointer-events-none text-theme-text animate-fade-in">
                    <div className="text-[9px] font-black text-theme-text/35 uppercase tracking-wider mb-1">Nhật ký hôm đó</div>
                    <div className="flex items-center gap-1.5 mb-1.5">
                      <span className="text-base leading-none">{moodDesign.emoji}</span>
                      <span className={`text-xs font-black capitalize ${moodDesign.text}`}>{moodLog.mood}</span>
                    </div>
                    {moodLog.activities.length > 0 && (
                      <div className="flex flex-wrap gap-1 mb-1.5">
                        {moodLog.activities.map(act => (
                          <span key={act} className="text-[8px] font-bold bg-black/[0.04] px-1.5 py-0.5 rounded-full text-theme-text/60">
                            {act}
                          </span>
                        ))}
                      </div>
                    )}
                    {moodLog.note && (
                      <p className="text-[10px] font-medium text-theme-text/75 leading-relaxed italic border-t border-black/[0.03] pt-1.5">
                        &ldquo;{moodLog.note}&rdquo;
                      </p>
                    )}
                  </div>
                )}
              </button>
            )
          })}
        </div>
      )}
    </div>
  );

  return (
    <section ref={scrollRef} className={`flex-[1.3] min-h-0 bg-earth-bg px-4 pt-4 md:p-8 pb-28 overflow-y-visible md:overflow-y-auto transition-opacity duration-300 ${isNavigating ? "opacity-50 pointer-events-none" : ""}`}>
      {weekHeader}

      {activeTab === "habits" && calendarViewMode === "month" ? (
        <div className="space-y-6">
          <MonthOverviewCalendar
            currentDate={data.currentDate}
            today={data.today}
            habits={habits}
            tasks={data.tasks || []}
            moodLogs={data.moodLogs}
            onSelectDate={(d) => {
              onSelectDate(d);
              handleSelectCalendarView("week");
            }}
            onBackToWeek={() => handleSelectCalendarView("week")}
          />
        </div>
      ) : calendarViewMode === "year" ? (
        <div className="bg-theme-card-bg p-6 rounded-3xl border border-theme-card-border shadow-sm text-center space-y-4">
          <div className="w-14 h-14 mx-auto rounded-2xl bg-amber-100 flex items-center justify-center text-3xl">
            📈
          </div>
          <h3 className="text-lg font-black text-theme-text">Tổng quan tiến độ cả năm</h3>
          <p className="text-xs text-theme-text/60 max-w-md mx-auto leading-relaxed">
            Xem biểu đồ thói quen, chuỗi ngày streak kỷ lục, phân bố hoàn thành theo tháng và lịch sử tâm trạng trong năm của bạn.
          </p>
          <div className="flex justify-center gap-3 pt-2">
            <Link
              href={`/${locale}/analytics`}
              className="px-5 py-2.5 rounded-full bg-theme-accent text-white text-xs font-bold shadow-md hover:brightness-110 flex items-center gap-1.5 transition-transform active:scale-95"
            >
              <span>Xem Thống kê & Phân tích chi tiết</span>
              <span aria-hidden>→</span>
            </Link>
            <button
              type="button"
              onClick={() => handleSelectCalendarView("week")}
              className="px-4 py-2.5 rounded-full bg-black/5 dark:bg-white/5 text-theme-text text-xs font-bold hover:bg-black/10 transition-colors"
            >
              Quay lại Tuần
            </button>
          </div>
        </div>
      ) : activeTab === "habits" ? (
        (() => {
          const allTasks = data.tasks || [];
          const overdueTasksCount = allTasks.filter(
            (task) => task.status !== "done" && task.deadline && task.deadline.slice(0, 10) < data.today
          ).length;
          const dueTodayTasksCount = allTasks.filter(
            (task) => task.status !== "done" && task.deadline && task.deadline.slice(0, 10) === data.today
          ).length;
          const taskReminderBanner =
            (overdueTasksCount > 0 || dueTodayTasksCount > 0) && onSelectTab ? (
              <button
                type="button"
                onClick={() => onSelectTab("tasks")}
                className={`mb-5 w-full flex items-center justify-between gap-3 px-4 py-2.5 rounded-2xl border text-left transition-all hover:shadow-sm active:scale-[0.99] ${
                  overdueTasksCount > 0
                    ? "bg-red-50/90 border-red-200 text-red-800 hover:bg-red-50"
                    : "bg-amber-50/90 border-amber-200 text-amber-900 hover:bg-amber-50"
                }`}
              >
                <div className="flex items-center gap-2 min-w-0 text-xs font-bold">
                  <span className="shrink-0">{overdueTasksCount > 0 ? "⚠️" : "📋"}</span>
                  <span className="truncate">
                    {overdueTasksCount > 0 && (
                      <span className="font-black text-red-700">
                        {overdueTasksCount} việc quá hạn
                      </span>
                    )}
                    {overdueTasksCount > 0 && dueTodayTasksCount > 0 && " · "}
                    {dueTodayTasksCount > 0 && (
                      <span>{dueTodayTasksCount} việc hạn hôm nay</span>
                    )}
                  </span>
                </div>
                <span className="text-[11px] font-black shrink-0 underline underline-offset-2">
                  Xem Công việc →
                </span>
              </button>
            ) : null;

          return totalCount === 0 ? (
            <>
              {taskReminderBanner}
              <div className="flex flex-col items-center justify-center gap-3 rounded-2xl border-2 border-dashed border-gray-200 px-6 py-12 text-center">
                <span className="text-4xl">🌱</span>
                <p className="font-bold text-theme-text">{t("empty")}</p>
                <p className="max-w-xs text-sm text-theme-text/60">{t("emptyHint")}</p>
                <DuoButton type="button" onClick={onAddHabit} className="mt-2 normal-case tracking-normal">
                  {t("addHabit")}
                </DuoButton>
              </div>
            </>
          ) : (
            <div className="space-y-5 md:space-y-8">
              {taskReminderBanner}
              {[
              { id: "morning", label: t("morning"), items: habits.filter(h => h.timeOfDay === "morning") },
              { id: "afternoon", label: t("afternoon"), items: habits.filter(h => h.timeOfDay === "afternoon") },
              { id: "evening", label: t("evening"), items: habits.filter(h => h.timeOfDay === "evening") },
              { id: "anytime", label: t("anytime"), items: habits.filter(h => !h.timeOfDay || h.timeOfDay === "anytime") }
            ].map(section => {
              if (section.items.length === 0) return null;
              return (
                <div key={section.id} className="space-y-2 md:space-y-3">
                  <h3 className="text-sm md:text-lg font-bold text-earth-brown flex items-center gap-2">
                    {section.label}
                  </h3>
                  {/* Maximized (desktop): the extra width becomes a card grid. */}
                  <div className={isMaximized ? "space-y-3 md:space-y-0 md:grid md:grid-cols-2 2xl:grid-cols-3 md:gap-3" : "space-y-3"}>
                  {section.items.map((habit) => (
                    <div
                      key={habit.id}
                      className={`bg-theme-card-bg px-4 py-2.5 md:p-4 rounded-3xl border flex flex-col transition-all shadow-sm hover:shadow-md hover:-translate-y-0.5 ${
                        habit.isCompleted
                          ? "border-theme-card-border opacity-60"
                          : habit.isFailed
                          ? "border-red-200 bg-red-50/40 opacity-70"
                          : habit.type === "negative"
                          ? "border-red-200 bg-red-50/50"
                          : "border-theme-card-border"
                      }`}
                    >
                      <div className="flex items-center justify-between w-full">
                        <div className="flex items-center gap-4 min-w-0 flex-1">
                        <button
                          type="button"
                          aria-label={t("edit")}
                          title={t("edit")}
                          onClick={() => onEditHabit(habit)}
                          className={`w-12 h-12 rounded-xl hidden md:flex items-center justify-center text-2xl shrink-0 transition-colors group relative ${
                            habit.type === "negative" ? "bg-red-100 hover:bg-red-200" : "bg-theme-accent-light hover:bg-theme-border/20"
                          }`}
                        >
                          <span className="group-hover:opacity-0 transition-opacity">
                            {habit.type === "timer" ? "⏳" : habit.type === "negative" ? "💥" : "💧"}
                          </span>
                          <Pencil className={`w-5 h-5 absolute opacity-0 group-hover:opacity-100 transition-opacity ${
                            habit.type === "negative" ? "text-red-500" : "text-theme-accent"
                          }`} />
                        </button>
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <h3
                              className={`font-bold break-words md:truncate ${
                                habit.isCompleted ? "line-through text-gray-400" : habit.isFailed ? "line-through text-red-400" : habit.type === "negative" ? "text-red-600" : "text-earth-text"
                              }`}
                            >
                              {habit.title}
                            </h3>
                            {(localPrivate[habit.id] ?? habit.isPrivate) && (
                              <span title={t("nowPrivate")} className="shrink-0">
                                <Lock size={13} className="text-amber-600" aria-label={t("nowPrivate")} />
                              </span>
                            )}
                          </div>
                           <p className={`text-sm font-medium ${habit.type === "negative" ? "text-red-400" : "text-gray-400"} flex items-center gap-1.5 flex-wrap`}>
                            {/* Plain daily habits need no label on a phone. */}
                            <span className={habit.type === "boolean" && weeklyTarget(habit.frequency) === 0 ? "hidden md:inline" : ""}>
                              {habit.type === "timer" && habit.config.target_time
                                ? t("minutes", { count: Math.round(habit.config.target_time / 60) })
                                : habit.type === "counter" && habit.config.target_count
                                ? t("targetGoal", { count: habit.config.target_count })
                                : habit.type === "negative"
                                ? t("noViolate")
                                : weeklyTarget(habit.frequency) > 0
                                ? t("weeklyQuota", { done: weeklyDoneCount(habit), target: weeklyTarget(habit.frequency) })
                                : t("daily")}
                            </span>
                            {habit.streak !== undefined && habit.streak > 0 && (
                              <>
                                <span className={habit.type === "boolean" && weeklyTarget(habit.frequency) === 0 ? "hidden text-gray-300 md:inline" : "text-gray-300"}>•</span>
                                <span className="flex items-center gap-0.5 text-orange-600 font-semibold text-xs">
                                  🔥 {weeklyTarget(habit.frequency) > 0
                                    ? t("streakWeeks", { count: habit.streak })
                                    : t("streakDays", { count: habit.streak })}
                                </span>
                              </>
                            )}
                            {habit.strength !== undefined && habit.strength > 0 && (
                              <>
                                <span className="hidden text-gray-300 md:inline">•</span>
                                <span className="hidden text-xs font-semibold text-theme-accent md:inline" title={t("strengthHint")}>
                                  💪 {habit.strength}%
                                </span>
                              </>
                            )}
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center gap-1 shrink-0">
                      {habit.isCompleted ? (
                        <button
                          type="button"
                          aria-label={t("undo")}
                          title={t("undo")}
                          disabled={pendingIds.has(habit.id)}
                          onClick={() => onToggle(habit)}
                          className="flex h-11 w-11 shrink-0 items-center justify-center disabled:opacity-50"
                        >
                          <CheckCircle className={`w-8 h-8 ${habit.type === "negative" ? "text-red-500" : "text-green-500"}`} />
                        </button>
                      ) : habit.isFailed ? (
                        <button
                          type="button"
                          aria-label={t("undoFail")}
                          title={t("undoFail")}
                          disabled={pendingIds.has(habit.id)}
                          onClick={() => onFail(habit)}
                          className="flex h-11 w-11 shrink-0 items-center justify-center disabled:opacity-50"
                        >
                          <XCircle className="w-8 h-8 text-red-500" />
                        </button>
                      ) : (
                      <div className="flex items-center gap-2 shrink-0">
                      {habit.type === "counter" ? (
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            disabled={pendingIds.has(habit.id)}
                            onClick={() => onIncrement(habit, -1)}
                            className={`${habit.value ? "" : "invisible md:visible"} w-10 h-10 md:w-8 md:h-8 rounded-full bg-gray-100 flex items-center justify-center font-bold hover:bg-gray-200 text-gray-600 disabled:opacity-50`}
                          >
                            -
                          </button>
                          <span className="font-bold tabular-nums min-w-[2.5rem] text-center text-earth-text">
                            {habit.value || 0}/{habit.config.target_count || 1}
                          </span>
                          <button
                            type="button"
                            disabled={pendingIds.has(habit.id)}
                            onClick={() => onIncrement(habit, 1)}
                            className="w-10 h-10 md:w-8 md:h-8 rounded-full bg-fire-orange flex items-center justify-center font-bold text-white hover:bg-orange-600 shadow-sm disabled:opacity-50"
                          >
                            +
                          </button>
                        </div>
                      ) : habit.type === "negative" ? (
                        <button
                          type="button"
                          disabled={pendingIds.has(habit.id)}
                          onClick={() => onDoIt(habit)}
                          className="shrink-0 bg-red-100 text-red-600 border-2 border-red-200 hover:bg-red-200 font-bold px-4 py-2 rounded-xl transition-colors disabled:opacity-50"
                        >
                          {t("violate")}
                        </button>
                      ) : isPhone && habit.type === "boolean" ? (
                        // Same spot and size as the green tick it turns into.
                        <button
                          type="button"
                          aria-label={`${t("markDone")}: ${habit.title}`}
                          disabled={pendingIds.has(habit.id)}
                          onClick={() => onDoIt(habit)}
                          className="flex h-11 w-11 shrink-0 items-center justify-center disabled:opacity-50"
                        >
                          <span className="h-8 w-8 rounded-full border-[3px] border-theme-text/30" />
                        </button>
                      ) : (
                        <DuoButton
                          variant="primary"
                          size="sm"
                          className="shrink-0"
                          disabled={pendingIds.has(habit.id)}
                          onClick={() => onDoIt(habit)}
                        >
                          {t(habit.type === "timer" ? "startTimer" : "markDone")}
                        </DuoButton>
                      )}
                      </div>
                      )}
                      <button
                        type="button"
                        onClick={() => setMenuHabit(habit)}
                        aria-label={t("moreActions", { title: habit.title })}
                        aria-haspopup="dialog"
                        className="-mr-2 flex h-11 w-9 items-center justify-center rounded-full text-theme-text/50 hover:bg-theme-accent-light hover:text-theme-text"
                      >
                        <MoreHorizontal className="h-5 w-5" />
                      </button>
                      </div>
                      </div>

                      {/* Mini Weekly Beans Progress */}
                      {data.weekDates && (!isPhone || expandedIds.has(habit.id)) && (
                        <div className="mt-3 pt-2.5 border-t border-black/[0.03] flex items-center justify-between gap-2">
                          <span className="min-w-0 truncate text-[10px] font-bold text-theme-text/40 uppercase tracking-wider">{t("weeklyPerformance")}</span>
                          <div className="flex shrink-0 items-center gap-1.5">
                            {data.weekDates.map((dateStr, i) => {
                              const isPast = dateStr < data.today;
                              const completed = habit.weeklyLogs?.[dateStr];
                              const failed = habit.weeklyFailed?.[dateStr];
                              const dayNames = t("weekdaysShort").split(",");

                              let bgClass = "bg-black/[0.04]";
                              let textClass = "text-theme-text/30";
                              let tooltipText = `${dayNames[i]}: ${t("notDone")}`;

                              if (completed) {
                                bgClass = "bg-theme-accent";
                                textClass = "text-white";
                                tooltipText = `${dayNames[i]}: ${t("completedText")} 🎉`;
                              } else if (failed) {
                                bgClass = "bg-red-400";
                                textClass = "text-white";
                                tooltipText = `${dayNames[i]}: ${t("failedText")}`;
                              } else if (isPast) {
                                bgClass = "bg-black/[0.12]";
                                textClass = "text-theme-text/50";
                              }

                              return (
                                <div
                                  key={dateStr}
                                  className={`w-7 h-7 rounded-full flex items-center justify-center text-[9px] font-extrabold transition-all duration-200 hover:scale-105 select-none shadow-sm border border-black/[0.03] ${bgClass} ${textClass}`}
                                  title={tooltipText}
                                >
                                  {dayNames[i]}
                                </div>
                              );
                            })}
                            <button
                              type="button"
                              onClick={() => toggleExpanded(habit.id)}
                              aria-expanded={expandedIds.has(habit.id)}
                              aria-label={t(expandedIds.has(habit.id) ? "collapseMonth" : "expandMonth")}
                              title={t(expandedIds.has(habit.id) ? "collapseMonth" : "expandMonth")}
                              className="ml-0.5 w-7 h-7 rounded-full flex items-center justify-center text-theme-text/40 hover:text-theme-accent hover:bg-theme-accent-light transition-colors"
                            >
                              <ChevronDown className={`w-4 h-4 transition-transform ${expandedIds.has(habit.id) ? "rotate-180" : ""}`} />
                            </button>
                          </div>
                        </div>
                      )}

                      {expandedIds.has(habit.id) && (
                        <HabitMonthView
                          habit={habit}
                          today={data.today}
                          currentDate={data.currentDate}
                          onRefresh={onRefresh}
                        />
                      )}
                    </div>
                  ))}
                  </div>
                </div>
              );
            })}
            </div>
          );
        })()
      ) : (
        <div className="space-y-6">
          <TaskBoard
            tasks={data.tasks || []}
            onRefresh={onRefresh}
            weekStart={data.weekDates?.[0]}
            weekEnd={data.weekDates?.[6]}
            weekDates={data.weekDates}
            currentDate={data.currentDate}
            today={data.today}
            defaultTaskView={effectivePreferences?.taskView ?? "kanban"}
            onTaskViewChange={(mode) => onUpdatePreferences?.({ taskView: mode })}
            onSelectDate={onSelectDate}
            onOpenPomodoro={onOpenPomodoro}
            autoGuide={autoGuide}
            asList={isSimple}
          />
        </div>
      )}
      {menuHabit && (
        <HabitActionsSheet
          habit={menuHabit}
          isPrivate={localPrivate[menuHabit.id] ?? menuHabit.isPrivate ?? false}
          onClose={() => setMenuHabit(null)}
          onEdit={() => onEditHabit(menuHabit)}
          onFail={
            menuHabit.type === "negative" || menuHabit.isCompleted || menuHabit.isFailed
              ? undefined
              : () => onFail(menuHabit)
          }
          onHistory={isPhone ? () => toggleExpanded(menuHabit.id) : undefined}
          isHistoryOpen={expandedIds.has(menuHabit.id)}
          onTogglePrivacy={() => handleTogglePrivacy(menuHabit)}
        />
      )}
    </section>
  );
}
