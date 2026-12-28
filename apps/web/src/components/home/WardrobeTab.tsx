"use client";

import React, { useState, useTransition } from "react";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import confetti from "canvas-confetti";
import { Check, RotateCcw } from "lucide-react";
import { buyWearableAction, wearItemAction } from "@/app/[locale]/actions";
import { AccessoryThumb } from "@/components/pet/CharacterAccessories";
import { CharacterCompanion } from "@/components/pet/CharacterCompanion";
import {
  WEARABLES,
  WEAR_SLOTS,
  findWearable,
  wearShopKey,
  type Wearable,
  type WearSlot,
  type WearableId,
  type Worn,
} from "@/lib/wardrobe";

interface WardrobeTabProps {
  characterId: string;
  worn: Worn;
  coins: number;
  unlockedItems: string[];
  onBuyOptimistic: (item: Wearable) => void;
  onWearOptimistic: (slot: WearSlot, id: WearableId | null) => void;
  onRollback: (worn: Worn, refund?: Wearable) => void;
}

const Coin = () => (
  <Image src="/assets/ui/icon_coin.png" alt="" width={14} height={14} className="h-3.5 w-3.5 object-contain" />
);

/** Dress-up tab: tap to try on in the mirror, then buy / wear / take off. */
export const WardrobeTab: React.FC<WardrobeTabProps> = ({
  characterId,
  worn,
  coins,
  unlockedItems,
  onBuyOptimistic,
  onWearOptimistic,
  onRollback,
}) => {
  const t = useTranslations("Wardrobe");
  const tShop = useTranslations("Shop");
  const router = useRouter();
  const [slot, setSlot] = useState<WearSlot>("outfit");
  /** Tried-on items the user hasn't bought yet; owned items are worn right away. */
  const [trying, setTrying] = useState<Worn>({});
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  const isOwned = (id: string) => unlockedItems.includes(wearShopKey(id));
  const look: Worn = { ...worn, ...trying };
  const candidate = findWearable(trying[slot]);
  const isTryingAnything = Object.keys(trying).length > 0;
  const items = WEARABLES.filter((w) => w.slot === slot);

  const stopTrying = (s: WearSlot) =>
    setTrying((prev) => {
      const next = { ...prev };
      delete next[s];
      return next;
    });

  const save = (run: () => Promise<{ error?: string }>, previous: Worn, refund?: Wearable) => {
    startTransition(async () => {
      let failure: string | undefined;
      try {
        failure = (await run())?.error;
      } catch {
        failure = "failed";
      }
      if (failure) {
        onRollback(previous, refund);
        setError(
          failure === "not_enough_coins" ? tShop("notEnough") : refund ? tShop("buyFailed") : t("saveFailed")
        );
      } else if (refund) {
        confetti({ particleCount: 80, spread: 65, origin: { y: 0.6 } });
      }
      router.refresh();
    });
  };

  const wear = (id: WearableId | null) => {
    stopTrying(slot);
    if ((worn[slot] ?? null) === id) return;
    onWearOptimistic(slot, id);
    save(() => wearItemAction(slot, id), worn);
  };

  const handleTap = (id: WearableId) => {
    if (isPending) return;
    setError(null);
    if (isOwned(id)) wear(worn[slot] === id && !trying[slot] ? null : id);
    else if (trying[slot] === id) stopTrying(slot);
    else setTrying((prev) => ({ ...prev, [slot]: id }));
  };

  const handleBuy = () => {
    if (!candidate || isPending || coins < candidate.price) return;
    setError(null);
    const item = candidate;
    stopTrying(item.slot);
    onBuyOptimistic(item);
    save(() => buyWearableAction(item.id), worn, item);
  };

  return (
    <div className="space-y-4">
      {/* Mirror */}
      <div className="sticky -top-5 z-10 -mx-5 -mt-5 border-b-2 border-[#ebdcc5] bg-gradient-to-b from-[#fff3dc] to-[#fde6c8] px-5 pb-3 pt-6">
        <div className="flex items-end justify-center">
          <CharacterCompanion characterId={characterId} worn={look} scale={0.24} />
        </div>
        <div className="mt-2 flex min-h-9 items-center justify-center gap-2">
          {candidate ? (
            <button
              type="button"
              onClick={handleBuy}
              disabled={isPending || coins < candidate.price}
              className="flex items-center gap-1.5 rounded-full bg-orange-500 px-4 py-2 text-xs font-black text-white shadow-sm transition-colors hover:bg-orange-600 disabled:bg-stone-300 disabled:text-stone-600"
            >
              {coins < candidate.price ? (
                t("needMore", { count: candidate.price - coins })
              ) : (
                <>
                  {t("buy")} · {candidate.price} <Coin />
                </>
              )}
            </button>
          ) : (
            !isTryingAnything && (
              <p className="text-center text-[11px] font-semibold text-[#8b7355]">{t("hint")}</p>
            )
          )}
          {isTryingAnything && (
            <button
              type="button"
              onClick={() => setTrying({})}
              className="flex items-center gap-1 rounded-full bg-white/80 px-3 py-2 text-xs font-bold text-stone-600 hover:bg-white"
            >
              <RotateCcw size={13} /> {t("resetTry")}
            </button>
          )}
        </div>
        {error && (
          <p role="alert" className="mt-1 text-center text-xs font-bold text-red-600">
            {error}
          </p>
        )}
      </div>

      {/* Slots */}
      <div className="flex gap-2 overflow-x-auto">
        {WEAR_SLOTS.map((s) => (
          <button
            key={s}
            type="button"
            aria-pressed={slot === s}
            onClick={() => setSlot(s)}
            className={`shrink-0 rounded-full border-2 px-3 py-1.5 text-xs font-bold transition-colors ${
              slot === s
                ? "border-orange-500 bg-orange-500 text-white"
                : "border-[#ebdcc5] bg-white text-stone-600 hover:border-orange-300"
            }`}
          >
            {t(`slot_${s}`)}
          </button>
        ))}
      </div>

      {/* Items */}
      <div className="grid grid-cols-3 gap-2.5">
        <button
          type="button"
          disabled={isPending}
          onClick={() => {
            setError(null);
            wear(null);
          }}
          className={`flex flex-col items-center justify-between rounded-2xl border-2 bg-white p-2 ${
            look[slot] ? "border-[#ebdcc5]" : "border-orange-500"
          }`}
        >
          <div className="flex h-24 items-center justify-center">
            {slot === "outfit" ? (
              <CharacterCompanion characterId={characterId} scale={0.12} paused />
            ) : (
              <span className="h-10 w-10 rounded-full border-4 border-dashed border-stone-300" />
            )}
          </div>
          <span className="text-center text-[11px] font-bold text-stone-700">
            {slot === "outfit" ? t("original") : t("none")}
          </span>
          <span className="h-5" />
        </button>

        {items.map((item) => {
          const isTrying = trying[slot] === item.id;
          const isWorn = worn[slot] === item.id && !trying[slot];
          return (
            <button
              key={item.id}
              type="button"
              disabled={isPending}
              aria-pressed={isTrying || isWorn}
              onClick={() => handleTap(item.id)}
              className={`flex flex-col items-center justify-between rounded-2xl border-2 bg-white p-2 transition-colors ${
                isTrying || isWorn ? "border-orange-500" : "border-[#ebdcc5] hover:border-orange-300"
              }`}
            >
              <div className="flex h-24 items-center justify-center">
                {item.slot === "outfit" ? (
                  <CharacterCompanion characterId={characterId} worn={{ outfit: item.id }} scale={0.12} paused />
                ) : (
                  <AccessoryThumb id={item.id} className="h-20 w-20" />
                )}
              </div>
              <span className="text-center text-[11px] font-bold leading-tight text-stone-700">
                {t(`item_${item.id}`)}
              </span>
              <span className="mt-1 flex h-5 items-center gap-1 text-[11px] font-black">
                {isWorn ? (
                  <span className="flex items-center gap-0.5 text-orange-700">
                    <Check size={12} /> {t("wearing")}
                  </span>
                ) : isOwned(item.id) ? (
                  <span className="text-emerald-700">{tShop("ownedShort")}</span>
                ) : isTrying ? (
                  <span className="text-orange-700">{t("trying")}</span>
                ) : (
                  <span className="flex items-center gap-1 text-amber-900">
                    {item.price} <Coin />
                  </span>
                )}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
};
