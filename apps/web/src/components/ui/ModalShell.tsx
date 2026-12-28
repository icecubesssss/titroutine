"use client";

import React, { useEffect, useRef, useState } from "react";

interface ModalShellProps {
  /** Called on Escape. Leave out while the dialog must not be dismissed. */
  onClose?: () => void;
  /** Accessible name, already translated. */
  label: string;
  /** Classes of the full-screen overlay. */
  className: string;
  /** Click handler of the overlay, for dialogs that close on a backdrop click. */
  onClick?: React.MouseEventHandler<HTMLDivElement>;
  children: React.ReactNode;
}

const FOCUSABLE =
  'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

/** Open dialogs, oldest first: only the last one reacts to the keyboard. */
const openShells: HTMLElement[] = [];

/**
 * Overlay element shared by the modals: dialog semantics, Escape to close, Tab
 * kept inside, and focus handed back on close. Mount it only while the modal is
 * open. It adds no styling of its own.
 */
export function ModalShell({ onClose, label, className, onClick, children }: ModalShellProps) {
  const ref = useRef<HTMLDivElement>(null);
  const onCloseRef = useRef(onClose);
  // Read during the first render: by effect time an autoFocus field inside the
  // dialog has already taken focus, and the real opener would be lost.
  const [opener] = useState(() =>
    typeof document === "undefined" ? null : (document.activeElement as HTMLElement | null)
  );

  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  useEffect(() => {
    const shell = ref.current;
    if (!shell) return;
    openShells.push(shell);
    // An autoFocus field inside the dialog has already taken focus: keep it.
    if (!shell.contains(document.activeElement)) shell.focus({ preventScroll: true });

    const onKeyDown = (e: KeyboardEvent) => {
      // isComposing: Escape/Tab belong to the IME while typing Vietnamese/Chinese.
      if (openShells[openShells.length - 1] !== shell || e.defaultPrevented || e.isComposing) return;
      // Hidden by a breakpoint (e.g. md:hidden after a resize): don't trap keys.
      if (shell.getClientRects().length === 0) return;
      if (e.key === "Escape") {
        onCloseRef.current?.();
        return;
      }
      if (e.key !== "Tab") return;
      const items = Array.from(shell.querySelectorAll<HTMLElement>(FOCUSABLE)).filter(
        (el) => el.getClientRects().length > 0
      );
      if (items.length === 0) {
        e.preventDefault();
        return;
      }
      const first = items[0];
      const last = items[items.length - 1];
      const active = document.activeElement;
      const outside = !shell.contains(active) || active === shell;
      if (e.shiftKey ? outside || active === first : !shell.contains(active) || active === last) {
        e.preventDefault();
        (e.shiftKey ? last : first).focus();
      }
    };

    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      openShells.splice(openShells.indexOf(shell), 1);
      if (opener?.isConnected) opener.focus({ preventScroll: true });
    };
  }, [opener]);

  return (
    <div
      ref={ref}
      role="dialog"
      aria-modal="true"
      aria-label={label}
      tabIndex={-1}
      className={`${className} outline-none`}
      onClick={onClick}
    >
      {children}
    </div>
  );
}
