"use client";

import React, { useState, useCallback, useRef, useEffect, useMemo } from "react";
import { DndContext, DragEndEvent, useSensor, useSensors, PointerSensor, TouchSensor, useDroppable, useDraggable } from "@dnd-kit/core";
import { Plus, Play, Check, Undo2, User, Clock, Calendar, Edit2, X, CalendarDays, LayoutGrid, ListChecks, Headphones } from "lucide-react";
import { format, parseISO, addDays } from "date-fns";
import type { Task } from "@/lib/types";
import { GuideButton } from "@/components/guide/GuideButton";
import { updateTaskStatusAction, updateTaskDetailsAction, createTaskAction, deleteTaskAction } from "@/app/[locale]/actions";
import { useLocale, useTranslations } from "next-intl";
import { useSound } from "@/hooks/useSound";
import { useIsPhone } from "@/hooks/useIsPhone";
import { TaskDrawer } from "./TaskDrawer";
import { TaskCalendarView } from "./TaskCalendarView";
import { dayMonth, goalLabelKey, TaskList } from "./TaskList";

// ── Toast ────────────────────────────────────────────────────────────────────
interface ToastData {
  id: number;
  message: string;
}

const Toast: React.FC<{ toast: ToastData; onDismiss: (id: number) => void }> = ({ toast, onDismiss }) => {
  const tr = useTranslations("Tasks");
  useEffect(() => {
    const t = setTimeout(() => onDismiss(toast.id), 3500);
    return () => clearTimeout(t);
  }, [toast.id, onDismiss]);

  return (
    <div className="animate-in slide-in-from-bottom-2 fade-in duration-300 flex items-center gap-2 bg-red-50 border border-red-200 text-red-700 text-xs font-bold px-4 py-2.5 rounded-2xl shadow-lg">
      <span className="flex-1">{toast.message}</span>
      <button 
        type="button" 
        onClick={() => onDismiss(toast.id)} 
        className="p-0.5 hover:bg-red-100 rounded-full transition-colors"
        title={tr("close")}
        aria-label={tr("close")}
      >
        <X size={12} />
      </button>
    </div>
  );
};

// ── TaskBoard ────────────────────────────────────────────────────────────────
type TaskViewMode = "kanban" | "list" | "week" | "month";

function normalizeTaskView(view?: "kanban" | "list" | "calendar" | "week" | "month"): TaskViewMode {
  if (view === "calendar" || view === "week") return "week";
  if (view === "month" || view === "list") return view;
  return "kanban";
}

interface TaskBoardProps {
  tasks: Task[];
  onRefresh: () => void;
  /** Selected week bounds (YYYY-MM-DD). Tasks are filtered by deadline against
   *  this range; tasks with no deadline or overdue incomplete tasks always show. Omit to show everything. */
  weekStart?: string;
  weekEnd?: string;
  weekDates?: string[];
  currentDate?: string;
  today?: string;
  /** Whether the first-time guide may open by itself right now. */
  autoGuide?: boolean;
  /** Phones: a plain list instead of the board and its view switches. */
  asList?: boolean;
  defaultTaskView?: "kanban" | "list" | "calendar" | "week" | "month";
  onTaskViewChange?: (mode: TaskViewMode) => void;
  onSelectDate?: (dateStr: string) => void;
  onOpenPomodoro: (task: Task) => void;
}

export const TaskBoard: React.FC<TaskBoardProps> = ({
  tasks: serverTasks,
  onRefresh,
  weekStart,
  weekEnd,
  weekDates,
  currentDate,
  today,
  autoGuide = false,
  asList = false,
  defaultTaskView = "kanban",
  onTaskViewChange,
  onOpenPomodoro,
}) => {
  // `tr`, not `t`: `t` is a task or a toast in the callbacks below.
  const tr = useTranslations("Tasks");
  const { playPop } = useSound();
  const isPhone = useIsPhone();
  const todayStr = today || format(new Date(), "yyyy-MM-dd");
  const [editingTask, setEditingTask] = useState<Task | null>(null);
  const [defaultNewDeadline, setDefaultNewDeadline] = useState<string | null>(null);
  const [isDrawerOpen, setIsDrawerOpen] = useState(false);
  const [viewMode, setViewMode] = useState<TaskViewMode>(() => normalizeTaskView(defaultTaskView));
  const [kanbanScope, setKanbanScope] = useState<"week" | "all">("week");

  useEffect(() => {
    setViewMode(normalizeTaskView(defaultTaskView));
  }, [defaultTaskView]);

  const changeViewMode = (mode: TaskViewMode) => {
    playPop();
    setViewMode(mode);
    onTaskViewChange?.(mode);
  };

  // Optimistic tasks state
  const [optimisticTasks, setOptimisticTasks] = useState<Task[]>(serverTasks);
  const [toasts, setToasts] = useState<ToastData[]>([]);
  const toastCounter = useRef(0);

  // Sync with server updates
  useEffect(() => {
    setOptimisticTasks(serverTasks);
  }, [serverTasks]);

  const addToast = useCallback((message: string) => {
    const id = ++toastCounter.current;
    setToasts((prev) => [...prev.slice(-2), { id, message }]); // keep max 3
  }, []);

  const dismissToast = useCallback((id: number) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  // Tasks created optimistically carry a "temp_" id until the server row comes
  // back; acting on that id server-side would fail (not a valid UUID).
  const isTempTask = useCallback((taskId: string) => {
    if (taskId.startsWith("temp_")) {
      addToast(tr("stillCreating"));
      return true;
    }
    return false;
  }, [addToast, tr]);

  // 1. Move Status Optimistic Handler
  const moveTask = useCallback(async (taskId: string, newStatus: "todo" | "in_progress" | "done") => {
    if (isTempTask(taskId)) return;
    const original = optimisticTasks.find((t) => t.id === taskId);
    if (!original || original.status === newStatus) return;

    playPop();

    // Optimistic: move instantly without spinner
    setOptimisticTasks((prev) =>
      prev.map((t) => (t.id === taskId ? { ...t, status: newStatus, updatedAt: new Date().toISOString() } : t))
    );

    // Starting a task opens the focus screen by itself on phones only. The end of the
    // countdown changes nothing: the task stays in progress.
    if (isPhone && original.status === "todo" && newStatus === "in_progress") onOpenPomodoro(original);

    const result = await updateTaskStatusAction(taskId, newStatus);
    if (result?.error) {
      // Rollback
      setOptimisticTasks((prev) =>
        prev.map((t) => (t.id === taskId ? { ...t, status: original.status, updatedAt: original.updatedAt } : t))
      );
      addToast(tr("errorMove", { error: result.error }));
    }
    onRefresh();
  }, [optimisticTasks, playPop, addToast, onRefresh, isTempTask, isPhone, onOpenPomodoro, tr]);

  const startFocusTask = useCallback(async (task: Task) => {
    if (isTempTask(task.id)) return;
    onOpenPomodoro(task);
    if (task.status === "todo") await moveTask(task.id, "in_progress");
  }, [isTempTask, moveTask, onOpenPomodoro]);

  // 2. Update Subtasks Optimistic Handler
  const updateTaskNotes = useCallback(async (taskId: string, notesJson: string) => {
    if (isTempTask(taskId)) return;
    const original = optimisticTasks.find((t) => t.id === taskId);
    if (!original) return;

    // Optimistic details update
    setOptimisticTasks((prev) =>
      prev.map((t) => (t.id === taskId ? { ...t, notes: notesJson } : t))
    );

    const result = await updateTaskDetailsAction(taskId, { notes: notesJson });
    if (result?.error) {
      // Rollback
      setOptimisticTasks((prev) =>
        prev.map((t) => (t.id === taskId ? { ...t, notes: original.notes } : t))
      );
      addToast(tr("errorSubtask", { error: result.error }));
    }
    onRefresh();
  }, [optimisticTasks, addToast, onRefresh, isTempTask, tr]);

  // 3. Create Task Optimistic Handler
  const handleCreateTask = useCallback(async (input: {
    title: string;
    notes?: string;
    priority?: "low" | "medium" | "high";
    assigneeType?: "self" | "pet";
    focusDuration?: number;
    deadline?: string | null;
  }) => {
    const tempId = "temp_" + Math.random().toString(36).substring(2, 9);
    const optTask: Task = {
      id: tempId,
      userId: "temp",
      title: input.title,
      notes: input.notes ?? null,
      status: "todo",
      priority: input.priority ?? "medium",
      assigneeType: input.assigneeType ?? "self",
      focusDuration: input.focusDuration ?? 25,
      deadline: input.deadline ?? null,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString()
    };

    // Insert task instantly into client list
    setOptimisticTasks((prev) => [...prev, optTask]);

    const result = await createTaskAction({
      title: input.title,
      notes: input.notes,
      priority: input.priority ?? "medium",
      assigneeType: input.assigneeType ?? "self",
      focusDuration: input.focusDuration ?? 25,
      deadline: input.deadline,
    });
    if (result?.error) {
      // Remove temp task on failure
      setOptimisticTasks((prev) => prev.filter((t) => t.id !== tempId));
      addToast(tr("errorCreate", { error: result.error }));
    }
    onRefresh();
  }, [addToast, onRefresh, tr]);

  // 4. Update Task Details Optimistic Handler
  const handleUpdateTask = useCallback(async (taskId: string, input: {
    title?: string;
    notes?: string;
    priority?: "low" | "medium" | "high";
    assigneeType?: "self" | "pet";
    focusDuration?: number;
    deadline?: string | null;
  }) => {
    if (isTempTask(taskId)) return;
    const original = optimisticTasks.find((t) => t.id === taskId);
    if (!original) return;

    // Apply updates instantly
    setOptimisticTasks((prev) =>
      prev.map((t) => (t.id === taskId ? { ...t, ...input } : t))
    );

    const result = await updateTaskDetailsAction(taskId, input);
    if (result?.error) {
      // Rollback details
      setOptimisticTasks((prev) =>
        prev.map((t) => (t.id === taskId ? { ...t, ...original } : t))
      );
      addToast(tr("errorUpdate", { error: result.error }));
    }
    onRefresh();
  }, [optimisticTasks, addToast, onRefresh, isTempTask, tr]);

  // 5. Delete Task Optimistic Handler
  const handleDeleteTask = useCallback(async (taskId: string) => {
    if (isTempTask(taskId)) return;
    const original = optimisticTasks.find((t) => t.id === taskId);
    if (!original) return;

    // Remove instantly from list
    setOptimisticTasks((prev) => prev.filter((t) => t.id !== taskId));

    const result = await deleteTaskAction(taskId);
    if (result?.error) {
      // Recover task on failure
      setOptimisticTasks((prev) => [...prev, original]);
      addToast(tr("errorDelete", { error: result.error }));
    }
    onRefresh();
  }, [optimisticTasks, addToast, onRefresh, isTempTask, tr]);

  // Setup sensors for dnd-kit
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 8 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 250, tolerance: 5 } })
  );

  const handleDragEnd = async (event: DragEndEvent) => {
    const { active, over } = event;
    if (!over) return;
    const taskId = active.id as string;
    const newStatus = over.id as "todo" | "in_progress" | "done";
    await moveTask(taskId, newStatus);
  };

  const columns: { id: "todo" | "in_progress" | "done"; title: string; bg: string; border: string; text: string; icon: string }[] = [
    { id: "todo", title: tr("status.todo"), bg: "bg-stone-50/70", border: "border-stone-200/50", text: "text-stone-700", icon: "📝" },
    { id: "in_progress", title: tr("status.in_progress"), bg: "bg-orange-50/70", border: "border-orange-200/50", text: "text-orange-700", icon: "🌱" },
    { id: "done", title: tr("status.done"), bg: "bg-emerald-50/70", border: "border-emerald-200/50", text: "text-emerald-700", icon: "✨" },
  ];

  const calendarDates = useMemo(() => {
    if (weekDates && weekDates.length === 7) return weekDates;
    const base = currentDate ? parseISO(currentDate) : new Date();
    const day = base.getDay();
    const diffToMon = (day === 0 ? -6 : 1) - day;
    const mon = addDays(base, diffToMon);
    return Array.from({ length: 7 }, (_, i) => format(addDays(mon, i), "yyyy-MM-dd"));
  }, [weekDates, currentDate]);

  return (
    <div className="space-y-6 select-none h-full flex flex-col relative">
      {/* Header bar */}
      {!asList && <div className="flex items-center justify-between flex-wrap gap-2">
        <div className="flex items-center gap-3 flex-wrap">
          <h2 className="text-xl font-black text-theme-text flex items-center gap-2">
            {tr("boardTitle")}
          </h2>
          <GuideButton id="tasks" auto={autoGuide} className="-ml-2" />
          {/* View mode toggle */}
          <div className="flex items-center bg-stone-100 p-1 rounded-full border border-stone-200 shadow-2xs">
            <button
              type="button"
              onClick={() => changeViewMode("kanban")}
              className={`px-3 py-1 rounded-full text-xs font-bold transition-all flex items-center gap-1 whitespace-nowrap ${
                viewMode === "kanban"
                  ? "bg-white text-stone-800 shadow-xs"
                  : "text-stone-500 hover:text-stone-700"
              }`}
            >
              <LayoutGrid size={13} /> {tr("viewKanban")}
            </button>
            <button
              type="button"
              onClick={() => changeViewMode("list")}
              className={`px-3 py-1 rounded-full text-xs font-bold transition-all flex items-center gap-1 whitespace-nowrap ${
                viewMode === "list"
                  ? "bg-white text-stone-800 shadow-xs"
                  : "text-stone-500 hover:text-stone-700"
              }`}
            >
              <ListChecks size={13} /> {tr("viewList")}
            </button>
            <button
              type="button"
              onClick={() => changeViewMode("week")}
              className={`px-3 py-1 rounded-full text-xs font-bold transition-all flex items-center gap-1 whitespace-nowrap ${
                viewMode === "week"
                  ? "bg-white text-stone-800 shadow-xs"
                  : "text-stone-500 hover:text-stone-700"
              }`}
            >
              <CalendarDays size={13} /> {tr("viewWeek")}
            </button>
            <button
              type="button"
              onClick={() => changeViewMode("month")}
              className={`px-3 py-1 rounded-full text-xs font-bold transition-all flex items-center gap-1 whitespace-nowrap ${
                viewMode === "month"
                  ? "bg-white text-stone-800 shadow-xs"
                  : "text-stone-500 hover:text-stone-700"
              }`}
            >
              <Calendar size={13} /> {tr("viewMonth")}
            </button>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {viewMode === "kanban" && (
            <div className="flex items-center bg-stone-100 p-0.5 rounded-full border border-stone-200 text-[11px] font-bold">
              <button
                type="button"
                onClick={() => setKanbanScope("week")}
                className={`px-2.5 py-1 rounded-full transition-all whitespace-nowrap ${
                  kanbanScope === "week"
                    ? "bg-white text-stone-800 shadow-2xs"
                    : "text-stone-500 hover:text-stone-700"
                }`}
              >
                {tr("scopeWeek")}
              </button>
              <button
                type="button"
                onClick={() => setKanbanScope("all")}
                className={`px-2.5 py-1 rounded-full transition-all whitespace-nowrap ${
                  kanbanScope === "all"
                    ? "bg-white text-stone-800 shadow-2xs"
                    : "text-stone-500 hover:text-stone-700"
                }`}
              >
                {tr("scopeAll")}
              </button>
            </div>
          )}

          <button
            onClick={() => {
              setEditingTask(null);
              setDefaultNewDeadline(null);
              setIsDrawerOpen(true);
            }}
            className="bg-theme-accent hover:brightness-105 text-white font-bold text-xs px-3.5 py-2.5 rounded-full flex items-center gap-1.5 shadow-sm transition-all active:scale-95"
          >
            <Plus size={14} strokeWidth={2.5} /> {tr("add")}
          </button>
        </div>
      </div>}

      {asList || viewMode === "list" ? (
        <TaskList
          isDetailed={!asList}
          tasks={optimisticTasks}
          today={todayStr}
          onAdd={() => {
            setEditingTask(null);
            setDefaultNewDeadline(null);
            setIsDrawerOpen(true);
          }}
          onEdit={(task) => {
            setEditingTask(task);
            setDefaultNewDeadline(null);
            setIsDrawerOpen(true);
          }}
          onMove={(task, status) => moveTask(task.id, status)}
          onUpdateNotes={updateTaskNotes}
          // A computer only moves the task: the focus screen is for phones.
          onStart={(task) => (isPhone ? startFocusTask(task) : moveTask(task.id, "in_progress"))}
        />
      ) : viewMode !== "kanban" ? (
        <TaskCalendarView
          mode={viewMode}
          tasks={optimisticTasks}
          weekDates={calendarDates}
          currentDate={currentDate}
          today={todayStr}
          onCreateForDate={(dateStr) => {
            setEditingTask(null);
            setDefaultNewDeadline(dateStr);
            setIsDrawerOpen(true);
          }}
          onEditTask={(task) => {
            setEditingTask(task);
            setDefaultNewDeadline(null);
            setIsDrawerOpen(true);
          }}
          onToggleDone={(task) =>
            moveTask(task.id, task.status === "done" ? "todo" : "done")
          }
          onStartFocus={startFocusTask}
          onUpdateNotes={updateTaskNotes}
          onUpdateDeadline={(taskId, deadline) =>
            handleUpdateTask(taskId, { deadline })
          }
          onPlayPop={playPop}
        />
      ) : (
        /* Kanban Grid */
        <DndContext sensors={sensors} onDragEnd={handleDragEnd}>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6 flex-1 items-start">
            {columns.map((col) => {
              // Week filter: keep tasks whose deadline falls in the selected week,
              // unscheduled tasks, and incomplete overdue tasks (`due < todayStr`).
              // In "all" scope, show every task regardless of deadline.
              const colTasks = optimisticTasks
                .filter((t) => {
                  if (t.status !== col.id) return false;
                  if (kanbanScope === "all" || !t.deadline || !weekStart || !weekEnd) return true;
                  const due = t.deadline.slice(0, 10);
                  const isOverdue = t.status !== "done" && due < todayStr;
                  return isOverdue || (due >= weekStart && due <= weekEnd);
                })
                .sort((a, b) =>
                  col.id === "done" ? Date.parse(b.updatedAt) - Date.parse(a.updatedAt) : 0
                );
              return (
                <Column
                  key={col.id}
                  id={col.id}
                  title={col.title}
                  bg={col.bg}
                  border={col.border}
                  text={col.text}
                  icon={col.icon}
                  tasks={colTasks}
                  today={todayStr}
                  onEdit={(task) => {
                    setEditingTask(task);
                    setDefaultNewDeadline(null);
                    setIsDrawerOpen(true);
                  }}
                  onMove={moveTask}
                  onUpdateNotes={updateTaskNotes}
                  onStartFocus={startFocusTask}
                />
              );
            })}
          </div>
        </DndContext>
      )}

      {/* Toast container */}
      {toasts.length > 0 && (
        <div className="fixed bottom-[calc(6rem+env(safe-area-inset-bottom))] left-1/2 -translate-x-1/2 z-[60] flex flex-col gap-2 w-[90vw] max-w-sm">
          {toasts.map((t) => (
            <Toast key={t.id} toast={t} onDismiss={dismissToast} />
          ))}
        </div>
      )}

      <TaskDrawer
        isOpen={isDrawerOpen}
        onClose={() => {
          setIsDrawerOpen(false);
          setDefaultNewDeadline(null);
        }}
        task={editingTask}
        defaultDeadline={defaultNewDeadline}
        onCreateTask={handleCreateTask}
        onUpdateTask={handleUpdateTask}
        onDeleteTask={handleDeleteTask}
      />
    </div>
  );
};

// ── Column ───────────────────────────────────────────────────────────────────
interface ColumnProps {
  id: "todo" | "in_progress" | "done";
  title: string;
  bg: string;
  border: string;
  text: string;
  icon: string;
  tasks: Task[];
  today: string;
  onEdit: (task: Task) => void;
  onMove: (taskId: string, newStatus: "todo" | "in_progress" | "done") => void;
  onUpdateNotes: (taskId: string, notesJson: string) => Promise<void>;
  onStartFocus: (task: Task) => void;
}

const Column: React.FC<ColumnProps> = ({ id, title, bg, border, text, icon, tasks, today, onEdit, onMove, onUpdateNotes, onStartFocus }) => {
  const tr = useTranslations("Tasks");
  const { setNodeRef, isOver } = useDroppable({ id });

  return (
    <div
      ref={setNodeRef}
      className={`rounded-[28px] border-2 p-4 min-h-[400px] flex flex-col transition-all duration-200 ${bg} ${border} ${
        isOver ? "bg-theme-accent-light/10 border-theme-accent/30 scale-[1.01]" : ""
      }`}
    >
      {/* Title & Badge */}
      <div className="flex items-center justify-between mb-4 px-1">
        <h3 className={`font-black text-sm uppercase tracking-wider flex items-center gap-1.5 ${text}`}>
          <span>{icon}</span> {title}
        </h3>
        <span className="bg-white/95 border border-stone-200/50 shadow-sm text-stone-500 text-[10px] font-black w-6 h-6 rounded-full flex items-center justify-center">
          {tasks.length}
        </span>
      </div>

      {/* Cards List */}
      <div className="space-y-3 flex-1 overflow-y-auto max-h-[60vh] pr-0.5">
        {tasks.length === 0 ? (
          <div className="text-center py-12 text-stone-400/60 font-semibold text-xs border border-dashed border-stone-200 rounded-[20px] bg-white/20">
            {tr("emptyColumn")}
          </div>
        ) : (
          tasks.map((task) => (
            <Card 
              key={task.id} 
              task={task} 
              today={today}
              onEdit={onEdit} 
              onMove={onMove} 
              onUpdateNotes={onUpdateNotes}
              onStartFocus={onStartFocus}
            />
          ))
        )}
      </div>
    </div>
  );
};

// ── Card ─────────────────────────────────────────────────────────────────────
interface CardProps {
  task: Task;
  today: string;
  onEdit: (task: Task) => void;
  onMove: (taskId: string, newStatus: "todo" | "in_progress" | "done") => void;
  onUpdateNotes: (taskId: string, notesJson: string) => Promise<void>;
  onStartFocus: (task: Task) => void;
}

interface Subtask {
  id: string;
  text: string;
  completed: boolean;
}

const Card: React.FC<CardProps> = ({ task, today, onEdit, onMove, onUpdateNotes, onStartFocus }) => {
  const tr = useTranslations("Tasks");
  const tGoals = useTranslations("TaskGoals");
  const tList = useTranslations("TaskList");
  const locale = useLocale();
  const goalLabel = goalLabelKey(task, today);
  const { attributes, listeners, setNodeRef, transform, isDragging } = useDraggable({
    id: task.id,
  });

  const style = transform
    ? {
        transform: `translate3d(${transform.x}px, ${transform.y}px, 0)`,
        zIndex: 50,
      }
    : undefined;

  const priorityStyles = {
    low: "bg-blue-50 text-blue-600 border-blue-100",
    medium: "bg-orange-50 text-orange-600 border-orange-100",
    high: "bg-red-50 text-red-600 border-red-100",
  };

  const isInProgress = task.status === "in_progress";

  // Parse subtasks
  let subtasks: Subtask[] = [];
  if (task.notes) {
    try {
      const parsed = JSON.parse(task.notes);
      if (Array.isArray(parsed)) {
        subtasks = parsed;
      } else {
        subtasks = [{ id: "legacy", text: task.notes, completed: false }];
      }
    } catch {
      subtasks = [{ id: "legacy", text: task.notes, completed: false }];
    }
  }

  // Countdown timer calculations. Anchor on the last *status change*, not on
  // updated_at directly — updated_at also bumps when a subtask is ticked or
  // details are edited, which must not reset a running focus clock.
  const anchorRef = useRef(Date.parse(task.updatedAt));
  const prevStatusRef = useRef(task.status);
  if (prevStatusRef.current !== task.status) {
    prevStatusRef.current = task.status;
    anchorRef.current = Date.parse(task.updatedAt);
  }

  const getRemainingSeconds = useCallback(() => {
    const durationSeconds = task.focusDuration * 60;
    const elapsedSeconds = Math.floor((Date.now() - anchorRef.current) / 1000);
    return Math.max(0, durationSeconds - elapsedSeconds);
  }, [task.focusDuration]);

  const [timeLeft, setTimeLeft] = useState(getRemainingSeconds);

  useEffect(() => {
    setTimeLeft(getRemainingSeconds());
  }, [task.status, getRemainingSeconds]);

  useEffect(() => {
    if (task.status !== "in_progress" || timeLeft <= 0) return;

    const interval = setInterval(() => {
      const remaining = getRemainingSeconds();
      setTimeLeft(remaining);
      if (remaining <= 0) {
        clearInterval(interval);
      }
    }, 1000);

    return () => clearInterval(interval);
  }, [task.status, getRemainingSeconds, timeLeft]);

  // Toggle subtask complete status
  const handleToggleSubtask = async (subId: string) => {
    const updated = subtasks.map((sub) =>
      sub.id === subId ? { ...sub, completed: !sub.completed } : sub
    );
    await onUpdateNotes(task.id, JSON.stringify(updated));
  };

  const completedSubtasks = subtasks.filter((s) => s.completed).length;
  const progressPercent = subtasks.length > 0 ? (completedSubtasks / subtasks.length) * 100 : 0;

  // Render Time Left string
  const renderTimeLeft = () => {
    if (timeLeft <= 0) {
      return (
        <span className="flex items-center gap-1 text-red-650 bg-red-50 border border-red-200 px-2 py-0.5 rounded-md font-black animate-bounce text-[11px]">
          {tr("timeUp")}
        </span>
      );
    }
    const minutes = Math.floor(timeLeft / 60);
    const seconds = timeLeft % 60;
    const timeStr = `${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`;
    return (
      <span className="flex items-center gap-1 text-orange-650 bg-orange-50 border border-orange-200 px-2 py-0.5 rounded-md font-black animate-pulse text-[11px]">
        ⏱️ {timeStr}
      </span>
    );
  };

  return (
    <div
      ref={setNodeRef}
      {...{ style }}
      className={`bg-white p-4 rounded-[22px] border shadow-sm hover:shadow-md transition-all duration-200 cursor-grab active:cursor-grabbing select-none relative overflow-hidden ${
        isDragging ? "opacity-40 scale-95" : ""
      } ${
        isInProgress ? "border-l-[3px] border-l-orange-400 border-t border-r border-b border-stone-200/60" : "border-stone-200/60"
      }`}
    >
      {/* Drag handle */}
      <div {...listeners} {...attributes} className="absolute inset-0 right-14" />

      <div className="relative pointer-events-auto">
        <div className="flex items-start justify-between gap-2">
          <div className="flex flex-wrap gap-1">
            <span className={`text-[11px] font-black px-1.5 py-0.5 rounded-md border ${priorityStyles[task.priority]}`}>
              {tr(`priority.${task.priority}`)}
            </span>
            <span className="bg-stone-50 border border-stone-200 text-stone-500 text-[11px] font-black px-1.5 py-0.5 rounded-md flex items-center gap-0.5">
              <User size={11} /> {tr(task.assigneeType === "self" ? "self" : "pet")}
            </span>
            {isInProgress && (
              <span className="bg-orange-100 border border-orange-200 text-orange-600 text-[11px] font-black px-1.5 py-0.5 rounded-md flex items-center gap-0.5 animate-pulse">
                ⏳ {tr("status.in_progress")}
              </span>
            )}
          </div>

          <button
            type="button"
            onClick={() => onEdit(task)}
            className="p-1 hover:bg-stone-100 rounded-full transition-colors text-stone-400 hover:text-stone-600"
            title={tr("edit")}
            aria-label={tr("edit")}
          >
            <Edit2 size={14} />
          </button>
        </div>

        <h4 className="text-sm font-black text-[#5c4033] mt-2 leading-snug break-words">
          {task.title}
        </h4>

        {/* Subtask interactive progress & check boxes */}
        {subtasks.length > 0 && (
          <div className="mt-2.5 space-y-1.5 border-t border-stone-100 pt-2 text-xs">
            <div className="flex items-center justify-between text-[11px] font-black text-stone-400 uppercase tracking-wide">
              <span>{tr("subtasks")}</span>
              <span>{completedSubtasks}/{subtasks.length}</span>
            </div>
            <div className="w-full h-1 bg-stone-100 rounded-full overflow-hidden">
              <div 
                className="h-full bg-[#8b7355] rounded-full transition-all duration-300" 
                {...{ style: { width: `${progressPercent}%` } }}
              />
            </div>
            <div className="space-y-1 mt-1.5 max-h-[120px] overflow-y-auto pr-0.5">
              {subtasks.map((sub) => (
                <label 
                  key={sub.id} 
                  className="flex items-start gap-2 cursor-pointer hover:bg-stone-50/50 p-1 rounded-md transition-colors"
                >
                  <input
                    type="checkbox"
                    checked={sub.completed}
                    onChange={() => handleToggleSubtask(sub.id)}
                    className="w-3.5 h-3.5 mt-0.5 rounded border-[#ebdcc5] text-[#5c4033] focus:ring-0 focus:ring-offset-0 focus:outline-none cursor-pointer"
                  />
                  <span className={`flex-1 text-xs font-bold text-[#5c4033] break-words leading-tight ${
                    sub.completed ? "line-through text-stone-400" : ""
                  }`}>
                    {sub.text}
                  </span>
                </label>
              ))}
            </div>
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 mt-3 pt-2.5 border-t border-stone-100 text-[11px] font-bold text-stone-500">
          {isInProgress ? (
            renderTimeLeft()
          ) : (
            <span className="flex items-center gap-0.5">
              <Clock size={12} /> {tr("minutes", { count: task.focusDuration })}
            </span>
          )}
          {goalLabel && <span>{tGoals(goalLabel)}</span>}
          {task.deadline && (() => {
            const due = task.deadline.slice(0, 10);
            const isOverdue = task.status !== "done" && due < today;
            return (
              <span
                className={`flex items-center gap-0.5 ${
                  isOverdue ? "text-red-600 bg-red-50 border border-red-200 px-1.5 py-0.5 rounded-md font-black" : ""
                }`}
              >
                <Calendar size={12} /> {task.status === "done"
                  ? dayMonth(due, locale)
                  : isOverdue
                    ? tr("overdue", { date: dayMonth(due, locale) })
                    : due === today
                      ? tList("dueToday")
                      : tList("due", { date: dayMonth(due, locale) })}
              </span>
            );
          })()}
        </div>

        {/* Action buttons layout — side-by-side fitting narrow columns */}
        <div className="flex items-center gap-2 mt-3 pt-2 border-t border-dashed border-stone-100">
          {task.status === "todo" && (
            <button
              type="button"
              onClick={() => onMove(task.id, "in_progress")}
              className="flex flex-1 items-center justify-center gap-1.5 rounded-xl border border-orange-200 bg-orange-100 py-2 text-xs font-black text-orange-700 transition-all hover:bg-orange-200 active:scale-95"
              title={tr("startHint")}
            >
              <Play size={14} /> {tr("start")}
            </button>
          )}
          {isInProgress && (
            <>
              <button
                type="button"
                onClick={() => onMove(task.id, "done")}
                className="flex flex-1 items-center justify-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-100 py-2 text-xs font-black text-emerald-700 transition-all hover:bg-emerald-200 active:scale-95"
                title={tr("markDone")}
              >
                <Check size={14} strokeWidth={3} /> {tr("finish")}
              </button>
              <button
                type="button"
                onClick={() => onMove(task.id, "todo")}
                className="flex shrink-0 items-center justify-center rounded-xl border border-stone-200 p-2 text-stone-500 transition-all hover:bg-stone-100 active:scale-95"
                title={tr("backToTodo")}
                aria-label={tr("backToTodo")}
              >
                <Undo2 size={14} />
              </button>
              <button
                type="button"
                onClick={() => onStartFocus(task)}
                className="flex shrink-0 items-center justify-center rounded-xl border border-orange-200 p-2 text-orange-600 transition-all hover:bg-orange-50 active:scale-95"
                title={tr("openFocusHint")}
                aria-label={tr("openFocus")}
              >
                <Headphones size={14} />
              </button>
            </>
          )}
          {task.status === "done" && (
            <button
              type="button"
              onClick={() => onMove(task.id, "todo")}
              className="flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-emerald-600 py-2 text-xs font-black text-white transition-all hover:bg-emerald-700 active:scale-95"
              title={tr("backToTodo")}
              aria-label={tr("backToTodo")}
            >
              <Check size={14} strokeWidth={3} /> {tr("status.done")}
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
