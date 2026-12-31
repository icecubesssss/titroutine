"use client";

import { useEffect } from "react";
import { useLocale } from "next-intl";
import { syncPush } from "@/lib/push_client";

/** Keeps the server's copy of this device's push subscription right. Shows nothing. */
export function PushSync() {
  const locale = useLocale();
  useEffect(() => {
    void syncPush(locale).catch(() => {});
  }, [locale]);
  return null;
}
