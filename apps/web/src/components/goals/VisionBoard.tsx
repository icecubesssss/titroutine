"use client";

import React, { useCallback, useEffect, useId, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useTranslations } from "next-intl";
import {
  DndContext,
  MouseSensor,
  TouchSensor,
  closestCenter,
  useSensor,
  useSensors,
  type DragEndEvent,
} from "@dnd-kit/core";
import { SortableContext, arrayMove, rectSortingStrategy, useSortable } from "@dnd-kit/sortable";
import {
  Check,
  ChevronLeft,
  ChevronRight,
  ImagePlus,
  Loader2,
  Pencil,
  Sparkles,
  Target,
  Trash2,
  X,
} from "lucide-react";
import {
  GOAL_AREAS,
  GOAL_AREA_IDS,
  MAX_VISION_IMAGES,
  type GoalArea,
  type VisionBoardData,
  type VisionImage,
} from "@/lib/goals";
import {
  addVisionImageAction,
  deleteVisionImageAction,
  reorderVisionImagesAction,
  saveVisionBoardAction,
  updateVisionImageAction,
} from "@/app/[locale]/actions";
import { VisionUploadError, uploadVisionImage } from "@/lib/vision_upload";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { DuoButton } from "@/components/ui/DuoButton";
import { ModalShell } from "@/components/ui/ModalShell";
import { showToast } from "@/components/ui/Toaster";

/** A lost connection rejects the call: turn it into an ordinary error so nothing stays stuck. */
const settle = (call: Promise<{ error?: string }>): Promise<{ error?: string }> =>
  call.catch(() => ({ error: "network" }));

interface VisionBoardProps {
  board: VisionBoardData;
  ownerId: string;
  ownerName: string;
  isOwner: boolean;
  onChanged: () => void;
  onCreateGoal: (preset: { area: GoalArea | null; title: string }) => void;
}

interface SortablePhotoTileProps {
  image: VisionImage;
  src: string;
  isFirst: boolean;
  isOwner: boolean;
  ariaLabel: string;
  alt: string;
  onOpen: (id: string) => void;
  onImageError: (image: VisionImage) => void;
}

function SortablePhotoTile({
  image,
  src,
  isFirst,
  isOwner,
  ariaLabel,
  alt,
  onOpen,
  onImageError,
}: SortablePhotoTileProps) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: image.id,
    disabled: !isOwner,
  });

  const style: React.CSSProperties = {
    // Translate avoids stretching 1x1 tiles when crossing the 2x2 hero slot.
    transform: transform ? `translate3d(${Math.round(transform.x)}px, ${Math.round(transform.y)}px, 0)` : undefined,
    transition,
  };

  return (
    <div
      ref={setNodeRef}
      style={style}
      className={`${isFirst ? "col-span-2 row-span-2" : ""} aspect-square ${isDragging ? "z-10 opacity-75" : ""}`}
    >
      <button
        type="button"
        onClick={() => onOpen(image.id)}
        aria-label={ariaLabel}
        {...(isOwner ? attributes : {})}
        {...(isOwner ? listeners : {})}
        className={`group relative block h-full w-full select-none [-webkit-touch-callout:none] min-h-[44px] min-w-[44px] overflow-hidden rounded-2xl bg-earth-bg text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-theme-accent focus-visible:ring-offset-2 ${
          isDragging ? "ring-2 ring-theme-accent shadow-lg" : ""
        }`}
      >
        <img
          src={src}
          alt={alt}
          loading="lazy"
          draggable={false}
          onError={() => onImageError(image)}
          className="h-full w-full object-cover motion-safe:transition-transform motion-safe:duration-300 motion-reduce:transition-none group-hover:motion-safe:scale-[1.02]"
        />
        {image.area && (
          <span
            aria-hidden="true"
            className="pointer-events-none absolute left-2 top-2 inline-flex h-7 w-7 items-center justify-center rounded-full border border-theme-card-border bg-theme-card-bg text-sm shadow-sm"
          >
            {GOAL_AREAS[image.area]}
          </span>
        )}
        {image.caption && (
          <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-stone-950/80 via-stone-950/40 to-transparent px-3 pb-2.5 pt-8">
            <p className="line-clamp-2 text-xs font-semibold leading-snug text-white">
              {image.caption}
            </p>
          </div>
        )}
      </button>
    </div>
  );
}

export function VisionBoard({
  board,
  ownerId,
  ownerName,
  isOwner,
  onChanged,
  onCreateGoal,
}: VisionBoardProps) {
  const t = useTranslations("VisionBoard");
  const tAreas = useTranslations("GoalAreas");
  const dndId = useId();
  const captionInputId = useId();
  const areaSelectId = useId();

  const fileInputRef = useRef<HTMLInputElement>(null);
  const prevYearRef = useRef(board.year);

  const [images, setImages] = useState<VisionImage[]>(board.images);
  const [cachedUrls, setCachedUrls] = useState<Record<string, string>>({});
  const retriedIds = useRef(new Set<string>());

  const [optimisticTheme, setOptimisticTheme] = useState<string | null>(board.theme);
  const [isEditingTheme, setIsEditingTheme] = useState(false);
  const [themeDraft, setThemeDraft] = useState(board.theme ?? "");
  const [isSavingTheme, setIsSavingTheme] = useState(false);

  const [optimisticLetter, setOptimisticLetter] = useState<string | null>(board.letter);
  const [isEditingLetter, setIsEditingLetter] = useState(false);
  const [letterDraft, setLetterDraft] = useState(board.letter ?? "");
  const [isSavingLetter, setIsSavingLetter] = useState(false);

  const [uploadProgress, setUploadProgress] = useState<{ done: number; total: number } | null>(null);

  const [selectedImageId, setSelectedImageId] = useState<string | null>(null);
  const [captionDraft, setCaptionDraft] = useState("");
  const [areaDraft, setAreaDraft] = useState<GoalArea | null>(null);
  const [isSavingPhoto, setIsSavingPhoto] = useState(false);
  const [isReordering, setIsReordering] = useState(false);
  const [pendingDeleteId, setPendingDeleteId] = useState<string | null>(null);

  useEffect(() => {
    setImages(board.images);
  }, [board.images]);

  useEffect(() => {
    setOptimisticTheme(board.theme);
  }, [board.theme]);

  useEffect(() => {
    setOptimisticLetter(board.letter);
  }, [board.letter]);

  useEffect(() => {
    if (prevYearRef.current !== board.year) {
      prevYearRef.current = board.year;
      setIsEditingTheme(false);
      setIsEditingLetter(false);
      setSelectedImageId(null);
      setPendingDeleteId(null);
      setThemeDraft(board.theme ?? "");
      setLetterDraft(board.letter ?? "");
    }
  }, [board.year, board.theme, board.letter]);

  // Keep the first signed URL per image id so refreshes do not re-download cached photos.
  useEffect(() => {
    setCachedUrls((prev) => {
      let changed = false;
      const next: Record<string, string> = { ...prev };
      const activeIds = new Set(board.images.map((img) => img.id));
      for (const id of Object.keys(next)) {
        if (!activeIds.has(id)) {
          delete next[id];
          changed = true;
        }
      }
      for (const img of board.images) {
        if (!(img.id in next)) {
          next[img.id] = img.url;
          changed = true;
        }
      }
      return changed ? next : prev;
    });
  }, [board.images]);

  const getImageUrl = useCallback(
    (img: VisionImage) => cachedUrls[img.id] ?? img.url,
    [cachedUrls]
  );

  const handleImageError = useCallback((img: VisionImage) => {
    if (retriedIds.current.has(img.id)) return;
    retriedIds.current.add(img.id);
    setCachedUrls((urls) => (urls[img.id] === img.url ? urls : { ...urls, [img.id]: img.url }));
  }, []);

  const formatActionError = useCallback(
    (err: string) => {
      if (err === "board_full") return t("errorBoardFull", { max: MAX_VISION_IMAGES });
      if (err === "unauthorized") return t("errorUnauthorized");
      return t("errorGeneric");
    },
    [t]
  );

  const selectedIndex = useMemo(
    () => (selectedImageId ? images.findIndex((img) => img.id === selectedImageId) : -1),
    [images, selectedImageId]
  );
  const selectedImage = selectedIndex >= 0 ? images[selectedIndex] : null;

  const openPhotoModal = useCallback(
    (id: string) => {
      const target = images.find((img) => img.id === id);
      if (!target) return;
      setSelectedImageId(id);
      setCaptionDraft(target.caption ?? "");
      setAreaDraft(target.area);
    },
    [images]
  );

  const closePhotoModal = useCallback(() => {
    setSelectedImageId(null);
    setPendingDeleteId(null);
  }, []);

  const sensors = useSensors(
    // Not PointerSensor: it would also catch touches and turn scrolling into a drag.
    useSensor(MouseSensor, { activationConstraint: { distance: 8 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 250, tolerance: 8 } })
  );

  const spaceLeft = Math.max(0, MAX_VISION_IMAGES - images.length);
  const isFull = spaceLeft === 0;
  const isUploading = uploadProgress !== null;

  const triggerFilePicker = () => {
    if (!isOwner || isFull || isUploading) return;
    fileInputRef.current?.click();
  };

  const handleFilesSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const fileList = e.target.files;
    const files = fileList ? Array.from(fileList).slice(0, spaceLeft) : [];
    e.target.value = "";
    if (!isOwner || files.length === 0) return;

    setUploadProgress({ done: 0, total: files.length });
    let uploadedAny = false;

    try {
      for (let i = 0; i < files.length; i++) {
        const file = files[i];
        try {
          const { path } = await uploadVisionImage(file, ownerId);
          const res = await addVisionImageAction({ year: board.year, path });
          if (res.error) {
            showToast({
              message: res.error === "board_full" ? formatActionError(res.error) : t("uploadFailed", { name: file.name }),
              tone: "error",
            });
          } else {
            uploadedAny = true;
          }
        } catch (err) {
          if (err instanceof VisionUploadError && err.code === "unreadable") {
            showToast({ message: t("uploadUnreadable", { name: err.fileName }), tone: "error" });
          } else {
            showToast({ message: t("uploadFailed", { name: file.name }), tone: "error" });
          }
        }
        setUploadProgress({ done: i + 1, total: files.length });
      }
    } finally {
      setUploadProgress(null);
      if (uploadedAny) onChanged();
    }
  };

  const startEditingTheme = () => {
    if (!isOwner) return;
    setThemeDraft(optimisticTheme ?? "");
    setIsEditingTheme(true);
  };

  const cancelEditingTheme = () => {
    setThemeDraft(optimisticTheme ?? "");
    setIsEditingTheme(false);
  };

  const commitTheme = async () => {
    if (!isOwner || isSavingTheme) return;
    const prevTheme = optimisticTheme;
    const normalized = themeDraft.trim().slice(0, 120) || null;
    setOptimisticTheme(normalized);
    setIsEditingTheme(false);
    if (normalized === prevTheme) return;

    setIsSavingTheme(true);
    const res = await settle(saveVisionBoardAction({ year: board.year, theme: themeDraft }));
    setIsSavingTheme(false);

    if (res.error) {
      setOptimisticTheme(prevTheme);
      showToast({ message: formatActionError(res.error), tone: "error" });
      return;
    }
    onChanged();
  };

  const startEditingLetter = () => {
    if (!isOwner) return;
    setLetterDraft(optimisticLetter ?? "");
    setIsEditingLetter(true);
  };

  const cancelEditingLetter = () => {
    setLetterDraft(optimisticLetter ?? "");
    setIsEditingLetter(false);
  };

  const commitLetter = async () => {
    if (!isOwner || isSavingLetter) return;
    const prevLetter = optimisticLetter;
    const normalized = letterDraft.trim().slice(0, 5000) || null;
    setOptimisticLetter(normalized);
    setIsEditingLetter(false);
    if (normalized === prevLetter) return;

    setIsSavingLetter(true);
    const res = await settle(saveVisionBoardAction({ year: board.year, letter: letterDraft }));
    setIsSavingLetter(false);

    if (res.error) {
      setOptimisticLetter(prevLetter);
      setIsEditingLetter(true);
      showToast({ message: formatActionError(res.error), tone: "error" });
      return;
    }
    onChanged();
  };

  const applyReorder = async (nextImages: VisionImage[]) => {
    const prevImages = images;
    setImages(nextImages);
    setIsReordering(true);
    const res = await settle(reorderVisionImagesAction(nextImages.map((img) => img.id)));
    setIsReordering(false);

    if (res.error) {
      setImages(prevImages);
      showToast({ message: formatActionError(res.error), tone: "error" });
      return;
    }
    onChanged();
  };

  const handleDragEnd = (event: DragEndEvent) => {
    const { active, over } = event;
    if (!isOwner || !over || active.id === over.id) return;
    const oldIndex = images.findIndex((img) => img.id === String(active.id));
    const newIndex = images.findIndex((img) => img.id === String(over.id));
    if (oldIndex === -1 || newIndex === -1) return;
    void applyReorder(arrayMove(images, oldIndex, newIndex));
  };

  const moveSelected = (delta: -1 | 1) => {
    if (!isOwner || isReordering || selectedIndex < 0) return;
    const targetIndex = selectedIndex + delta;
    if (targetIndex < 0 || targetIndex >= images.length) return;
    void applyReorder(arrayMove(images, selectedIndex, targetIndex));
  };

  const handleSavePhoto = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isOwner || !selectedImage || isSavingPhoto) return;

    const prevImages = images;
    const nextCaption = captionDraft.trim().slice(0, 140) || null;
    const nextArea = areaDraft;

    setImages((current) =>
      current.map((img) =>
        img.id === selectedImage.id ? { ...img, caption: nextCaption, area: nextArea } : img
      )
    );
    setIsSavingPhoto(true);
    const res = await settle(updateVisionImageAction({
      id: selectedImage.id,
      caption: captionDraft,
      area: nextArea,
    }));
    setIsSavingPhoto(false);

    if (res.error) {
      setImages(prevImages);
      showToast({ message: formatActionError(res.error), tone: "error" });
      return;
    }
    closePhotoModal();
    onChanged();
  };

  const handleCreateGoalFromPhoto = () => {
    if (!isOwner || !selectedImage) return;
    const title = captionDraft.trim();
    const area = areaDraft;
    closePhotoModal();
    onCreateGoal({ area, title });
  };

  const handleConfirmDelete = async () => {
    if (!isOwner || !pendingDeleteId) return;
    const targetId = pendingDeleteId;
    const prevImages = images;
    setImages((current) => current.filter((img) => img.id !== targetId));
    closePhotoModal();

    const res = await settle(deleteVisionImageAction(targetId));
    if (res.error) {
      setImages(prevImages);
      showToast({ message: formatActionError(res.error), tone: "error" });
      return;
    }
    onChanged();
  };

  const showLetterSection = isOwner || Boolean(optimisticLetter);

  return (
    <section
      aria-label={t("sectionLabel", { year: board.year })}
      className="rounded-3xl border border-theme-card-border bg-theme-card-bg p-4 text-theme-text shadow-sm md:p-6"
    >
      <input
        ref={fileInputRef}
        type="file"
        multiple
        accept="image/*"
        aria-hidden="true"
        tabIndex={-1}
        onChange={handleFilesSelected}
        className="sr-only"
      />

      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <p className="text-xs font-bold uppercase tracking-wider opacity-80">
            {t("titleWithYear", { year: board.year })}
          </p>

          {isEditingTheme ? (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void commitTheme();
              }}
              className="mt-1.5 flex items-center gap-2"
            >
              <input
                type="text"
                autoFocus
                maxLength={120}
                value={themeDraft}
                onChange={(e) => setThemeDraft(e.target.value)}
                onKeyDown={(e) => {
                  if (e.nativeEvent.isComposing) return;
                  if (e.key === "Escape") {
                    e.preventDefault();
                    cancelEditingTheme();
                  }
                }}
                aria-label={t("themeInputAria")}
                placeholder={t("themePlaceholder")}
                className="min-h-[44px] w-full min-w-0 flex-1 rounded-2xl border-2 border-theme-accent bg-theme-bg px-3 py-2 text-lg font-black text-theme-text focus:outline-none md:text-xl"
              />
              <button
                type="submit"
                disabled={isSavingTheme}
                aria-label={t("save")}
                className="inline-flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center rounded-2xl bg-theme-accent text-white hover:brightness-110 disabled:opacity-50"
              >
                <Check className="h-5 w-5" aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={cancelEditingTheme}
                disabled={isSavingTheme}
                aria-label={t("cancel")}
                className="inline-flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center rounded-2xl border border-theme-card-border bg-earth-bg text-theme-text hover:bg-theme-accent-light disabled:opacity-50"
              >
                <X className="h-5 w-5" aria-hidden="true" />
              </button>
            </form>
          ) : isOwner ? (
            <button
              type="button"
              onClick={startEditingTheme}
              aria-label={
                optimisticTheme ? `${t("editThemeAria")}: ${optimisticTheme}` : t("editThemeAria")
              }
              className="group mt-1 inline-flex min-h-[44px] max-w-full items-center gap-2 rounded-2xl px-1 py-1 text-left hover:bg-theme-accent-light focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-theme-accent"
            >
              <span
                className={`break-words text-2xl font-black tracking-tight md:text-3xl ${
                  optimisticTheme ? "text-theme-text" : "opacity-60"
                }`}
              >
                {optimisticTheme || t("themePlaceholder")}
              </span>
              <Pencil
                className="h-4 w-4 shrink-0 opacity-60 motion-safe:transition-opacity motion-reduce:transition-none group-hover:opacity-100"
                aria-hidden="true"
              />
            </button>
          ) : optimisticTheme ? (
            <h2 className="mt-1 break-words text-2xl font-black tracking-tight text-theme-text md:text-3xl">
              {optimisticTheme}
            </h2>
          ) : null}
        </div>

        <div className="flex shrink-0 items-center gap-2">
          <span className="inline-flex min-h-[44px] items-center rounded-2xl bg-earth-bg px-3 text-xs font-bold tabular-nums opacity-80">
            {t("counter", { count: images.length, max: MAX_VISION_IMAGES })}
          </span>

          {isOwner && images.length > 0 && (
            <DuoButton
              type="button"
              size="sm"
              onClick={triggerFilePicker}
              disabled={isFull || isUploading}
              aria-label={
                isUploading
                  ? t("uploadingAria", { done: uploadProgress.done, total: uploadProgress.total })
                  : isFull
                    ? t("addPhotosFull", { max: MAX_VISION_IMAGES })
                    : t("addPhotos")
              }
              className="min-h-[44px] gap-1.5 px-4 normal-case tracking-normal"
            >
              {isUploading ? (
                <>
                  <Loader2 className="h-4 w-4 motion-safe:animate-spin" aria-hidden="true" />
                  <span className="tabular-nums">
                    {t("uploadingProgress", { done: uploadProgress.done, total: uploadProgress.total })}
                  </span>
                </>
              ) : (
                <>
                  <ImagePlus className="h-4 w-4" aria-hidden="true" />
                  <span>{t("addPhotos")}</span>
                </>
              )}
            </DuoButton>
          )}
        </div>
      </div>

      {/* Photo Mosaic or Empty State */}
      <div className="mt-4">
        {images.length === 0 ? (
          isOwner ? (
            <div className="rounded-2xl border-2 border-dashed border-theme-card-border bg-earth-bg px-5 py-8 text-center">
              <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-theme-accent-light text-theme-accent">
                <Sparkles className="h-6 w-6" aria-hidden="true" />
              </div>
              <h3 className="mt-3 text-base font-black text-theme-text">{t("emptyOwnerTitle")}</h3>
              <p className="mx-auto mt-1 max-w-sm text-sm leading-relaxed opacity-80">
                {t("emptyOwnerBody")}
              </p>
              <div className="mt-5 flex justify-center">
                <DuoButton
                  type="button"
                  size="sm"
                  onClick={triggerFilePicker}
                  disabled={isUploading}
                  className="min-h-[44px] gap-2 normal-case tracking-normal"
                >
                  {isUploading ? (
                    <>
                      <Loader2 className="h-4 w-4 motion-safe:animate-spin" aria-hidden="true" />
                      <span className="tabular-nums">
                        {t("uploadingProgress", {
                          done: uploadProgress.done,
                          total: uploadProgress.total,
                        })}
                      </span>
                    </>
                  ) : (
                    <>
                      <ImagePlus className="h-4 w-4" aria-hidden="true" />
                      <span>{t("addPhotos")}</span>
                    </>
                  )}
                </DuoButton>
              </div>
            </div>
          ) : (
            <p className="rounded-2xl bg-earth-bg px-4 py-6 text-center text-sm opacity-80">
              {t("emptyVisitor", { name: ownerName })}
            </p>
          )
        ) : (
          <DndContext
            id={dndId}
            sensors={sensors}
            collisionDetection={closestCenter}
            onDragEnd={handleDragEnd}
          >
            <SortableContext items={images.map((img) => img.id)} strategy={rectSortingStrategy}>
              <div className="grid grid-cols-2 gap-2.5 md:grid-cols-4 md:gap-3">
                {images.map((img, index) => (
                  <SortablePhotoTile
                    key={img.id}
                    image={img}
                    src={getImageUrl(img)}
                    isFirst={index === 0}
                    isOwner={isOwner}
                    ariaLabel={
                      img.caption
                        ? t("openPhotoWithCaptionAria", { caption: img.caption })
                        : t("openPhotoAria")
                    }
                    alt={img.caption || t("photoAlt")}
                    onOpen={openPhotoModal}
                    onImageError={handleImageError}
                  />
                ))}
              </div>
            </SortableContext>
          </DndContext>
        )}
      </div>

      {/* End-of-year letter */}
      {showLetterSection && (
        <div className="mt-5 rounded-2xl border border-amber-200 bg-amber-50/70 p-4 text-stone-800 md:p-5">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm font-black text-stone-800">{t("letterTitle")}</h3>
            {isOwner && !isEditingLetter && (
              <button
                type="button"
                onClick={startEditingLetter}
                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl px-3 text-xs font-bold text-amber-900 hover:bg-amber-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-600"
              >
                <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{optimisticLetter ? t("editLetter") : t("writeLetter")}</span>
              </button>
            )}
          </div>

          {isEditingLetter ? (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void commitLetter();
              }}
              className="mt-2 space-y-3"
            >
              <textarea
                rows={5}
                maxLength={5000}
                value={letterDraft}
                onChange={(e) => setLetterDraft(e.target.value)}
                onKeyDown={(e) => {
                  if (e.nativeEvent.isComposing) return;
                  if (e.key === "Escape") {
                    e.preventDefault();
                    cancelEditingLetter();
                  }
                }}
                aria-label={t("letterInputAria")}
                placeholder={t("letterPlaceholder")}
                className="w-full rounded-2xl border border-amber-300 bg-white px-3.5 py-2.5 text-sm leading-relaxed text-stone-800 placeholder:text-stone-500 focus:border-amber-500 focus:outline-none"
              />
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-medium tabular-nums text-stone-600">
                  {t("letterCharCount", { count: letterDraft.length })}
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={cancelEditingLetter}
                    disabled={isSavingLetter}
                    className="min-h-[44px] rounded-2xl border border-amber-200 bg-white px-4 text-sm font-bold text-stone-700 hover:bg-amber-100 disabled:opacity-50"
                  >
                    {t("cancel")}
                  </button>
                  <DuoButton
                    type="submit"
                    size="sm"
                    disabled={isSavingLetter}
                    className="min-h-[44px] normal-case tracking-normal"
                  >
                    {t("save")}
                  </DuoButton>
                </div>
              </div>
            </form>
          ) : optimisticLetter ? (
            <p className="mt-2 whitespace-pre-wrap break-words text-sm leading-relaxed text-stone-800">
              {optimisticLetter}
            </p>
          ) : (
            <p className="mt-1 text-sm leading-relaxed text-stone-600">{t("letterEmptyOwner")}</p>
          )}
        </div>
      )}

      {/* Photo detail modal */}
      {selectedImage &&
        typeof document !== "undefined" &&
        createPortal(
          <ModalShell
            label={t("photoModalLabel")}
            onClose={closePhotoModal}
            onClick={(e) => {
              if (e.target === e.currentTarget) closePhotoModal();
            }}
            className="fixed inset-0 z-50 flex items-end justify-center bg-stone-950/70 p-0 md:items-center md:p-4"
          >
            <div className="max-h-[92dvh] w-full max-w-2xl overflow-y-auto rounded-t-3xl bg-theme-card-bg p-4 pb-[max(1rem,env(safe-area-inset-bottom))] text-theme-text shadow-2xl md:rounded-3xl md:p-6">
              <div className="flex items-center justify-end">
                <button
                  type="button"
                  onClick={closePhotoModal}
                  aria-label={t("closeModal")}
                  className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-2xl hover:bg-theme-accent-light focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-theme-accent"
                >
                  <X className="h-5 w-5" aria-hidden="true" />
                </button>
              </div>

              <div className="mt-1 flex max-h-[52vh] w-full items-center justify-center overflow-hidden rounded-2xl bg-stone-950">
                <img
                  src={getImageUrl(selectedImage)}
                  alt={selectedImage.caption || t("photoAlt")}
                  onError={() => handleImageError(selectedImage)}
                  className="max-h-[52vh] w-full object-contain"
                />
              </div>

              {isOwner ? (
                <form onSubmit={handleSavePhoto} className="mt-4 space-y-4">
                  <div>
                    <label
                      htmlFor={captionInputId}
                      className="block text-xs font-bold uppercase tracking-wider opacity-80"
                    >
                      {t("captionLabel")}
                    </label>
                    <input
                      id={captionInputId}
                      type="text"
                      maxLength={140}
                      value={captionDraft}
                      onChange={(e) => setCaptionDraft(e.target.value)}
                      placeholder={t("captionPlaceholder")}
                      className="mt-1.5 min-h-[44px] w-full rounded-2xl border border-theme-card-border bg-theme-bg px-3.5 py-2 text-sm text-theme-text placeholder:opacity-60 focus:border-theme-accent focus:outline-none"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor={areaSelectId}
                      className="block text-xs font-bold uppercase tracking-wider opacity-80"
                    >
                      {t("areaLabel")}
                    </label>
                    <select
                      id={areaSelectId}
                      value={areaDraft ?? ""}
                      onChange={(e) =>
                        setAreaDraft(e.target.value ? (e.target.value as GoalArea) : null)
                      }
                      className="mt-1.5 min-h-[44px] w-full rounded-2xl border border-theme-card-border bg-theme-bg px-3.5 py-2 text-sm text-theme-text focus:border-theme-accent focus:outline-none"
                    >
                      <option value="">{t("noArea")}</option>
                      {GOAL_AREA_IDS.map((areaId) => (
                        <option key={areaId} value={areaId}>
                          {GOAL_AREAS[areaId]} {tAreas(areaId)}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="flex flex-col gap-2.5 pt-1 sm:flex-row sm:flex-wrap sm:items-center">
                    <DuoButton
                      type="submit"
                      size="sm"
                      disabled={isSavingPhoto}
                      className="min-h-[44px] normal-case tracking-normal sm:flex-1"
                    >
                      {t("save")}
                    </DuoButton>

                    <DuoButton
                      type="button"
                      variant="secondary"
                      size="sm"
                      onClick={handleCreateGoalFromPhoto}
                      className="min-h-[44px] gap-1.5 normal-case tracking-normal sm:flex-1"
                    >
                      <Target className="h-4 w-4 shrink-0" aria-hidden="true" />
                      <span>{t("createGoalFromPhoto")}</span>
                    </DuoButton>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 border-t border-theme-card-border pt-3">
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => moveSelected(-1)}
                        disabled={selectedIndex <= 0 || isReordering}
                        aria-label={t("moveEarlier")}
                        className="inline-flex min-h-[44px] items-center gap-1 rounded-2xl border border-theme-card-border bg-earth-bg px-3 text-xs font-bold text-theme-text hover:bg-theme-accent-light disabled:cursor-not-allowed disabled:opacity-40"
                      >
                        <ChevronLeft className="h-4 w-4" aria-hidden="true" />
                        <span>{t("moveEarlier")}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => moveSelected(1)}
                        disabled={selectedIndex >= images.length - 1 || isReordering}
                        aria-label={t("moveLater")}
                        className="inline-flex min-h-[44px] items-center gap-1 rounded-2xl border border-theme-card-border bg-earth-bg px-3 text-xs font-bold text-theme-text hover:bg-theme-accent-light disabled:cursor-not-allowed disabled:opacity-40"
                      >
                        <span>{t("moveLater")}</span>
                        <ChevronRight className="h-4 w-4" aria-hidden="true" />
                      </button>
                    </div>

                    <button
                      type="button"
                      onClick={() => setPendingDeleteId(selectedImage.id)}
                      className="inline-flex min-h-[44px] items-center gap-1.5 rounded-2xl px-3 text-xs font-bold text-rose-600 hover:bg-rose-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500"
                    >
                      <Trash2 className="h-4 w-4" aria-hidden="true" />
                      <span>{t("deletePhoto")}</span>
                    </button>
                  </div>
                </form>
              ) : (
                selectedImage.caption && (
                  <p className="mt-4 text-base font-semibold leading-relaxed text-theme-text">
                    {selectedImage.caption}
                  </p>
                )
              )}
            </div>
          </ModalShell>,
          document.body
        )}

      {pendingDeleteId && (
        <ConfirmDialog
          title={t("deleteConfirmTitle")}
          body={t("deleteConfirmBody")}
          confirmLabel={t("deleteConfirmButton")}
          cancelLabel={t("cancel")}
          onConfirm={() => void handleConfirmDelete()}
          onCancel={() => setPendingDeleteId(null)}
        />
      )}
    </section>
  );
}
