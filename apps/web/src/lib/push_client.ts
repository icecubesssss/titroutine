// Browser side of push notifications: this device's subscription and permission.

import { registerPushAction, removePushAction, sendTestPushAction } from "@/app/[locale]/actions";

const FOCUS_KEY = "titroutine:focusNotify";
/** How long a test may take to arrive. */
const TEST_WAIT_MS = 15_000;
const SYNC_KEY = "titroutine:pushSynced";

export type PushSupport = "ok" | "install_first" | "unsupported";

export function pushSupport(): PushSupport {
  if ("serviceWorker" in navigator && "PushManager" in window && "Notification" in window) return "ok";
  // iPhone and iPad only offer it to apps on the home screen.
  return detectPlatform() === "ios" && !isHomeScreenApp() ? "install_first" : "unsupported";
}

export type Platform = "ios" | "android" | "desktop" | "safari";

export function detectPlatform(): Platform {
  const agent = navigator.userAgent;
  // iPads say they are Macs.
  if (/iPhone|iPad|iPod/.test(agent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1)) return "ios";
  if (/Android/.test(agent)) return "android";
  return /Safari/.test(agent) && !/Chrome|Chromium|Edg/.test(agent) ? "safari" : "desktop";
}

export const isHomeScreenApp = () => window.matchMedia("(display-mode: standalone)").matches;

/** The extension leaves this cookie behind whenever it asks for data (api/widget). */
export const hasExtension = () => document.cookie.split("; ").includes("titroutine_extension=1");

function toBytes(base64url: string): Uint8Array<ArrayBuffer> {
  const raw = atob(base64url.replace(/-/g, "+").replace(/_/g, "/"));
  const bytes = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i++) bytes[i] = raw.charCodeAt(i);
  return bytes;
}

/** Without waiting for a service worker that may never come (`serviceWorker.ready` would). */
export async function currentSubscription(): Promise<PushSubscription | null> {
  if (pushSupport() !== "ok") return null;
  const registration = await navigator.serviceWorker.getRegistration("/");
  return (await registration?.pushManager.getSubscription()) ?? null;
}

async function register(subscription: PushSubscription, locale: string) {
  const { endpoint, keys } = subscription.toJSON();
  return registerPushAction({ endpoint: endpoint ?? "", p256dh: keys?.p256dh ?? "", auth: keys?.auth ?? "", locale });
}

/** Must be called from a click: browsers only then show the permission question. */
export async function enablePush(publicKey: string, locale: string): Promise<"on" | "denied" | "error"> {
  if ((await Notification.requestPermission()) !== "granted") return "denied";
  await navigator.serviceWorker.register("/sw.js");
  const { pushManager } = await navigator.serviceWorker.ready;
  const options = { userVisibleOnly: true, applicationServerKey: toBytes(publicKey) };
  let subscription: PushSubscription;
  try {
    subscription = await pushManager.subscribe(options);
  } catch {
    // Subscribed earlier with another server key: start over.
    await (await pushManager.getSubscription())?.unsubscribe();
    subscription = await pushManager.subscribe(options);
  }
  const { error } = await register(subscription, locale);
  if (!error) return "on";
  await subscription.unsubscribe();
  return "error";
}

export async function disablePush(): Promise<void> {
  const subscription = await currentSubscription();
  if (!subscription) return;
  await removePushAction(subscription.endpoint);
  await subscription.unsubscribe();
}

/**
 * Sends a test to this browser and waits for the service worker to say it was shown.
 * "shown" but nothing on screen means the operating system hides it.
 */
export async function testPush(): Promise<"shown" | "not_received" | "error"> {
  const subscription = await currentSubscription();
  if (!subscription) return "error";
  const registration = await navigator.serviceWorker.getRegistration("/");
  await registration?.update().catch(() => {});
  let onMessage = (_: MessageEvent) => {};
  const shown = new Promise<boolean>((resolve) => {
    onMessage = (event) => {
      if (event.data?.type === "push-shown" && event.data.tag === "titroutine-test") resolve(true);
    };
    navigator.serviceWorker.addEventListener("message", onMessage);
    navigator.serviceWorker.startMessages();
  });
  try {
    const { error } = await sendTestPushAction(subscription.endpoint);
    if (error) return "error";
    const timeout = new Promise<boolean>((resolve) => setTimeout(() => resolve(false), TEST_WAIT_MS));
    return (await Promise.race([shown, timeout])) ? "shown" : "not_received";
  } finally {
    navigator.serviceWorker.removeEventListener("message", onMessage);
  }
}

/** Once per tab and language: keeps the server's copy of this device right. */
export async function syncPush(locale: string): Promise<void> {
  if (sessionStorage.getItem(SYNC_KEY) === locale) return;
  const subscription = await currentSubscription();
  if (!subscription) return;
  const { error } = await register(subscription, locale);
  if (!error) sessionStorage.setItem(SYNC_KEY, locale);
}

export function isFocusNotifyOn(): boolean {
  try {
    return localStorage.getItem(FOCUS_KEY) !== "off";
  } catch {
    return true;
  }
}

export function setFocusNotify(on: boolean) {
  try {
    localStorage.setItem(FOCUS_KEY, on ? "on" : "off");
  } catch {}
}

/** The focus timer ended while the user is looking elsewhere. */
export async function notifyFocusEnd(title: string, body: string): Promise<void> {
  if (document.hasFocus() || !isFocusNotifyOn() || pushSupport() !== "ok" || Notification.permission !== "granted") return;
  const registration = await navigator.serviceWorker.getRegistration("/");
  await registration?.showNotification(title, { body, tag: "titroutine-focus", icon: "/icons/icon-192.png", data: { stay: true } });
}
