"use client";

import { useLocale, useTranslations } from "next-intl";
import { format, parseISO } from "date-fns";
import { enUS, vi, zhCN } from "date-fns/locale";
import { sosOptionId } from "@/lib/sos";

/** Display text shared by the SOS tabs: stored options, dates and numbers. */
export function useSosText() {
  const t = useTranslations("Sos");
  const locale = useLocale();

  return {
    /** Moods and reasons are stored in Vietnamese; unknown values are shown as they are. */
    option: (stored: string) => {
      const id = sosOptionId(stored);
      return id ? t(`options.${id}`) : stored;
    },
    /** Day and month of a YYYY-MM-DD date. */
    shortDate: (iso: string) => {
      const date = parseISO(iso);
      if (locale === "en") return format(date, "MMM d", { locale: enUS });
      if (locale === "zh") return format(date, "M月d日", { locale: zhCN });
      return format(date, "dd/MM", { locale: vi });
    },
    number: (value: number) => value.toLocaleString(locale),
  };
}
