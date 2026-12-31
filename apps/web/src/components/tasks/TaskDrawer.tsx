"use client";

import React, { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { X, Trash2, Calendar, Clock, User, Award } from "lucide-react";
import { format, addDays, nextSaturday } from "date-fns";
import { DuoButton } from "@/components/ui/DuoButton";
import { ModalShell } from "@/components/ui/ModalShell";
import { showToast } from "@/components/ui/Toaster";
import { convertTaskToGoalAction, updateTaskDetailsAction } from "@/app/[locale]/actions";
import type { Task } from "@/lib/types";

interface TaskDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  task?: Task | null;
  defaultDeadline?: string | null;
  onCreateTask: (input: {
    title: string;
    notes?: string;
    priority?: "low" | "medium" | "high";
    assigneeType?: "self" | "pet";
    focusDuration?: number;
    deadline?: string | null;
  }) => void;
  onUpdateTask: (
    taskId: string,
    input: {
      title?: string;
      notes?: string;
      priority?: "low" | "medium" | "high";
      assigneeType?: "self" | "pet";
      focusDuration?: number;
      deadline?: string | null;
    }
  ) => void;
  onDeleteTask: (taskId: string) => void;
}

export const TaskDrawer: React.FC<TaskDrawerProps> = ({ 
  isOpen, 
  onClose, 
  task,
  defaultDeadline,
  onCreateTask,
  onUpdateTask,
  onDeleteTask
}) => {
  const isEdit = Boolean(task);
  const t = useTranslations("TaskGoals");
  const tForm = useTranslations("TaskForm");
  const locale = useLocale();
  const router = useRouter();

  interface Subtask {
    id: string;
    text: string;
    completed: boolean;
  }

  const [title, setTitle] = useState("");
  const [subtasks, setSubtasks] = useState<Subtask[]>([]);
  const [newSubtaskText, setNewSubtaskText] = useState("");
  const [priority, setPriority] = useState<"low" | "medium" | "high">("medium");
  const [assigneeType, setAssigneeType] = useState<"self" | "pet">("self");
  const [focusDuration, setFocusDuration] = useState(25);
  const [isCustomDuration, setIsCustomDuration] = useState(false);
  const [deadline, setDeadline] = useState("");
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [confirmConvert, setConfirmConvert] = useState(false);
  const [isConverting, setIsConverting] = useState(false);

  useEffect(() => {
    if (task) {
      setTitle(task.title);
      setPriority(task.priority);
      setAssigneeType(task.assigneeType);
      
      const durationPresets = [15, 25, 45, 60, 90];
      const isPreset = durationPresets.includes(task.focusDuration);
      setFocusDuration(task.focusDuration);
      setIsCustomDuration(!isPreset);
      
      setDeadline(task.deadline ? task.deadline.split("T")[0] : "");
      
      if (task.notes) {
        try {
          const parsed = JSON.parse(task.notes);
          if (Array.isArray(parsed)) {
            setSubtasks(parsed);
          } else {
            setSubtasks([{ id: "legacy", text: task.notes, completed: false }]);
          }
        } catch {
          setSubtasks([{ id: "legacy", text: task.notes, completed: false }]);
        }
      } else {
        setSubtasks([]);
      }
    } else {
      setTitle("");
      setSubtasks([]);
      setPriority("medium");
      setAssigneeType("self");
      setFocusDuration(25);
      setIsCustomDuration(false);
      setDeadline(defaultDeadline ? defaultDeadline.split("T")[0] : "");
    }
    setNewSubtaskText("");
    setConfirmDelete(false);
    setConfirmConvert(false);
  }, [task, isOpen, defaultDeadline]);

  if (!isOpen) return null;

  const handleAddSubtask = () => {
    if (!newSubtaskText.trim()) return;
    const newSub: Subtask = {
      id: Math.random().toString(36).substring(2, 9),
      text: newSubtaskText.trim(),
      completed: false,
    };
    setSubtasks((prev) => [...prev, newSub]);
    setNewSubtaskText("");
  };

  const handleRemoveSubtask = (id: string) => {
    setSubtasks((prev) => prev.filter((sub) => sub.id !== id));
  };

  // An untouched date keeps its exact time: a goal's step is due in the evening, not at noon.
  const toDeadlineISO = () => {
    if (task?.deadline && deadline === task.deadline.split("T")[0]) return task.deadline;
    return deadline ? new Date(`${deadline}T12:00:00`).toISOString() : null;
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;

    const deadlineISO = toDeadlineISO();
    const notesJson = subtasks.length > 0 ? JSON.stringify(subtasks) : (isEdit ? "[]" : undefined);

    if (isEdit && task) {
      onUpdateTask(task.id, {
        title,
        notes: notesJson,
        priority,
        assigneeType,
        focusDuration,
        deadline: deadlineISO,
      });
    } else {
      onCreateTask({
        title,
        notes: notesJson,
        priority,
        assigneeType,
        focusDuration,
        deadline: deadlineISO,
      });
    }
    onClose();
  };

  const handleDelete = () => {
    if (!task) return;
    if (!confirmDelete) {
      setConfirmDelete(true);
      return;
    }
    onDeleteTask(task.id);
    onClose();
  };

  const handleConvert = async () => {
    if (!task || !title.trim()) return;
    if (!confirmConvert) {
      setConfirmConvert(true);
      return;
    }
    setIsConverting(true);
    try {
      // The goal is made from the saved task, so save what was just typed first.
      const saved = await updateTaskDetailsAction(task.id, {
        title,
        notes: JSON.stringify(subtasks),
        deadline: toDeadlineISO(),
      });
      const result = saved.error ? { error: saved.error } : await convertTaskToGoalAction(task.id);
      if (result.error || !("year" in result)) throw new Error(result.error);
      onClose();
      router.push(`/${locale}/goals?year=${result.year}`);
    } catch {
      showToast({ message: t("convertFailed"), tone: "error" });
      setConfirmConvert(false);
    } finally {
      setIsConverting(false);
    }
  };

  // Portal to <body>: an ancestor with transform/backdrop-filter would otherwise
  // trap `fixed` inside it. dvh = the real visible height on mobile browsers, and
  // the action buttons live outside the scroll area so they're always reachable.
  return createPortal(
    <ModalShell
      onClose={onClose}
      label={tForm(isEdit ? "titleEdit" : "titleNew")}
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40 backdrop-blur-sm animate-in fade-in duration-200"
    >
      <div className="w-full max-w-md bg-[#fdfaf6] rounded-3xl shadow-2xl overflow-hidden border-4 border-[#ebdcc5] flex flex-col max-h-[calc(100dvh-2rem)]">
        {/* Header */}
        <div className="shrink-0 pt-6 pb-4 px-6 flex items-center justify-between border-b-2 border-[#ebdcc5] bg-white">
          <h2 className="text-xl font-black text-[#5c4033] flex items-center gap-2">
            {tForm(isEdit ? "titleEdit" : "titleNew")}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label={tForm("close")}
            className="p-1.5 rounded-full bg-stone-100 hover:bg-stone-200 transition-colors text-stone-500"
          >
            <X size={18} />
          </button>
        </div>

        {/* Form Content */}
        <form onSubmit={handleSubmit} className="flex-1 min-h-0 flex flex-col bg-[#fdfaf6]">
          <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain p-6 space-y-4">
          {/* Title */}
          <div className="space-y-1">
            <label className="text-xs font-black text-[#8b7355] uppercase tracking-wider">
              {tForm("nameLabel")}
            </label>
            <input
              type="text"
              required
              placeholder={tForm("namePlaceholder")}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="w-full bg-white border-2 border-[#ebdcc5] px-4 py-3 rounded-2xl text-sm font-bold text-[#5c4033] placeholder-stone-400 focus:outline-none focus:border-theme-accent transition-colors"
            />
          </div>

          {/* Subtasks */}
          <div className="space-y-2">
            <label className="text-xs font-black text-[#8b7355] uppercase tracking-wider">
              {tForm("subtasksLabel")}
            </label>
            <div className="flex gap-2">
              <input
                type="text"
                placeholder={tForm("subtaskPlaceholder")}
                value={newSubtaskText}
                onChange={(e) => setNewSubtaskText(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    handleAddSubtask();
                  }
                }}
                className="flex-1 bg-white border-2 border-[#ebdcc5] px-4 py-2.5 rounded-2xl text-sm font-bold text-[#5c4033] placeholder-stone-400 focus:outline-none focus:border-theme-accent transition-colors"
              />
              <button
                type="button"
                onClick={handleAddSubtask}
                className="bg-[#5c4033] hover:brightness-110 text-white font-black text-xs px-4 py-2.5 rounded-2xl shadow-sm transition-all"
              >
                {tForm("addSubtask")}
              </button>
            </div>

            <div className="space-y-2 max-h-[160px] overflow-y-auto pr-1">
              {subtasks.length === 0 ? (
                <p className="text-[11px] text-stone-400 font-semibold italic text-center py-3 bg-stone-50 rounded-2xl border border-dashed border-stone-200">
                  {tForm("noSubtasks")}
                </p>
              ) : (
                subtasks.map((sub, index) => (
                  <div key={sub.id} className="flex items-center gap-2 bg-white border border-[#ebdcc5]/60 p-2 rounded-2xl">
                    <span className="text-[10px] text-stone-400 font-black w-4 text-center">
                      {index + 1}
                    </span>
                    <span className="flex-1 text-xs font-bold text-[#5c4033] line-clamp-1">
                      {sub.text}
                    </span>
                    <button
                      type="button"
                      onClick={() => handleRemoveSubtask(sub.id)}
                      className="p-1 hover:bg-red-50 rounded-lg text-stone-400 hover:text-red-500 transition-colors"
                      title={tForm("removeSubtask")}
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                ))
              )}
            </div>
          </div>

          {/* Assignee & Priority */}
          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-1">
              <label htmlFor="assignee-select" className="text-xs font-black text-[#8b7355] uppercase tracking-wider flex items-center gap-1">
                <User size={12} /> {tForm("assigneeLabel")}
              </label>
              <select
                id="assignee-select"
                title={tForm("assigneeHint")}
                value={assigneeType}
                onChange={(e) => setAssigneeType(e.target.value as "self" | "pet")}
                className="w-full bg-white border-2 border-[#ebdcc5] px-3 py-2.5 rounded-2xl text-sm font-bold text-[#5c4033] focus:outline-none focus:border-theme-accent"
              >
                <option value="self">{tForm("self")}</option>
                <option value="pet">{tForm("pet")}</option>
              </select>
            </div>

            <div className="space-y-1">
              <label htmlFor="priority-select" className="text-xs font-black text-[#8b7355] uppercase tracking-wider">
                {tForm("priorityLabel")}
              </label>
              <select
                id="priority-select"
                title={tForm("priorityHint")}
                value={priority}
                onChange={(e) => setPriority(e.target.value as "low" | "medium" | "high")}
                className="w-full bg-white border-2 border-[#ebdcc5] px-3 py-2.5 rounded-2xl text-sm font-bold text-[#5c4033] focus:outline-none focus:border-theme-accent"
              >
                <option value="low">{tForm("priority.low")}</option>
                <option value="medium">{tForm("priority.medium")}</option>
                <option value="high">{tForm("priority.high")}</option>
              </select>
            </div>
          </div>

          {/* Focus Duration & Deadline */}
          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-1">
              <label htmlFor="focus-select" className="text-xs font-black text-[#8b7355] uppercase tracking-wider flex items-center gap-1">
                <Clock size={12} /> {tForm("focusLabel")}
              </label>
              <select
                id="focus-select"
                title={tForm("focusHint")}
                value={isCustomDuration ? "custom" : focusDuration}
                onChange={(e) => {
                  const val = e.target.value;
                  if (val === "custom") {
                    setIsCustomDuration(true);
                  } else {
                    setIsCustomDuration(false);
                    setFocusDuration(Number(val));
                  }
                }}
                className="w-full bg-white border-2 border-[#ebdcc5] px-3 py-2.5 rounded-2xl text-sm font-bold text-[#5c4033] focus:outline-none focus:border-theme-accent"
              >
                <option value={15}>{tForm("minutes", { count: 15 })}</option>
                <option value={25}>{tForm("minutesPomo", { count: 25 })}</option>
                <option value={45}>{tForm("minutes", { count: 45 })}</option>
                <option value={60}>{tForm("minutes", { count: 60 })}</option>
                <option value={90}>{tForm("minutes", { count: 90 })}</option>
                <option value="custom">{tForm("customMinutes")}</option>
              </select>
              {isCustomDuration && (
                <div className="mt-1.5 flex items-center gap-1.5 animate-in fade-in slide-in-from-top-1 duration-150">
                  <input
                    type="number"
                    min={1}
                    max={1440}
                    value={focusDuration}
                    onChange={(e) => setFocusDuration(Math.min(1440, Math.max(1, Number(e.target.value))))}
                    className="w-full bg-white border-2 border-[#ebdcc5] px-3 py-2 rounded-2xl text-sm font-bold text-[#5c4033] focus:outline-none focus:border-theme-accent"
                    placeholder={tForm("customPlaceholder")}
                  />
                  <span className="text-xs font-black text-[#5c4033] shrink-0">{tForm("minutesUnit")}</span>
                </div>
              )}
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <label htmlFor="deadline-input" className="text-xs font-black text-[#8b7355] uppercase tracking-wider flex items-center gap-1">
                  <Calendar size={12} /> {tForm("deadlineLabel")}
                </label>
                {deadline && (
                  <button
                    type="button"
                    onClick={() => setDeadline("")}
                    className="text-[10px] font-bold text-stone-400 hover:text-stone-600 transition-colors"
                  >
                    {tForm("clearDeadline")}
                  </button>
                )}
              </div>
              <input
                id="deadline-input"
                type="date"
                title={tForm("deadlineHint")}
                placeholder={tForm("deadlinePlaceholder")}
                value={deadline}
                onChange={(e) => setDeadline(e.target.value)}
                className="w-full bg-white border-2 border-[#ebdcc5] px-3 py-2 rounded-2xl text-sm font-bold text-[#5c4033] focus:outline-none focus:border-theme-accent"
              />
              <div className="flex flex-wrap gap-1.5 pt-0.5">
                {(() => {
                  const todayStr = format(new Date(), "yyyy-MM-dd");
                  const tomorrowStr = format(addDays(new Date(), 1), "yyyy-MM-dd");
                  const saturdayStr = format(nextSaturday(new Date()), "yyyy-MM-dd");
                  return (
                    <>
                      <button
                        type="button"
                        onClick={() => setDeadline(todayStr)}
                        className={`px-2 py-0.5 rounded-lg text-[10px] font-bold transition-all ${
                          deadline === todayStr
                            ? "bg-theme-accent text-white shadow-xs"
                            : "bg-[#f5ecdd] text-[#8b7355] hover:bg-[#ebdcc5]"
                        }`}
                      >
                        {tForm("today")}
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeadline(tomorrowStr)}
                        className={`px-2 py-0.5 rounded-lg text-[10px] font-bold transition-all ${
                          deadline === tomorrowStr
                            ? "bg-theme-accent text-white shadow-xs"
                            : "bg-[#f5ecdd] text-[#8b7355] hover:bg-[#ebdcc5]"
                        }`}
                      >
                        {tForm("tomorrow")}
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeadline(saturdayStr)}
                        className={`px-2 py-0.5 rounded-lg text-[10px] font-bold transition-all ${
                          deadline === saturdayStr
                            ? "bg-theme-accent text-white shadow-xs"
                            : "bg-[#f5ecdd] text-[#8b7355] hover:bg-[#ebdcc5]"
                        }`}
                      >
                        {tForm("thisSaturday")}
                      </button>
                    </>
                  );
                })()}
              </div>
            </div>
          </div>

          {/* Potential Reward Info */}
          <div className="bg-amber-50 border border-amber-200/50 p-3.5 rounded-2xl flex items-start gap-3 mt-2">
            <Award className="text-amber-600 shrink-0 mt-0.5" size={18} />
            <div>
              <h5 className="text-[11px] font-black text-amber-800 uppercase tracking-wider">
                {tForm("rewardTitle")}
              </h5>
              <p className="text-[11px] font-semibold text-amber-900/70 mt-0.5 leading-snug">
                {tForm.rich("rewardBody", {
                  count: focusDuration,
                  b: (chunks) => <strong className="text-amber-800">{chunks}</strong>,
                })}
              </p>
            </div>
          </div>

          {/* Yearly goal: `goalId` is undefined while goals are not available yet */}
          {task?.goalId && (
            <Link href={`/${locale}/goals`} className="inline-flex min-h-11 items-center text-xs font-bold text-[#8b7355] underline underline-offset-2">
              {t("openGoals")}
            </Link>
          )}
          {task?.goalId === null && task.status !== "done" && (
            <div className="space-y-1">
              <button
                type="button"
                onClick={handleConvert}
                disabled={isConverting}
                className={`min-h-11 w-full rounded-2xl border-2 px-4 text-xs font-bold transition-colors disabled:opacity-50 ${
                  confirmConvert ? "border-[#5c4033] bg-[#5c4033] text-white" : "border-[#ebdcc5] text-[#8b7355] hover:bg-[#f5ecdd]"
                }`}
              >
                {t(isConverting ? "converting" : confirmConvert ? "convertConfirm" : "convert")}
              </button>
              <p className="text-[11px] font-semibold leading-snug text-[#8b7355]">{t("convertHint")}</p>
            </div>
          )}
          </div>

          {/* Action Buttons */}
          <div className="shrink-0 px-6 pt-3 pb-[max(1rem,env(safe-area-inset-bottom))] border-t-2 border-[#ebdcc5] bg-white flex items-center gap-3">
            {isEdit && (
              <button
                type="button"
                onClick={handleDelete}
                className={`px-4 py-3 rounded-2xl border-2 font-bold text-sm flex items-center justify-center gap-2 transition-all ${
                  confirmDelete
                    ? "bg-red-500 border-red-500 text-white animate-pulse"
                    : "border-red-200 text-red-500 hover:bg-red-50"
                }`}
              >
                <Trash2 size={16} />
                {tForm(confirmDelete ? "deleteConfirm" : "delete")}
              </button>
            )}
            <DuoButton
              type="submit"
              className="flex-1 bg-theme-accent text-white py-3 rounded-2xl font-bold text-sm shadow-sm"
            >
              {tForm(isEdit ? "save" : "create")}
            </DuoButton>
          </div>
        </form>
      </div>
    </ModalShell>,
    document.body
  );
};
