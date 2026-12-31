"use client";

import React, { useMemo, useState, useEffect, useRef } from "react";
import { createPortal } from "react-dom";
import { useLocale, useTranslations } from "next-intl";
import {
  DndContext,
  DragOverlay,
  PointerSensor,
  TouchSensor,
  pointerWithin,
  useSensor,
  useSensors,
  useDroppable,
  useDraggable,
  type DragEndEvent,
  type DragStartEvent,
} from "@dnd-kit/core";
import {
  Plus,
  Clock,
  Check,
  ChevronLeft,
  ChevronRight,
  GripVertical,
  Calendar as CalendarIcon,
  Play,
  AlertTriangle,
  Edit2,
  X,
  User,
} from "lucide-react";
import {
  format,
  parseISO,
  startOfMonth,
  endOfMonth,
  startOfWeek,
  endOfWeek,
  eachDayOfInterval,
  addMonths,
  subMonths,
  isSameMonth,
} from "date-fns";
import type { Task } from "@/lib/types";
import { ModalShell } from "@/components/ui/ModalShell";
import { dayMonth } from "./MobileTaskList";

interface Subtask {
  id: string;
  text: string;
  completed: boolean;
}

function parseSubtasks(notes: string | null): Subtask[] {
  if (!notes) return [];
  try {
    const parsed = JSON.parse(notes);
    if (Array.isArray(parsed)) return parsed;
    return [{ id: "legacy", text: notes, completed: false }];
  } catch {
    return [{ id: "legacy", text: notes, completed: false }];
  }
}

interface TaskCalendarViewProps {
  mode: "week" | "month";
  tasks: Task[];
  weekDates: string[];
  currentDate?: string;
  today?: string;
  onCreateForDate: (dateStr: string) => void;
  onEditTask: (task: Task) => void;
  onToggleDone: (task: Task) => void;
  onStartFocus: (task: Task) => void;
  onUpdateNotes: (taskId: string, notesJson: string) => Promise<void>;
  onUpdateDeadline: (taskId: string, deadline: string | null) => Promise<void> | void;
  onPlayPop: () => void;
}

/** Keys of the day names, in the order of the columns. */
const WEEK_DAYS = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"] as const;

const PRIORITY_RANK: Record<Task["priority"], number> = {
  high: 0,
  medium: 1,
  low: 2,
};

function sortDayTasks(list: Task[]): Task[] {
  return [...list].sort((a, b) => {
    if (a.status === "done" && b.status !== "done") return 1;
    if (a.status !== "done" && b.status === "done") return -1;
    if (a.status === "in_progress" && b.status !== "in_progress") return -1;
    if (a.status !== "in_progress" && b.status === "in_progress") return 1;
    return PRIORITY_RANK[a.priority] - PRIORITY_RANK[b.priority];
  });
}

function toDeadlineISO(dateStr: string): string {
  // Anchor at noon UTC so `.slice(0, 10)` and `.split("T")[0]` stay date-stable across timezones.
  return `${dateStr}T12:00:00.000Z`;
}

export const TaskCalendarView: React.FC<TaskCalendarViewProps> = ({
  mode,
  tasks,
  weekDates,
  currentDate,
  today,
  onCreateForDate,
  onEditTask,
  onToggleDone,
  onStartFocus,
  onUpdateNotes,
  onUpdateDeadline,
  onPlayPop,
}) => {
  const tc = useTranslations("TaskCalendar");
  const locale = useLocale();
  const realToday = today || format(new Date(), "yyyy-MM-dd");
  const initialRefDate = currentDate || realToday;

  const [viewMonth, setViewMonth] = useState<Date>(() =>
    startOfMonth(parseISO(initialRefDate))
  );
  const [selectedDate, setSelectedDate] = useState<string>(initialRefDate);
  const [activeTask, setActiveTask] = useState<Task | null>(null);
  const [inspectingTaskId, setInspectingTaskId] = useState<string | null>(null);
  const lastDragEndRef = useRef(0);

  const inspectingTask = useMemo(
    () => (inspectingTaskId ? tasks.find((t) => t.id === inspectingTaskId) ?? null : null),
    [inspectingTaskId, tasks]
  );

  const handleSafeInspect = (task: Task) => {
    if (Date.now() - lastDragEndRef.current < 160) return;
    setInspectingTaskId(task.id);
  };

  useEffect(() => {
    if (currentDate) {
      setViewMonth(startOfMonth(parseISO(currentDate)));
      setSelectedDate(currentDate);
    }
  }, [currentDate]);

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 8 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 220, tolerance: 5 } })
  );

  // Index scheduled tasks by YYYY-MM-DD deadline
  const tasksByDate = useMemo(() => {
    const map: Record<string, Task[]> = {};
    for (const task of tasks) {
      if (!task.deadline) continue;
      const dateKey = task.deadline.slice(0, 10);
      if (!map[dateKey]) map[dateKey] = [];
      map[dateKey].push(task);
    }
    for (const dateKey of Object.keys(map)) {
      map[dateKey] = sortDayTasks(map[dateKey]);
    }
    return map;
  }, [tasks]);

  const unscheduledTasks = useMemo(
    () => tasks.filter((t) => !t.deadline && t.status !== "done"),
    [tasks]
  );

  const overdueTasks = useMemo(
    () =>
      sortDayTasks(
        tasks.filter(
          (t) => t.status !== "done" && Boolean(t.deadline) && t.deadline!.slice(0, 10) < realToday
        )
      ),
    [tasks, realToday]
  );

  // Full Monday-to-Sunday grid covering the viewed month
  const monthGridDays = useMemo(() => {
    const monthStart = startOfMonth(viewMonth);
    const monthEnd = endOfMonth(viewMonth);
    const gridStart = startOfWeek(monthStart, { weekStartsOn: 1 });
    const gridEnd = endOfWeek(monthEnd, { weekStartsOn: 1 });
    return eachDayOfInterval({ start: gridStart, end: gridEnd }).map((day) => ({
      date: day,
      dateStr: format(day, "yyyy-MM-dd"),
      inCurrentMonth: isSameMonth(day, viewMonth),
    }));
  }, [viewMonth]);

  const monthStats = useMemo(() => {
    const monthPrefix = format(viewMonth, "yyyy-MM");
    const inMonth = tasks.filter(
      (t) => t.deadline && t.deadline.slice(0, 7) === monthPrefix
    );
    const done = inMonth.filter((t) => t.status === "done").length;
    return { total: inMonth.length, done };
  }, [tasks, viewMonth]);

  const handleDragStart = (event: DragStartEvent) => {
    const task = event.active.data.current?.task as Task | undefined;
    if (task) setActiveTask(task);
  };

  const handleDragEnd = async (event: DragEndEvent) => {
    const { active, over } = event;
    lastDragEndRef.current = Date.now();
    setActiveTask(null);
    if (!over) return;

    const rawTaskId = String(active.id).replace(/^(mobile-|overdue-)?task:/, "");
    const draggedTask =
      (active.data.current?.task as Task | undefined) ??
      tasks.find((t) => t.id === rawTaskId);
    if (!draggedTask) return;

    const overId = String(over.id);

    if (overId === "unscheduled") {
      if (!draggedTask.deadline || draggedTask.status === "done") return;
      onPlayPop();
      await onUpdateDeadline(draggedTask.id, null);
      return;
    }

    if (overId.startsWith("day:")) {
      const targetDate = overId.slice(4);
      if (draggedTask.deadline && draggedTask.deadline.slice(0, 10) === targetDate) {
        return;
      }
      onPlayPop();
      await onUpdateDeadline(draggedTask.id, toDeadlineISO(targetDate));
    }
  };

  const selectedDayTasks = tasksByDate[selectedDate] || [];

  return (
    <DndContext
      sensors={sensors}
      collisionDetection={pointerWithin}
      onDragStart={handleDragStart}
      onDragEnd={handleDragEnd}
      onDragCancel={() => {
        lastDragEndRef.current = Date.now();
        setActiveTask(null);
      }}
    >
      <div className={`space-y-6 animate-in fade-in duration-200 ${activeTask ? "cursor-grabbing" : ""}`}>
        {/* ── Overdue Tasks Tray ──────────────────────────────────────── */}
        {overdueTasks.length > 0 && (
          <div className="bg-red-50/80 border-2 border-red-200 rounded-2xl p-3.5 space-y-2.5">
            <div className="flex items-center justify-between flex-wrap gap-1">
              <h4 className="text-xs font-black text-red-700 uppercase tracking-wider flex items-center gap-1.5">
                <AlertTriangle size={14} className="shrink-0" />
                {tc("overdueTitle", { count: overdueTasks.length })}
              </h4>
              <span className="text-[11px] text-red-600/80">
                {tc("overdueHint")}
              </span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
              {overdueTasks.map((t) => (
                <DraggableOverdueItem
                  key={t.id}
                  task={t}
                  onInspectTask={handleSafeInspect}
                  onToggleDone={onToggleDone}
                  onStartFocus={onStartFocus}
                  onAssignToday={(taskId) => {
                    onPlayPop();
                    onUpdateDeadline(taskId, toDeadlineISO(realToday));
                  }}
                />
              ))}
            </div>
          </div>
        )}

        {mode === "week" ? (
          /* ── Week Columns Grid ──────────────────────────────────────── */
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 lg:grid-cols-7 gap-3">
            {weekDates.map((dateStr, idx) => {
              const isToday = dateStr === (currentDate || realToday);
              const dayTasks = tasksByDate[dateStr] || [];
              return (
                <DroppableWeekDay
                  key={dateStr}
                  dateStr={dateStr}
                  dayLabel={tc(`weekday.${WEEK_DAYS[idx]}`)}
                  isToday={isToday}
                  tasks={dayTasks}
                  onCreateForDate={onCreateForDate}
                  onInspectTask={handleSafeInspect}
                  onToggleDone={onToggleDone}
                  onStartFocus={onStartFocus}
                />
              );
            })}
          </div>
        ) : (
          /* ── Month Calendar Grid ────────────────────────────────────── */
          <div className="space-y-4">
            {/* Month Navigation Header */}
            <div className="bg-white/95 border-2 border-[#ebdcc5] rounded-2xl px-4 py-3 flex items-center justify-between flex-wrap gap-2 shadow-2xs">
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  aria-label={tc("prevMonth")}
                  onClick={() => setViewMonth((m) => subMonths(m, 1))}
                  className="p-1.5 rounded-full hover:bg-theme-accent-light text-stone-600 hover:text-theme-accent transition-colors"
                >
                  <ChevronLeft size={18} />
                </button>
                <h3 className="text-sm sm:text-base font-black text-stone-800 min-w-[140px] text-center">
                  {tc("monthTitle", {
                    month:
                      locale === "vi"
                        ? format(viewMonth, "MM")
                        : new Intl.DateTimeFormat(locale, { month: locale === "en" ? "long" : "numeric" }).format(viewMonth),
                    year: format(viewMonth, "yyyy"),
                  })}
                </h3>
                <button
                  type="button"
                  aria-label={tc("nextMonth")}
                  onClick={() => setViewMonth((m) => addMonths(m, 1))}
                  className="p-1.5 rounded-full hover:bg-theme-accent-light text-stone-600 hover:text-theme-accent transition-colors"
                >
                  <ChevronRight size={18} />
                </button>
              </div>

              <div className="flex items-center gap-2">
                {monthStats.total > 0 && (
                  <span className="text-[11px] font-bold text-stone-600 bg-stone-100 px-2.5 py-1 rounded-full">
                    {tc("monthDone", { done: monthStats.done, total: monthStats.total })}
                  </span>
                )}
                {!isSameMonth(viewMonth, parseISO(realToday)) && (
                  <button
                    type="button"
                    onClick={() => {
                      setViewMonth(startOfMonth(parseISO(realToday)));
                      setSelectedDate(realToday);
                    }}
                    className="bg-theme-accent-light hover:bg-theme-accent hover:text-white text-theme-accent text-xs font-bold px-3 py-1.5 rounded-full transition-colors"
                  >
                    {tc("thisMonth")}
                  </button>
                )}
              </div>
            </div>

            {/* 7-column Month Grid */}
            <div className="bg-white/95 border-2 border-[#ebdcc5] rounded-3xl p-2.5 sm:p-3.5 shadow-2xs">
              <div className="grid grid-cols-7 gap-1 sm:gap-1.5 mb-2 text-center">
                {WEEK_DAYS.map((day, idx) => (
                  <div
                    key={day}
                    className={`text-[10px] sm:text-[11px] font-black uppercase tracking-wider py-1 ${
                      idx >= 5 ? "text-orange-500" : "text-stone-400"
                    }`}
                  >
                    {tc(`weekdayShort.${day}`)}
                  </div>
                ))}
              </div>

              <div className="grid grid-cols-7 gap-1 sm:gap-1.5">
                {monthGridDays.map(({ date, dateStr, inCurrentMonth }) => (
                  <DroppableMonthDay
                    key={dateStr}
                    date={date}
                    dateStr={dateStr}
                    inCurrentMonth={inCurrentMonth}
                    isToday={dateStr === realToday}
                    isSelected={dateStr === selectedDate}
                    tasks={tasksByDate[dateStr] || []}
                    onSelectDay={() => setSelectedDate(dateStr)}
                    onCreateForDate={onCreateForDate}
                    onInspectTask={handleSafeInspect}
                    onToggleDone={onToggleDone}
                  />
                ))}
              </div>
            </div>

            {/* Selected Day Task Drawer (visible on both mobile & desktop so full titles + timer are always accessible) */}
            <div className="bg-white border-2 border-[#ebdcc5] rounded-2xl p-3.5 sm:p-4 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 min-w-0">
                  <CalendarIcon size={14} className="text-theme-accent shrink-0" />
                  <span className="text-xs font-black text-stone-800 truncate">
                    {tc(selectedDate === realToday ? "dayDetailToday" : "dayDetail", {
                      date:
                        locale === "vi"
                          ? format(parseISO(selectedDate), "dd/MM/yyyy")
                          : new Intl.DateTimeFormat(locale, { dateStyle: "medium" }).format(parseISO(selectedDate)),
                    })}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => onCreateForDate(selectedDate)}
                  className="bg-theme-accent-light text-theme-accent hover:bg-theme-accent hover:text-white text-[11px] font-bold px-2.5 py-1 rounded-full flex items-center gap-1 transition-colors shrink-0"
                >
                  <Plus size={12} /> {tc("add")}
                </button>
              </div>
              {selectedDayTasks.length === 0 ? (
                <p className="text-[11px] text-stone-400 italic">
                  {tc("dayEmpty")}
                </p>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                  {selectedDayTasks.map((task) => (
                    <DraggableTaskChip
                      key={task.id}
                      task={task}
                      compact={false}
                      idPrefix="mobile-"
                      onInspectTask={handleSafeInspect}
                      onToggleDone={onToggleDone}
                      onStartFocus={onStartFocus}
                    />
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {/* ── Unscheduled Backlog Section (Draggable & Droppable) ──────── */}
        <DroppableUnscheduledArea
          tasks={unscheduledTasks}
          canDropBack={Boolean(activeTask && activeTask.status !== "done" && activeTask.deadline)}
          onToggleDone={onToggleDone}
          onStartFocus={onStartFocus}
          onAssignToday={(taskId) => {
            onPlayPop();
            onUpdateDeadline(taskId, toDeadlineISO(realToday));
          }}
          onInspectTask={handleSafeInspect}
        />
      </div>

      {/* Floating drag preview rendered outside overflow containers */}
      <DragOverlay dropAnimation={null}>
        {activeTask ? (
          <div className="bg-white border-2 border-theme-accent rounded-xl px-3 py-2 shadow-xl text-xs font-bold text-stone-800 max-w-[220px] flex items-center gap-2 cursor-grabbing opacity-95 pointer-events-none">
            <GripVertical size={13} className="text-theme-accent shrink-0" />
            <span className="truncate">{activeTask.title}</span>
          </div>
        ) : null}
      </DragOverlay>

      {/* Full Task Detail Modal (full title, subtasks checklist, focus timer, complete, edit) */}
      {inspectingTask && (
        <TaskDetailModal
          task={inspectingTask}
          today={realToday}
          onClose={() => setInspectingTaskId(null)}
          onToggleDone={onToggleDone}
          onStartFocus={(t) => {
            setInspectingTaskId(null);
            onStartFocus(t);
          }}
          onEdit={(t) => {
            setInspectingTaskId(null);
            onEditTask(t);
          }}
          onUpdateNotes={onUpdateNotes}
        />
      )}
    </DndContext>
  );
};

// ── Week Day Droppable Column ────────────────────────────────────────────────
const DroppableWeekDay: React.FC<{
  dateStr: string;
  dayLabel: string;
  isToday: boolean;
  tasks: Task[];
  onCreateForDate: (dateStr: string) => void;
  onInspectTask: (task: Task) => void;
  onToggleDone: (task: Task) => void;
  onStartFocus: (task: Task) => void;
}> = ({ dateStr, dayLabel, isToday, tasks, onCreateForDate, onInspectTask, onToggleDone, onStartFocus }) => {
  const tc = useTranslations("TaskCalendar");
  const locale = useLocale();
  const { setNodeRef, isOver } = useDroppable({
    id: `day:${dateStr}`,
    data: { type: "day", dateStr },
  });
  const doneCount = tasks.filter((t) => t.status === "done").length;

  return (
    <div
      ref={setNodeRef}
      className={`rounded-2xl border-2 p-3 min-h-[220px] flex flex-col transition-all ${
        isOver
          ? "bg-theme-accent-light/35 border-theme-accent ring-2 ring-theme-accent/30 scale-[1.01]"
          : isToday
          ? "bg-amber-50/70 border-amber-300 shadow-xs"
          : "bg-white/95 border-[#ebdcc5]"
      }`}
    >
      {/* Day Header */}
      <div className="flex items-center justify-between pb-2 mb-2 border-b border-stone-100">
        <div className="flex items-center gap-1.5">
          <span className="text-xs font-black text-theme-accent">{dayLabel}</span>
          <span className="text-[11px] font-bold text-stone-500">
            {dayMonth(dateStr, locale)}
          </span>
        </div>
        <div className="flex items-center gap-1">
          {tasks.length > 0 && (
            <span className="text-[10px] font-black text-stone-600 bg-stone-100 px-1.5 py-0.5 rounded-full">
              {doneCount}/{tasks.length}
            </span>
          )}
          <button
            type="button"
            title={tc("addTo", { day: dayLabel })}
            aria-label={tc("addTo", { day: dayLabel })}
            onClick={() => onCreateForDate(dateStr)}
            className="w-5 h-5 rounded-full bg-theme-accent-light text-theme-accent hover:bg-theme-accent hover:text-white flex items-center justify-center text-xs font-bold transition-colors"
          >
            <Plus size={12} />
          </button>
        </div>
      </div>

      {/* Tasks List */}
      <div className="flex-1 space-y-2 overflow-y-auto overscroll-contain max-h-[360px] pr-0.5">
        {tasks.length === 0 ? (
          <div
            className={`h-full flex flex-col items-center justify-center py-6 rounded-xl transition-colors ${
              isOver
                ? "border border-dashed border-theme-accent text-theme-accent bg-white/60"
                : "text-stone-300"
            }`}
          >
            <span className="text-[11px] font-semibold">
              {tc(isOver ? "dropOnDay" : "noTasks")}
            </span>
          </div>
        ) : (
          tasks.map((task) => (
            <DraggableWeekTaskCard
              key={task.id}
              task={task}
              onInspectTask={onInspectTask}
              onToggleDone={onToggleDone}
              onStartFocus={onStartFocus}
            />
          ))
        )}
      </div>
    </div>
  );
};

// ── Draggable Week Task Card ─────────────────────────────────────────────────
const DraggableWeekTaskCard: React.FC<{
  task: Task;
  onInspectTask: (task: Task) => void;
  onToggleDone: (task: Task) => void;
  onStartFocus: (task: Task) => void;
}> = ({ task, onInspectTask, onToggleDone, onStartFocus }) => {
  const tc = useTranslations("TaskCalendar");
  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({
    id: `task:${task.id}`,
    data: { task },
  });

  const subtasks = useMemo(() => parseSubtasks(task.notes), [task.notes]);
  const doneSubtasks = subtasks.filter((s) => s.completed).length;

  return (
    <div
      ref={setNodeRef}
      {...listeners}
      className={`group p-2 rounded-xl border transition-all text-xs flex flex-col gap-1.5 shadow-2xs cursor-grab active:cursor-grabbing ${
        isDragging ? "opacity-35 scale-95 border-dashed border-theme-accent" : ""
      } ${
        task.status === "done"
          ? "bg-emerald-50/50 border-emerald-200 opacity-60"
          : task.status === "in_progress"
          ? "bg-orange-50/80 border-orange-200"
          : "bg-white border-stone-200 hover:border-theme-accent/60"
      }`}
    >
      <div className="flex items-start gap-1.5">
        <button
          type="button"
          onPointerDown={(e) => e.stopPropagation()}
          onClick={() => onToggleDone(task)}
          aria-label={tc(task.status === "done" ? "markNotDone" : "markDone")}
          className={`w-4 h-4 rounded-md mt-0.5 shrink-0 flex items-center justify-center border transition-all ${
            task.status === "done"
              ? "bg-emerald-500 border-emerald-500 text-white"
              : "bg-white border-stone-300 hover:border-theme-accent"
          }`}
        >
          {task.status === "done" && <Check size={11} strokeWidth={3} />}
        </button>
        <button
          type="button"
          onClick={() => onInspectTask(task)}
          title={task.title}
          className={`flex-1 min-w-0 text-left font-bold cursor-pointer text-stone-800 leading-snug line-clamp-2 ${
            task.status === "done" ? "line-through text-stone-400" : ""
          }`}
        >
          {task.title}
        </button>
        <span
          {...attributes}
          aria-label={tc("dragTask", { title: task.title })}
          className="touch-none text-stone-300 group-hover:text-stone-500 shrink-0 mt-0.5"
          style={{ WebkitUserSelect: "none", userSelect: "none" }}
        >
          <GripVertical size={12} />
        </span>
      </div>

      {subtasks.length > 0 && (
        <div className="text-[10px] font-bold text-stone-500 flex items-center gap-1 pl-5">
          <span>☑ {doneSubtasks}/{subtasks.length}</span>
        </div>
      )}

      <div className="flex items-center justify-between gap-1 text-[10px] text-stone-400 pt-0.5">
        <div className="flex items-center gap-1">
          <span className="flex items-center gap-0.5 font-medium">
            <Clock size={10} /> {task.focusDuration}m
          </span>
          {task.status !== "done" && (
            <button
              type="button"
              onPointerDown={(e) => e.stopPropagation()}
              onClick={(e) => {
                e.stopPropagation();
                onStartFocus(task);
              }}
              title={tc("startFocus")}
              aria-label={tc("startFocus")}
              className="w-4 h-4 rounded-full bg-orange-100 hover:bg-orange-200 text-orange-700 flex items-center justify-center transition-colors"
            >
              <Play size={8} fill="currentColor" />
            </button>
          )}
        </div>
        <span
          className={`px-1.5 py-0.2 rounded-full font-bold ${
            task.priority === "high"
              ? "bg-red-100 text-red-600"
              : task.priority === "medium"
              ? "bg-amber-100 text-amber-700"
              : "bg-blue-100 text-blue-600"
          }`}
        >
          {tc(`priority.${task.priority}`)}
        </span>
      </div>
    </div>
  );
};

// ── Month Day Droppable Cell ─────────────────────────────────────────────────
const DroppableMonthDay: React.FC<{
  date: Date;
  dateStr: string;
  inCurrentMonth: boolean;
  isToday: boolean;
  isSelected: boolean;
  tasks: Task[];
  onSelectDay: () => void;
  onCreateForDate: (dateStr: string) => void;
  onInspectTask: (task: Task) => void;
  onToggleDone: (task: Task) => void;
}> = ({
  date,
  dateStr,
  inCurrentMonth,
  isToday,
  isSelected,
  tasks,
  onSelectDay,
  onCreateForDate,
  onInspectTask,
  onToggleDone,
}) => {
  const tc = useTranslations("TaskCalendar");
  const locale = useLocale();
  const { setNodeRef, isOver } = useDroppable({
    id: `day:${dateStr}`,
    data: { type: "day", dateStr },
  });

  const pendingCount = tasks.filter((t) => t.status !== "done").length;

  return (
    <div
      ref={setNodeRef}
      onClick={onSelectDay}
      className={`group/cell min-w-0 min-h-[60px] sm:min-h-[118px] rounded-2xl border-2 p-1.5 flex flex-col transition-all relative cursor-pointer ${
        isOver
          ? "border-theme-accent bg-theme-accent-light/40 ring-2 ring-theme-accent/30 scale-[1.02] z-10"
          : isToday
          ? "border-amber-300 bg-amber-50/70"
          : inCurrentMonth
          ? "border-stone-100 bg-white hover:border-[#ebdcc5]"
          : "border-stone-100/60 bg-stone-50/60 opacity-55 hover:opacity-90"
      } ${isSelected && !isOver ? "ring-2 ring-theme-accent border-theme-accent" : ""}`}
    >
      {/* Day Number + Add Button */}
      <div className="flex items-center justify-between gap-1 mb-1">
        <span
          className={`text-[11px] font-black w-5 h-5 rounded-full flex items-center justify-center shrink-0 ${
            isToday
              ? "bg-amber-500 text-white"
              : inCurrentMonth
              ? "text-stone-700"
              : "text-stone-400"
          }`}
        >
          {format(date, "d")}
        </span>

        <button
          type="button"
          onPointerDown={(e) => e.stopPropagation()}
          onClick={(e) => {
            e.stopPropagation();
            onCreateForDate(dateStr);
          }}
          title={tc("addTo", { day: dayMonth(dateStr, locale) })}
          aria-label={tc("addTo", { day: dayMonth(dateStr, locale) })}
          className="hidden sm:flex w-4 h-4 rounded-full bg-theme-accent-light text-theme-accent hover:bg-theme-accent hover:text-white items-center justify-center opacity-0 group-hover/cell:opacity-100 focus:opacity-100 transition-opacity shrink-0"
        >
          <Plus size={11} />
        </button>
      </div>

      {/* Mobile compact indicator dots */}
      <div className="sm:hidden flex flex-wrap items-center gap-0.5 mt-auto">
        {tasks.slice(0, 3).map((t) => (
          <span
            key={t.id}
            className={`w-1.5 h-1.5 rounded-full ${
              t.status === "done"
                ? "bg-emerald-400"
                : t.priority === "high"
                ? "bg-red-500"
                : t.status === "in_progress"
                ? "bg-orange-400"
                : "bg-theme-accent"
            }`}
          />
        ))}
        {tasks.length > 3 && (
          <span className="text-[8px] font-black text-stone-400">+{tasks.length - 3}</span>
        )}
        {pendingCount === 0 && tasks.length > 0 && (
          <span className="text-[9px] font-black text-emerald-600 ml-auto">✓</span>
        )}
      </div>

      {/* Desktop / Tablet draggable task chips */}
      <div className="hidden sm:flex flex-col gap-1 flex-1 min-h-0 overflow-y-auto overscroll-contain max-h-[116px] pr-0.5">
        {tasks.map((task) => (
          <DraggableTaskChip
            key={task.id}
            task={task}
            compact
            onInspectTask={onInspectTask}
            onToggleDone={onToggleDone}
          />
        ))}
        {isOver && tasks.length === 0 && (
          <div className="flex-1 flex items-center justify-center rounded-lg border border-dashed border-theme-accent/60 bg-white/60 text-[10px] font-bold text-theme-accent">
            {tc("dropHere")}
          </div>
        )}
      </div>
    </div>
  );
};

// ── Draggable Task Chip (Month Cell & Selected Day List) ─────────────────────
const DraggableTaskChip: React.FC<{
  task: Task;
  compact: boolean;
  idPrefix?: string;
  onInspectTask: (task: Task) => void;
  onToggleDone: (task: Task) => void;
  onStartFocus?: (task: Task) => void;
}> = ({ task, compact, idPrefix = "", onInspectTask, onToggleDone, onStartFocus }) => {
  const tc = useTranslations("TaskCalendar");
  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({
    id: `${idPrefix}task:${task.id}`,
    data: { task },
  });

  const subtasks = useMemo(() => (compact ? [] : parseSubtasks(task.notes)), [compact, task.notes]);
  const doneSubtasks = subtasks.filter((s) => s.completed).length;

  const priorityAccent =
    task.status === "done"
      ? "bg-emerald-50/70 border-emerald-200 text-stone-400"
      : task.status === "in_progress"
      ? "bg-orange-50 border-orange-300 text-orange-900"
      : task.priority === "high"
      ? "bg-red-50/80 border-red-200 text-stone-800"
      : task.priority === "medium"
      ? "bg-amber-50/60 border-amber-200 text-stone-800"
      : "bg-stone-50 border-stone-200 text-stone-700";

  return (
    <div
      ref={setNodeRef}
      {...listeners}
      title={task.title}
      className={`group/chip rounded-lg border flex items-center gap-1.5 transition-all cursor-grab active:cursor-grabbing min-w-0 ${
        compact ? "px-1.5 py-1 text-[10px]" : "px-2.5 py-2 text-xs"
      } ${priorityAccent} ${
        isDragging ? "opacity-30 border-dashed border-theme-accent scale-95" : "hover:border-theme-accent/60"
      }`}
    >
      <button
        type="button"
        onPointerDown={(e) => e.stopPropagation()}
        onClick={(e) => {
          e.stopPropagation();
          onToggleDone(task);
        }}
        aria-label={tc(task.status === "done" ? "markNotDone" : "markDone")}
        className={`rounded flex items-center justify-center border shrink-0 transition-colors ${
          compact ? "w-3 h-3" : "w-4 h-4"
        } ${
          task.status === "done"
            ? "bg-emerald-500 border-emerald-500 text-white"
            : "bg-white border-stone-300 hover:border-theme-accent"
        }`}
      >
        {task.status === "done" && <Check size={compact ? 8 : 10} strokeWidth={3} />}
      </button>

      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          onInspectTask(task);
        }}
        className={`flex-1 min-w-0 text-left font-bold cursor-pointer ${
          compact ? "truncate" : "break-words leading-snug"
        } ${task.status === "done" ? "line-through text-stone-400" : ""}`}
      >
        {task.title}
        {!compact && subtasks.length > 0 && (
          <span className="ml-1.5 text-[10px] font-semibold text-stone-400">
            (☑ {doneSubtasks}/{subtasks.length})
          </span>
        )}
      </button>

      {!compact && onStartFocus && task.status !== "done" && (
        <button
          type="button"
          onPointerDown={(e) => e.stopPropagation()}
          onClick={(e) => {
            e.stopPropagation();
            onStartFocus(task);
          }}
          title={tc("startTimerMinutes", { count: task.focusDuration })}
          aria-label={tc("startTimer")}
          className="px-1.5 py-0.5 rounded-md bg-orange-100 hover:bg-orange-200 text-orange-700 text-[10px] font-black flex items-center gap-0.5 shrink-0 transition-colors"
        >
          <Play size={9} fill="currentColor" /> {tc("minutesShort", { count: task.focusDuration })}
        </button>
      )}

      <span
        {...attributes}
        aria-label={tc("dragTask", { title: task.title })}
        className="touch-none text-stone-300 group-hover/chip:text-stone-500 shrink-0"
        style={{ WebkitUserSelect: "none", userSelect: "none" }}
      >
        <GripVertical size={compact ? 10 : 12} />
      </span>
    </div>
  );
};

// ── Unscheduled Backlog (Droppable & Draggable Items) ────────────────────────
const DroppableUnscheduledArea: React.FC<{
  tasks: Task[];
  canDropBack: boolean;
  onToggleDone: (task: Task) => void;
  onStartFocus: (task: Task) => void;
  onAssignToday: (taskId: string) => void;
  onInspectTask: (task: Task) => void;
}> = ({ tasks, canDropBack, onToggleDone, onStartFocus, onAssignToday, onInspectTask }) => {
  const tc = useTranslations("TaskCalendar");
  const { setNodeRef, isOver } = useDroppable({
    id: "unscheduled",
    data: { type: "unscheduled" },
  });

  return (
    <div
      ref={setNodeRef}
      className={`border-2 rounded-2xl transition-all ${
        tasks.length === 0 ? "px-4 py-3" : "p-4"
      } ${
        isOver && canDropBack
          ? "bg-theme-accent-light/30 border-theme-accent ring-2 ring-theme-accent/25"
          : "bg-stone-50 border-stone-200/80"
      }`}
    >
      <div className={`flex items-center justify-between flex-wrap gap-1 ${tasks.length > 0 ? "mb-3" : ""}`}>
        <h4 className="text-xs font-black text-stone-600 uppercase tracking-wider flex items-center gap-1.5">
          {tc("unscheduledTitle", { count: tasks.length })}
        </h4>
        <span className="text-[11px] text-stone-400">
          {isOver && canDropBack
            ? tc("dropToUnschedule")
            : tasks.length === 0
            ? tc("unscheduledEmpty")
            : tc("unscheduledHint")}
        </span>
      </div>

      {tasks.length > 0 && (
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2">
          {tasks.map((t) => (
            <DraggableUnscheduledItem
              key={t.id}
              task={t}
              onToggleDone={onToggleDone}
              onStartFocus={onStartFocus}
              onAssignToday={onAssignToday}
              onInspectTask={onInspectTask}
            />
          ))}
        </div>
      )}
    </div>
  );
};

const DraggableUnscheduledItem: React.FC<{
  task: Task;
  onToggleDone: (task: Task) => void;
  onStartFocus: (task: Task) => void;
  onAssignToday: (taskId: string) => void;
  onInspectTask: (task: Task) => void;
}> = ({ task, onToggleDone, onStartFocus, onAssignToday, onInspectTask }) => {
  const tc = useTranslations("TaskCalendar");
  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({
    id: `task:${task.id}`,
    data: { task },
  });

  return (
    <div
      ref={setNodeRef}
      {...listeners}
      className={`group bg-white border border-stone-200 hover:border-theme-accent/60 rounded-xl p-2.5 flex items-center justify-between gap-2 shadow-2xs text-xs cursor-grab active:cursor-grabbing transition-all ${
        isDragging ? "opacity-35 scale-95 border-dashed border-theme-accent" : ""
      }`}
    >
      <div className="flex items-center gap-2 flex-1 min-w-0">
        <span
          {...attributes}
          aria-label={tc("dragTask", { title: task.title })}
          className="touch-none text-stone-300 group-hover:text-stone-500 shrink-0"
          style={{ WebkitUserSelect: "none", userSelect: "none" }}
        >
          <GripVertical size={13} />
        </span>
        <button
          type="button"
          onPointerDown={(e) => e.stopPropagation()}
          onClick={() => onToggleDone(task)}
          aria-label={tc("markDone")}
          className="w-4 h-4 rounded-md shrink-0 flex items-center justify-center border border-stone-300 hover:border-theme-accent"
        />
        <button
          type="button"
          onClick={() => onInspectTask(task)}
          className="flex-1 min-w-0 text-left font-bold text-stone-700 truncate cursor-pointer"
        >
          {task.title}
        </button>
      </div>
      <div className="flex items-center gap-1 shrink-0">
        <button
          type="button"
          onPointerDown={(e) => e.stopPropagation()}
          onClick={() => onStartFocus(task)}
          title={tc("startTimerMinutes", { count: task.focusDuration })}
          aria-label={tc("startTimer")}
          className="bg-orange-100 hover:bg-orange-200 text-orange-700 p-1.5 rounded-lg transition-colors"
        >
          <Play size={10} fill="currentColor" />
        </button>
        <button
          type="button"
          onPointerDown={(e) => e.stopPropagation()}
          onClick={() => onAssignToday(task.id)}
          className="bg-amber-100 hover:bg-amber-200 text-amber-800 text-[10px] font-bold px-2 py-1 rounded-lg transition-colors"
        >
          {tc("today")}
        </button>
      </div>
    </div>
  );
};

// ── Draggable Overdue Item ───────────────────────────────────────────────────
const DraggableOverdueItem: React.FC<{
  task: Task;
  onInspectTask: (task: Task) => void;
  onToggleDone: (task: Task) => void;
  onStartFocus: (task: Task) => void;
  onAssignToday: (taskId: string) => void;
}> = ({ task, onInspectTask, onToggleDone, onStartFocus, onAssignToday }) => {
  const tc = useTranslations("TaskCalendar");
  const locale = useLocale();
  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({
    id: `overdue-task:${task.id}`,
    data: { task },
  });

  const dueStr = task.deadline ? dayMonth(task.deadline.slice(0, 10), locale) : "";

  return (
    <div
      ref={setNodeRef}
      {...listeners}
      className={`group bg-white border border-red-200 hover:border-red-400 rounded-xl p-2.5 flex items-center justify-between gap-2 shadow-2xs text-xs cursor-grab active:cursor-grabbing transition-all ${
        isDragging ? "opacity-35 scale-95 border-dashed border-red-400" : ""
      }`}
    >
      <div className="flex items-center gap-2 flex-1 min-w-0">
        <span
          {...attributes}
          aria-label={tc("dragTask", { title: task.title })}
          className="touch-none text-red-300 group-hover:text-red-500 shrink-0"
          style={{ WebkitUserSelect: "none", userSelect: "none" }}
        >
          <GripVertical size={13} />
        </span>
        <button
          type="button"
          onPointerDown={(e) => e.stopPropagation()}
          onClick={() => onToggleDone(task)}
          aria-label={tc("markDone")}
          className="w-4 h-4 rounded-md shrink-0 flex items-center justify-center border border-red-300 hover:border-emerald-500"
        />
        <button
          type="button"
          onClick={() => onInspectTask(task)}
          title={task.title}
          className="flex-1 min-w-0 text-left cursor-pointer"
        >
          <div className="font-bold text-stone-800 truncate">{task.title}</div>
          <div className="text-[10px] font-bold text-red-500">{tc("oldDue", { date: dueStr })}</div>
        </button>
      </div>
      <div className="flex items-center gap-1 shrink-0">
        <button
          type="button"
          onPointerDown={(e) => e.stopPropagation()}
          onClick={() => onStartFocus(task)}
          title={tc("startTimerMinutes", { count: task.focusDuration })}
          aria-label={tc("startTimer")}
          className="bg-orange-100 hover:bg-orange-200 text-orange-700 p-1.5 rounded-lg transition-colors"
        >
          <Play size={10} fill="currentColor" />
        </button>
        <button
          type="button"
          onPointerDown={(e) => e.stopPropagation()}
          onClick={() => onAssignToday(task.id)}
          className="bg-red-100 hover:bg-red-200 text-red-700 text-[10px] font-bold px-2 py-1 rounded-lg transition-colors"
        >
          {tc("today")}
        </button>
      </div>
    </div>
  );
};

// ── Full Task Detail Modal ───────────────────────────────────────────────────
const TaskDetailModal: React.FC<{
  task: Task;
  today: string;
  onClose: () => void;
  onToggleDone: (task: Task) => void;
  onStartFocus: (task: Task) => void;
  onEdit: (task: Task) => void;
  onUpdateNotes: (taskId: string, notesJson: string) => Promise<void>;
}> = ({ task, today, onClose, onToggleDone, onStartFocus, onEdit, onUpdateNotes }) => {
  const tc = useTranslations("TaskCalendar");
  const tTasks = useTranslations("Tasks");
  const subtasks = useMemo(() => parseSubtasks(task.notes), [task.notes]);
  const completedCount = subtasks.filter((s) => s.completed).length;
  const dueDate = task.deadline ? task.deadline.slice(0, 10) : null;
  const isOverdue = Boolean(dueDate && task.status !== "done" && dueDate < today);

  const handleToggleSubtask = async (subId: string) => {
    const updated = subtasks.map((s) =>
      s.id === subId ? { ...s, completed: !s.completed } : s
    );
    await onUpdateNotes(task.id, JSON.stringify(updated));
  };

  if (typeof document === "undefined") return null;

  return createPortal(
    <ModalShell
      onClose={onClose}
      label={task.title}
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40 backdrop-blur-sm animate-in fade-in duration-150"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md bg-[#fdfaf6] rounded-3xl shadow-2xl border-4 border-[#ebdcc5] overflow-hidden flex flex-col max-h-[calc(100dvh-2rem)]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="shrink-0 px-5 py-4 bg-white border-b-2 border-[#ebdcc5] flex items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            <span
              className={`text-[10px] font-black uppercase px-2 py-0.5 rounded-full ${
                task.priority === "high"
                  ? "bg-red-100 text-red-700"
                  : task.priority === "medium"
                  ? "bg-amber-100 text-amber-700"
                  : "bg-blue-100 text-blue-700"
              }`}
            >
              {tc(`priorityDetail.${task.priority}`)}
            </span>
            <span className="text-[10px] font-bold bg-stone-100 text-stone-600 px-2 py-0.5 rounded-full flex items-center gap-1">
              <User size={10} /> {tTasks(task.assigneeType === "self" ? "self" : "pet")}
            </span>
            <span
              className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                task.status === "done"
                  ? "bg-emerald-100 text-emerald-700"
                  : task.status === "in_progress"
                  ? "bg-orange-100 text-orange-700"
                  : "bg-stone-100 text-stone-600"
              }`}
            >
              {tTasks(`status.${task.status}`)}
            </span>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={tTasks("close")}
            className="p-1.5 rounded-full bg-stone-100 hover:bg-stone-200 text-stone-500 transition-colors shrink-0"
          >
            <X size={16} />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 min-h-0 overflow-y-auto p-5 space-y-4">
          <h3
            className={`text-base font-black leading-snug break-words ${
              task.status === "done" ? "line-through text-stone-400" : "text-[#5c4033]"
            }`}
          >
            {task.title}
          </h3>

          <div className="flex flex-wrap items-center gap-3 text-xs font-bold text-stone-500">
            <span className="flex items-center gap-1">
              <Clock size={13} className="text-theme-accent" /> {tc("focusMinutes", { count: task.focusDuration })}
            </span>
            {dueDate && (
              <span
                className={`flex items-center gap-1 ${
                  isOverdue ? "text-red-600 font-black" : ""
                }`}
              >
                <CalendarIcon size={13} /> {isOverdue ? tc("overdueOn", { date: dueDate ?? "" }) : dueDate}
              </span>
            )}
          </div>

          {subtasks.length > 0 && (
            <div className="bg-white border-2 border-[#ebdcc5]/70 rounded-2xl p-3.5 space-y-2.5">
              <div className="flex items-center justify-between text-[11px] font-black text-stone-500 uppercase tracking-wider">
                <span>{tTasks("subtasks")}</span>
                <span>{completedCount}/{subtasks.length}</span>
              </div>
              <div className="w-full h-1.5 bg-stone-100 rounded-full overflow-hidden">
                <div
                  className="h-full bg-[#8b7355] rounded-full transition-all duration-300"
                  style={{ width: `${(completedCount / subtasks.length) * 100}%` }}
                />
              </div>
              <div className="space-y-1.5">
                {subtasks.map((sub) => (
                  <label
                    key={sub.id}
                    className="flex items-start gap-2.5 cursor-pointer hover:bg-stone-50 p-1.5 rounded-xl transition-colors"
                  >
                    <input
                      type="checkbox"
                      checked={sub.completed}
                      onChange={() => handleToggleSubtask(sub.id)}
                      className="w-4 h-4 mt-0.5 rounded border-[#ebdcc5] text-[#5c4033] cursor-pointer"
                    />
                    <span
                      className={`flex-1 text-xs font-bold break-words leading-snug ${
                        sub.completed ? "line-through text-stone-400" : "text-[#5c4033]"
                      }`}
                    >
                      {sub.text}
                    </span>
                  </label>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Footer Actions */}
        <div className="shrink-0 px-5 py-3.5 bg-white border-t-2 border-[#ebdcc5] flex items-center gap-2 flex-wrap">
          {task.status !== "done" && (
            <button
              type="button"
              onClick={() => onStartFocus(task)}
              className="flex-1 min-w-[130px] bg-orange-500 hover:bg-orange-600 text-white text-xs font-black py-2.5 px-3 rounded-2xl flex items-center justify-center gap-1.5 shadow-xs transition-all active:scale-95"
            >
              <Play size={13} fill="currentColor" /> {tc("startTimer")}
            </button>
          )}
          <button
            type="button"
            onClick={() => onToggleDone(task)}
            className={`flex-1 min-w-[110px] text-xs font-black py-2.5 px-3 rounded-2xl flex items-center justify-center gap-1.5 transition-all active:scale-95 ${
              task.status === "done"
                ? "bg-stone-100 hover:bg-stone-200 text-stone-700"
                : "bg-emerald-500 hover:bg-emerald-600 text-white shadow-xs"
            }`}
          >
            <Check size={14} strokeWidth={3} />
            {tc(task.status === "done" ? "redo" : "complete")}
          </button>
          <button
            type="button"
            onClick={() => onEdit(task)}
            className="bg-stone-100 hover:bg-stone-200 text-stone-700 text-xs font-bold py-2.5 px-3 rounded-2xl flex items-center justify-center gap-1 transition-colors"
          >
            <Edit2 size={13} /> {tc("edit")}
          </button>
        </div>
      </div>
    </ModalShell>,
    document.body
  );
};
