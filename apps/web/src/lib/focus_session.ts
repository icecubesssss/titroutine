// The focus timer that is running (or paused) in this browser, kept so that a reload,
// another page or a closed app does not lose it. FloatingPomodoro writes it.

const KEY = "titroutine:focusSession";
const DISMISSED_KEY = "titroutine:focusDismissed";
/** A paused timer older than this is forgotten. */
const PAUSED_MAX_MS = 12 * 60 * 60 * 1000;

export type FocusMode = "focus" | "short_break" | "long_break";

export interface FocusSession {
  taskId: string | null;
  mode: FocusMode;
  /** When it runs out (ms), or null while paused. */
  endsAt: number | null;
  /** Seconds left when it was saved. */
  remaining: number;
  sessionsDone: number;
  savedAt: number;
}

/** The saved session if it can still go on: not run out, not paused for too long. */
export function parseFocusSession(raw: string | null, now: number): FocusSession | null {
  if (!raw) return null;
  try {
    const s = JSON.parse(raw) as FocusSession | null;
    if (!s || !["focus", "short_break", "long_break"].includes(s.mode)) return null;
    if (!Number.isFinite(s.remaining) || s.remaining <= 0 || !Number.isFinite(s.savedAt)) return null;
    const isAlive = s.endsAt === null ? now - s.savedAt < PAUSED_MAX_MS : Number.isFinite(s.endsAt) && s.endsAt > now;
    return isAlive ? { ...s, taskId: s.taskId ?? null, sessionsDone: Number(s.sessionsDone) || 0 } : null;
  } catch {
    return null;
  }
}

export function readFocusSession(): FocusSession | null {
  try {
    return parseFocusSession(window.localStorage.getItem(KEY), Date.now());
  } catch {
    return null;
  }
}

export function saveFocusSession(session: Omit<FocusSession, "savedAt">) {
  try {
    window.localStorage.setItem(KEY, JSON.stringify({ ...session, savedAt: Date.now() }));
  } catch {}
}

/** Closing the timer: forget it, and don't open it by itself again until the app is reopened. */
export function dismissFocus() {
  try {
    window.localStorage.removeItem(KEY);
    window.sessionStorage.setItem(DISMISSED_KEY, "1");
  } catch {}
}

export function wasFocusDismissed(): boolean {
  try {
    return window.sessionStorage.getItem(DISMISSED_KEY) === "1";
  } catch {
    return false;
  }
}
