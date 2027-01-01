// Meditation started in the popup. It lives in chrome.storage.local, so closing the popup
// does not stop it, and only background.js ends and saves it:
//   sitting        { startedAt, minutes } while sitting; minutes is null for an open sit
//   sittingsToSave [{ seconds, mode }] finished, not saved by the app yet
//   sittingSavedAt when the last one was saved

import { call } from "./api.js";

/** The app keeps at most this much of one sit. */
const MAX_SECONDS = 4 * 3600;
const SHORTEST_SECONDS = 10;

export const readSitting = async () => (await chrome.storage.local.get("sitting")).sitting ?? null;
export const startSitting = (minutes) => chrome.storage.local.set({ sitting: { startedAt: Date.now(), minutes } });
export const endsAt = ({ startedAt, minutes }) => (minutes ? startedAt + minutes * 60_000 : null);

/** Sends what is still waiting. True when nothing is left. */
export async function saveSittings() {
  const { sittingsToSave = [] } = await chrome.storage.local.get("sittingsToSave");
  let isSaved = false;
  while (sittingsToSave.length > 0) {
    try {
      await call({ action: "meditation", ...sittingsToSave[0] });
    } catch {
      break;
    }
    sittingsToSave.shift();
    await chrome.storage.local.set({ sittingsToSave });
    isSaved = true;
  }
  if (isSaved) await chrome.storage.local.set({ sittingSavedAt: Date.now() });
  return sittingsToSave.length === 0;
}

/** Ends the sit. Returns its seconds and whether the app has it, or null when nothing is to be saved. */
export async function endSitting(isKept) {
  const sitting = await readSitting();
  if (!sitting) return null;
  await chrome.storage.local.remove("sitting");
  const end = Math.min(Date.now(), endsAt(sitting) ?? Infinity);
  const seconds = Math.min(MAX_SECONDS, Math.round((end - sitting.startedAt) / 1000));
  // One that ran out while the browser was closed, on an earlier day, would count for today.
  if (!isKept || seconds < SHORTEST_SECONDS || new Date(end).toDateString() !== new Date().toDateString()) return null;
  const { sittingsToSave = [] } = await chrome.storage.local.get("sittingsToSave");
  await chrome.storage.local.set({ sittingsToSave: [...sittingsToSave, { seconds, mode: sitting.minutes ? "timed" : "open" }] });
  return { seconds, isSaved: await saveSittings() };
}
