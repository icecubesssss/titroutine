"use client";

import React from "react";
import { createPortal } from "react-dom";
import { ModalShell } from "@/components/ui/ModalShell";
import { DuoButton } from "@/components/ui/DuoButton";

/** Asks before something that cannot be undone. Mount it only while it is open. */
export function ConfirmDialog({
  title,
  body,
  confirmLabel,
  cancelLabel,
  onConfirm,
  onCancel,
}: {
  title: string;
  body: string;
  confirmLabel: string;
  cancelLabel: string;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  return createPortal(
    <ModalShell
      label={title}
      onClose={onCancel}
      className="fixed inset-0 z-[70] flex items-center justify-center bg-black/40 p-4 backdrop-blur-sm animate-in fade-in duration-200"
    >
      <div className="w-full max-w-sm rounded-3xl bg-theme-card-bg p-6 text-theme-text shadow-2xl">
        <h2 className="text-lg font-black">{title}</h2>
        <p className="mt-2 text-sm leading-relaxed text-theme-text/70">{body}</p>
        <div className="mt-6 flex flex-col gap-3">
          <DuoButton type="button" fullWidth onClick={onCancel} className="normal-case tracking-normal">
            {cancelLabel}
          </DuoButton>
          <DuoButton type="button" variant="ghost" fullWidth onClick={onConfirm} className="normal-case tracking-normal text-red-600">
            {confirmLabel}
          </DuoButton>
        </div>
      </div>
    </ModalShell>,
    document.body
  );
}
