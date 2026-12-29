"use client";

import React, { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { ArrowLeft, Check, Copy, Download, Shuffle, Sparkles, WandSparkles } from "lucide-react";
import { GuideButton } from "@/components/guide/GuideButton";
import { DesktopSidebar } from "@/components/home/DesktopSidebar";
import {
  CHIBI_DUO_POSES,
  CHIBI_EXPRESSIONS,
  CHIBI_HAIRS,
  CHIBI_HAIR_COLORS,
  CHIBI_HEAD_RATIOS,
  CHIBI_MODES,
  CHIBI_NOTE_MAX_LENGTH,
  CHIBI_OUTFITS,
  CHIBI_OUTPUTS,
  CHIBI_POSES,
  CHIBI_STYLES,
  DEFAULT_CHIBI_DESIGN,
  GALLERY_REPO_URL,
  buildChibiPrompt,
  getOutfit,
  getPose,
  outfitThumbUrl,
  parseChibiDesign,
  poseThumbUrl,
  type ChibiDesign,
} from "@/lib/chibi";

const STORAGE_KEY = "titroutine:chibiDesign";
const ERROR_CODES = ["unauthorized", "noKey", "quota", "noImage"];

function pick<T>(options: readonly T[]): T {
  return options[Math.floor(Math.random() * options.length)];
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="space-y-3 rounded-3xl border border-theme-border bg-white/85 p-5 shadow-sm">
      <h2 className="text-sm font-black text-theme-text">{title}</h2>
      {children}
    </section>
  );
}

function Chip({
  active,
  onClick,
  children,
}: {
  active: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      className={`inline-flex items-center gap-1.5 rounded-2xl border px-3 py-2 text-xs font-extrabold transition ${
        active
          ? "border-theme-accent bg-theme-accent text-white"
          : "border-theme-border bg-white text-theme-text/70 hover:bg-theme-accent-light"
      }`}
    >
      {children}
    </button>
  );
}

function HairPicker({
  hair,
  color,
  onHair,
  onColor,
}: {
  hair: ChibiDesign["hair"];
  color: ChibiDesign["hairColor"];
  onHair: (id: ChibiDesign["hair"]) => void;
  onColor: (id: ChibiDesign["hairColor"]) => void;
}) {
  const t = useTranslations("Chibi");
  return (
    <>
      <div className="flex flex-wrap gap-2">
        {CHIBI_HAIRS.map(({ id }) => (
          <Chip key={id} active={id === hair} onClick={() => onHair(id)}>
            {t(`hairs.${id}`)}
          </Chip>
        ))}
      </div>
      <div className="flex flex-wrap gap-2.5">
        {CHIBI_HAIR_COLORS.map(({ id, hex }) => (
          <button
            key={id}
            type="button"
            aria-pressed={id === color}
            aria-label={t(`hairColors.${id}`)}
            title={t(`hairColors.${id}`)}
            onClick={() => onColor(id)}
            style={{ backgroundColor: hex }}
            className={`h-9 w-9 rounded-full border-2 border-white shadow-sm ${
              id === color ? "ring-2 ring-theme-accent" : ""
            }`}
          />
        ))}
      </div>
    </>
  );
}

export function ChibiStudio() {
  const t = useTranslations("Chibi");
  const locale = useLocale();
  const router = useRouter();

  const [design, setDesign] = useState<ChibiDesign>(DEFAULT_CHIBI_DESIGN);
  const [image, setImage] = useState<string | null>(null);
  const [isGenerating, setIsGenerating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(STORAGE_KEY);
      if (saved) setDesign(parseChibiDesign(JSON.parse(saved)));
    } catch {}
  }, []);

  const apply = (next: ChibiDesign) => {
    setDesign(next);
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    } catch {}
  };
  const update = (patch: Partial<ChibiDesign>) => apply({ ...design, ...patch });

  const prompt = useMemo(() => buildChibiPrompt(design), [design]);
  const outfit = getOutfit(design.outfit);
  const isDuo = design.mode === "duo";
  const poseThumb = isDuo ? null : poseThumbUrl(getPose(design.pose));
  const poseLabel = isDuo ? t(`duoPoses.${design.duoPose}`) : t(`poses.${design.pose}`);
  const previewEmoji = isDuo
    ? `${outfit.emoji}${CHIBI_DUO_POSES.find((p) => p.id === design.duoPose)?.emoji}${getOutfit(design.partnerOutfit).emoji}`
    : `${outfit.emoji}${getPose(design.pose).emoji}`;
  const outfitThumb = outfitThumbUrl(outfit);

  const shuffle = () =>
    update({
      outfit: pick(CHIBI_OUTFITS).id,
      pose: pick(CHIBI_POSES).id,
      expression: pick(CHIBI_EXPRESSIONS).id,
      hair: pick(CHIBI_HAIRS).id,
      hairColor: pick(CHIBI_HAIR_COLORS).id,
      duoPose: pick(CHIBI_DUO_POSES).id,
      partnerOutfit: pick(CHIBI_OUTFITS).id,
      partnerHair: pick(CHIBI_HAIRS).id,
      partnerHairColor: pick(CHIBI_HAIR_COLORS).id,
    });

  const copyPrompt = async () => {
    try {
      await navigator.clipboard.writeText(prompt);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      setError(t("errors.copy"));
    }
  };

  const generate = async () => {
    setIsGenerating(true);
    setError(null);
    try {
      const res = await fetch("/api/chibi/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(design),
      });
      const body = (await res.json()) as { image?: string; error?: string };
      if (body.image) setImage(body.image);
      else {
        const code = ERROR_CODES.includes(body.error ?? "") ? body.error : "failed";
        setError(t(`errors.${code}`));
      }
    } catch {
      setError(t("errors.failed"));
    } finally {
      setIsGenerating(false);
    }
  };

  return (
    <div className="flex h-dvh w-full overflow-hidden bg-theme-bg text-theme-text">
      <DesktopSidebar
        activeTab="chibi"
        onHome={() => router.push(`/${locale}`)}
        onTasks={() => router.push(`/${locale}?tab=tasks`)}
        onMeditation={() => router.push(`/${locale}/meditation`)}
        onSos={() => router.push(`/${locale}/sos`)}
        onHealth={() => router.push(`/${locale}/health`)}
        onShop={() => router.push(`/${locale}?open=shop`)}
        onAnalytics={() => router.push(`/${locale}/analytics`)}
        onSettings={() => router.push(`/${locale}?open=settings`)}
        onNeighbor={() => router.push(`/${locale}?open=neighbor`)}
      />

      <main className="flex-1 overflow-y-auto px-4 py-5 md:px-8 md:py-7">
        <div className="mx-auto max-w-6xl space-y-5 pb-12">
          <header className="flex items-center justify-between gap-3">
            <div className="flex min-w-0 items-center gap-3">
              <button
                type="button"
                onClick={() => router.push(`/${locale}`)}
                aria-label={t("back")}
                className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl border border-theme-border bg-white/75 shadow-sm md:hidden"
              >
                <ArrowLeft className="h-5 w-5" />
              </button>
              <div>
                <h1 className="flex items-center gap-2 text-xl font-black tracking-tight md:text-2xl">
                  <WandSparkles className="h-6 w-6 text-theme-accent" />
                  {t("title")}
                </h1>
                <p className="text-xs font-semibold text-theme-text/55">{t("subtitle")}</p>
              </div>
            </div>
            <div className="flex shrink-0 items-center gap-1">
              <GuideButton id="chibi" auto />
            <button
              type="button"
              onClick={shuffle}
              className="inline-flex shrink-0 items-center gap-1.5 rounded-2xl border border-theme-border bg-white px-3.5 py-2.5 text-xs font-black shadow-sm hover:bg-theme-accent-light"
            >
              <Shuffle className="h-4 w-4" />
              {t("shuffle")}
            </button>
            </div>
          </header>

          <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-[minmax(0,1fr)_340px]">
            {/* Preview: first on mobile, sticky on the right on desktop */}
            <aside className="space-y-3 rounded-3xl border border-theme-border bg-white/85 p-5 shadow-sm lg:sticky lg:top-0 lg:order-2">
              <div
                className={`relative flex items-center justify-center overflow-hidden rounded-2xl border border-theme-border bg-[repeating-conic-gradient(#f3ede2_0_25%,#fff_0_50%)] bg-[length:20px_20px] ${
                  design.output === "sheet" ? "aspect-video" : "aspect-square"
                }`}
              >
                {image ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={image} alt={t("resultAlt")} className="h-full w-full object-contain" />
                ) : (
                  <div className="flex flex-col items-center gap-2 rounded-2xl bg-white/90 px-5 py-4 text-center">
                    <span className="text-4xl">
                      {previewEmoji}
                    </span>
                    <span className="text-xs font-bold text-theme-text/60">{t("emptyPreview")}</span>
                  </div>
                )}
                {isGenerating && (
                  <div
                    role="status"
                    className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-white/85"
                  >
                    <Sparkles className="h-7 w-7 animate-pulse text-theme-accent" />
                    <span className="text-xs font-extrabold">{t("generating")}</span>
                  </div>
                )}
              </div>

              <p className="text-xs font-bold text-theme-text/65">
                {t(`outfits.${design.outfit}`)}
                {isDuo && ` + ${t(`outfits.${design.partnerOutfit}`)}`} · {poseLabel} ·{" "}
                {t(`expressions.${design.expression}`)}
              </p>

              {error && (
                <p
                  role="alert"
                  className="rounded-2xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-bold text-rose-800"
                >
                  {error}
                </p>
              )}

              <button
                type="button"
                disabled={isGenerating}
                onClick={generate}
                className="inline-flex w-full items-center justify-center gap-2 rounded-2xl bg-theme-accent py-3 text-sm font-black text-white shadow-sm transition hover:opacity-95 disabled:opacity-60"
              >
                <Sparkles className="h-4 w-4" />
                {image ? t("regenerate") : t("generate")}
              </button>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={copyPrompt}
                  className="inline-flex items-center justify-center gap-1.5 rounded-2xl border border-theme-border bg-white py-2.5 text-xs font-extrabold hover:bg-theme-accent-light"
                >
                  {copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
                  {copied ? t("copied") : t("copyPrompt")}
                </button>
                <a
                  href={image ?? undefined}
                  download={`chibi-${design.outfit}-${isDuo ? `${design.partnerOutfit}-${design.duoPose}` : design.pose}.png`}
                  aria-disabled={!image}
                  className={`inline-flex items-center justify-center gap-1.5 rounded-2xl border border-theme-border bg-white py-2.5 text-xs font-extrabold ${
                    image ? "hover:bg-theme-accent-light" : "pointer-events-none opacity-45"
                  }`}
                >
                  <Download className="h-4 w-4" />
                  {t("download")}
                </a>
              </div>
              <p className="text-[11px] font-semibold text-theme-text/50">{t("costHint")}</p>
            </aside>

            <div className="min-w-0 space-y-5 lg:order-1">
              <div className="flex flex-wrap gap-2">
                {CHIBI_MODES.map((mode) => (
                  <Chip key={mode} active={mode === design.mode} onClick={() => update({ mode })}>
                    {t(`modes.${mode}`)}
                  </Chip>
                ))}
              </div>

              <Section title={t("sections.outfit")}>
                <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 xl:grid-cols-4">
                  {CHIBI_OUTFITS.map((option) => {
                    const thumb = outfitThumbUrl(option);
                    const active = option.id === design.outfit;
                    return (
                      <button
                        key={option.id}
                        type="button"
                        aria-pressed={active}
                        onClick={() => update({ outfit: option.id })}
                        className={`overflow-hidden rounded-2xl border-2 bg-white text-left transition ${
                          active
                            ? "border-theme-accent"
                            : "border-theme-card-border hover:border-theme-accent/40"
                        }`}
                      >
                        <div className="flex aspect-[3/2] items-center justify-center bg-theme-accent-light text-4xl">
                          {thumb ? (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img
                              src={thumb}
                              alt=""
                              loading="lazy"
                              referrerPolicy="no-referrer"
                              className="h-full w-full object-cover"
                            />
                          ) : (
                            option.emoji
                          )}
                        </div>
                        <span className="block px-2.5 py-2 text-xs font-extrabold">
                          {t(`outfits.${option.id}`)}
                        </span>
                      </button>
                    );
                  })}
                </div>
                {outfitThumb && (
                  <p className="text-[11px] font-semibold text-theme-text/50">{t("referenceHint")}</p>
                )}
              </Section>

              {isDuo && (
                <Section title={t("sections.partner")}>
                  <div className="flex flex-wrap gap-2">
                    {CHIBI_OUTFITS.map(({ id, emoji }) => (
                      <Chip
                        key={id}
                        active={id === design.partnerOutfit}
                        onClick={() => update({ partnerOutfit: id })}
                      >
                        <span>{emoji}</span>
                        {t(`outfits.${id}`)}
                      </Chip>
                    ))}
                  </div>
                  <HairPicker
                    hair={design.partnerHair}
                    color={design.partnerHairColor}
                    onHair={(partnerHair) => update({ partnerHair })}
                    onColor={(partnerHairColor) => update({ partnerHairColor })}
                  />
                </Section>
              )}

              <Section title={t("sections.pose")}>
                <div className="flex flex-wrap gap-2">
                  {isDuo
                    ? CHIBI_DUO_POSES.map(({ id, emoji }) => (
                        <Chip
                          key={id}
                          active={id === design.duoPose}
                          onClick={() => update({ duoPose: id })}
                        >
                          <span>{emoji}</span>
                          {t(`duoPoses.${id}`)}
                        </Chip>
                      ))
                    : CHIBI_POSES.map(({ id, emoji }) => (
                        <Chip
                          key={id}
                          active={id === design.pose}
                          onClick={() => update({ pose: id })}
                        >
                          <span>{emoji}</span>
                          {t(`poses.${id}`)}
                        </Chip>
                      ))}
                </div>
                {poseThumb && (
                  <div className="flex items-center gap-3">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={poseThumb}
                      alt=""
                      referrerPolicy="no-referrer"
                      className="h-24 w-[72px] rounded-xl border border-theme-border bg-white object-contain"
                    />
                    <p className="text-[11px] font-semibold text-theme-text/50">
                      {t("poseReferenceHint")}
                    </p>
                  </div>
                )}
              </Section>

              <Section title={t("sections.face")}>
                <div className="flex flex-wrap gap-2">
                  {CHIBI_EXPRESSIONS.map(({ id, emoji }) => (
                    <Chip
                      key={id}
                      active={id === design.expression}
                      onClick={() => update({ expression: id })}
                    >
                      <span>{emoji}</span>
                      {t(`expressions.${id}`)}
                    </Chip>
                  ))}
                </div>
                <HairPicker
                  hair={design.hair}
                  color={design.hairColor}
                  onHair={(hair) => update({ hair })}
                  onColor={(hairColor) => update({ hairColor })}
                />
              </Section>

              <Section title={t("sections.style")}>
                <div className="flex flex-wrap gap-2">
                  {CHIBI_STYLES.map(({ id, emoji }) => (
                    <Chip key={id} active={id === design.style} onClick={() => update({ style: id })}>
                      <span>{emoji}</span>
                      {t(`styles.${id}`)}
                    </Chip>
                  ))}
                </div>
                <div className="flex flex-wrap gap-2">
                  {CHIBI_HEAD_RATIOS.map((ratio) => (
                    <Chip
                      key={ratio}
                      active={ratio === design.headRatio}
                      onClick={() => update({ headRatio: ratio })}
                    >
                      {t("headRatio", { ratio })}
                    </Chip>
                  ))}
                </div>
                <div className="flex flex-wrap gap-2">
                  {CHIBI_OUTPUTS.map((output) => (
                    <Chip
                      key={output}
                      active={output === design.output}
                      onClick={() => update({ output })}
                    >
                      {t(`outputs.${output}`)}
                    </Chip>
                  ))}
                </div>
                <label className="block text-xs font-bold text-theme-text/65">
                  {t("noteLabel")}
                  <textarea
                    rows={2}
                    maxLength={CHIBI_NOTE_MAX_LENGTH}
                    value={design.note}
                    onChange={(e) => update({ note: e.target.value })}
                    placeholder={t("notePlaceholder")}
                    className="mt-1.5 w-full resize-none rounded-2xl border border-theme-border bg-white px-3.5 py-2.5 text-sm font-semibold text-theme-text outline-none focus:border-theme-accent"
                  />
                </label>
              </Section>

              <p className="px-1 text-[11px] font-semibold text-theme-text/50">
                {t("credit")}{" "}
                <a
                  href={GALLERY_REPO_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="underline"
                >
                  AI Pose Gallery
                </a>{" "}
                (MIT © Anhao; mannequin © ギア)
              </p>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}
