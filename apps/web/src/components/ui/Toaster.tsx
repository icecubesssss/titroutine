"use client";

import React, { useEffect, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";

interface ToastInput {
  message: string;
  tone?: "success" | "error";
  action?: { label: string; onClick: () => void };
}
type ToastState = (ToastInput & { id: number }) | null;

const VISIBLE_MS = 5000;
let current: ToastState = null;
let nextId = 0;
const listeners = new Set<() => void>();

function set(next: ToastState) {
  current = next;
  listeners.forEach((notify) => notify());
}

/** Shows a short message at the bottom of the screen. A new one replaces the last. */
export function showToast(input: ToastInput) {
  set({ ...input, id: ++nextId });
}

const subscribe = (notify: () => void) => {
  listeners.add(notify);
  return () => void listeners.delete(notify);
};

/** Mount once per screen that calls `showToast`. */
export function Toaster() {
  const toast = useSyncExternalStore(subscribe, () => current, () => null);
  const id = toast?.id;

  useEffect(() => {
    if (id === undefined) return;
    const timeout = window.setTimeout(() => {
      if (current?.id === id) set(null);
    }, VISIBLE_MS);
    return () => window.clearTimeout(timeout);
  }, [id]);

  if (!toast) return null;
  return createPortal(
    <div
      key={toast.id}
      role={toast.tone === "error" ? "alert" : "status"}
      className={`fixed inset-x-4 bottom-[calc(9rem+env(safe-area-inset-bottom))] z-[65] mx-auto flex max-w-sm items-center gap-3 rounded-2xl px-4 py-3 text-sm font-semibold text-white shadow-lg animate-in fade-in slide-in-from-bottom-4 duration-200 md:bottom-[calc(2rem+env(safe-area-inset-bottom))] ${
        toast.tone === "error" ? "bg-red-700" : "bg-stone-800"
      }`}
    >
      <span className="min-w-0 flex-1">{toast.message}</span>
      {toast.action && (
        <button
          type="button"
          onClick={() => {
            const run = toast.action?.onClick;
            set(null);
            run?.();
          }}
          className="-my-2 shrink-0 rounded-xl px-3 py-2.5 font-black text-amber-300 hover:bg-white/10"
        >
          {toast.action.label}
        </button>
      )}
    </div>,
    document.body
  );
}
