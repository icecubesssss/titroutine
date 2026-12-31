import { useTranslations } from "next-intl";
import { TitHead } from "@/components/ui/TitHead";

// Shown while a server page under [locale] streams in (first load, analytics).
// Date navigation on the home page runs inside a transition, so it keeps the
// old UI instead of flashing this.
export default function Loading() {
  const t = useTranslations("System");

  return (
    <main className="flex h-dvh flex-col items-center justify-center gap-4 bg-earth-bg text-earth-text">
      <TitHead size={88} className="animate-bounce" />
      <p className="text-sm font-bold text-theme-text/65" role="status">{t("loading")}</p>
    </main>
  );
}
