// Per-device reminder settings. Kept in localStorage because browser
// notification permission is per device too.

const KEY = "titroutine:sosReminder";

export interface SosReminderPrefs {
  enabled: boolean;
  /** Local hour (0–23) from which today counts as "not declared yet". */
  hour: number;
  /** Also raise a system notification (needs browser permission). */
  push: boolean;
}

export const DEFAULT_REMINDER_PREFS: SosReminderPrefs = {
  enabled: true,
  hour: 21,
  push: false,
};

export function loadReminderPrefs(): SosReminderPrefs {
  try {
    const raw = window.localStorage.getItem(KEY);
    return raw
      ? { ...DEFAULT_REMINDER_PREFS, ...(JSON.parse(raw) as Partial<SosReminderPrefs>) }
      : DEFAULT_REMINDER_PREFS;
  } catch {
    return DEFAULT_REMINDER_PREFS;
  }
}

export function saveReminderPrefs(prefs: SosReminderPrefs): void {
  try {
    window.localStorage.setItem(KEY, JSON.stringify(prefs));
  } catch {}
}
