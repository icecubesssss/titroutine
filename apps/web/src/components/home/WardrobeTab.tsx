"use client";

import React, { useState, useTransition } from "react";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import confetti from "canvas-confetti";
import { Check, RotateCcw } from "lucide-react";
import { buyWearablesAction, wearItemsAction } from "@/app/[locale]/actions";
import { AccessoryThumb } from "@/components/pet/CharacterAccessories";
import { CharacterCompanion } from "@/components/pet/CharacterCompanion";
import { getCharacter } from "@/lib/characters";
import {
  WEARABLES,
  WEAR_GROUPS,
  findWearable,
  isFullBody,
  wearShopKey,
  type LookChange,
  type Wearable,
  type WearGroup,
  type WearSlot,
  type Worn,
} from "@/lib/wardrobe";

interface WardrobeTabProps {
  characterId: string;
  worn: Worn;
  coins: number;
  unlockedItems: string[];
  onBuyOptimistic: (items: Wearable[]) => void;
  onWearOptimistic: (worn: Worn) => void;
  onRollback: (worn: Worn, refund?: Wearable[]) => void;
}

const Coin = () => (
  <Image src="/assets/ui/icon_coin.png" alt="" width={14} height={14} className="h-3.5 w-3.5 object-contain" />
);

const GROUPS = Object.keys(WEAR_GROUPS) as WearGroup[];
/** Recoloured hoodies only: not for characters with a fixed list of outfits. */
const HOODIE_ONLY: readonly WearGroup[] = ["print", "bottom"];

/** Dress-up tab: tap to try on in the mirror, mix across slots, then buy / wear / take off. */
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
  const { outfits } = getCharacter(characterId);
  const groups = outfits ? GROUPS.filter((g) => !HOODIE_ONLY.includes(g)) : GROUPS;
  const [group, setGroup] = useState<WearGroup>(groups[0]);
  /** Tried-on items the user hasn't bought yet; owned items are worn right away. */
  const [trying, setTrying] = useState<Worn>({});
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  const isOwned = (id: string) => unlockedItems.includes(wearShopKey(id));
  const look: Worn = { ...worn, ...trying };
  const slots: readonly WearSlot[] = WEAR_GROUPS[group];
  const basket = Object.values(trying).flatMap((id) => findWearable(id) ?? []);
  const total = basket.reduce((sum, item) => sum + item.price, 0);
  const items = WEARABLES.filter(
    (w) => slots.includes(w.slot) && (w.slot !== "outfit" || !outfits || outfits.includes(w.id))
  );
  const blockedBy =
    (group === "print" || group === "bottom") && look.outfit && isFullBody(look.outfit) ? look.outfit : null;

  const stopTrying = (which: readonly WearSlot[]) =>
    setTrying((prev) => {
      const next = { ...prev };
      for (const s of which) delete next[s];
      return next;
    });

  const save = (run: () => Promise<{ error?: string }>, previous: Worn, refund?: Wearable[]) => {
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

  const wear = (change: LookChange) => {
    const changed = Object.keys(change) as WearSlot[];
    stopTrying(changed);
    if (changed.every((s) => (worn[s] ?? null) === change[s])) return;
    const next: Worn = { ...worn };
    for (const s of changed) next[s] = change[s] ?? undefined;
    onWearOptimistic(next);
    save(() => wearItemsAction(change), worn);
  };

  const handleTap = ({ id, slot }: (typeof WEARABLES)[number]) => {
    if (isPending) return;
    setError(null);
    // Prints and pants are hidden by a full outfit: don't leave them in the basket.
    if (isFullBody(id)) stopTrying(["print", "bottom"]);
    if (isOwned(id)) wear({ [slot]: worn[slot] === id && !trying[slot] ? null : id });
    else if (trying[slot] === id)
      stopTrying(slot === "outfit" && isFullBody(worn.outfit) ? ["outfit", "print", "bottom"] : [slot]);
    else setTrying((prev) => ({ ...prev, [slot]: id }));
  };

  const handleBuy = () => {
    if (!basket.length || isPending || coins < total) return;
    setError(null);
    setTrying({});
    onBuyOptimistic(basket);
    save(() => buyWearablesAction(basket.map((item) => item.id)), worn, basket);
  };

  return (
    <div className="space-y-4">
      {/* Mirror */}
      <div className="sticky -top-5 z-10 -mx-5 -mt-5 border-b-2 border-[#ebdcc5] bg-gradient-to-b from-[#fff3dc] to-[#fde6c8] px-5 pb-3 pt-6">
        <div className="flex items-end justify-center">
          <CharacterCompanion characterId={characterId} worn={look} scale={0.24} />
        </div>
        <div className="mt-2 flex min-h-9 items-center justify-center gap-2">
          {basket.length > 0 ? (
            <button
              type="button"
              onClick={handleBuy}
              disabled={isPending || coins < total}
              className="flex items-center gap-1.5 rounded-full bg-orange-500 px-4 py-2 text-xs font-black text-white shadow-sm transition-colors hover:bg-orange-600 disabled:bg-stone-300 disabled:text-stone-600"
            >
              {coins < total ? (
                t("needMore", { count: total - coins })
              ) : (
                <>
                  {basket.length > 1 ? t("buyMany", { count: basket.length }) : t("buy")} · {total} <Coin />
                </>
              )}
            </button>
          ) : (
            <p className="text-center text-[11px] font-semibold text-[#8b7355]">{t("hint")}</p>
          )}
          {basket.length > 0 && (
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

      {/* Groups */}
      <div className="flex gap-2 overflow-x-auto">
        {groups.map((s) => (
          <button
            key={s}
            type="button"
            aria-pressed={group === s}
            onClick={() => setGroup(s)}
            className={`shrink-0 rounded-full border-2 px-3 py-1.5 text-xs font-bold transition-colors ${
              group === s
                ? "border-orange-500 bg-orange-500 text-white"
                : "border-[#ebdcc5] bg-white text-stone-600 hover:border-orange-300"
            }`}
          >
            {t(`slot_${s}`)}
          </button>
        ))}
      </div>

      {outfits && group === "outfit" && (
        <p className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs font-semibold text-amber-900">{t("fewOutfits")}</p>
      )}

      {blockedBy && (
        <p className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs font-semibold text-amber-900">
          {t("fullBody", { outfit: t(`item_${blockedBy}`) })}
        </p>
      )}

      {/* Items */}
      <div className="grid grid-cols-3 gap-2.5">
        <button
          type="button"
          disabled={isPending || !!blockedBy}
          onClick={() => {
            setError(null);
            wear(Object.fromEntries(slots.map((s) => [s, null])));
          }}
          className={`flex flex-col items-center justify-between rounded-2xl border-2 bg-white p-2 disabled:opacity-50 ${
            slots.some((s) => look[s]) ? "border-[#ebdcc5]" : "border-orange-500"
          }`}
        >
          <div className="flex h-24 items-center justify-center">
            {group === "outfit" ? (
              <CharacterCompanion characterId={characterId} scale={0.12} paused />
            ) : (
              <span className="h-10 w-10 rounded-full border-4 border-dashed border-stone-300" />
            )}
          </div>
          <span className="text-center text-[11px] font-bold text-stone-700">
            {t(group === "outfit" || group === "bottom" ? "original" : group === "print" ? "noPrint" : "none")}
          </span>
          <span className="h-5" />
        </button>

        {items.map((item) => {
          const isTrying = trying[item.slot] === item.id;
          const isWorn = worn[item.slot] === item.id && !trying[item.slot];
          return (
            <button
              key={item.id}
              type="button"
              disabled={isPending || !!blockedBy}
              aria-pressed={isTrying || isWorn}
              onClick={() => handleTap(item)}
              className={`flex flex-col items-center justify-between rounded-2xl border-2 bg-white p-2 disabled:opacity-50 transition-colors ${
                isTrying || isWorn ? "border-orange-500" : "border-[#ebdcc5] hover:border-orange-300"
              }`}
            >
              <div className="flex h-24 items-center justify-center">
                {item.slot === "outfit" || item.slot === "print" || item.slot === "bottom" ? (
                  <CharacterCompanion
                    characterId={characterId}
                    // Prints and pants are shown on the top they would go with.
                    worn={item.slot === "outfit" ? { outfit: item.id } : { outfit: blockedBy ? undefined : look.outfit, [item.slot]: item.id }}
                    scale={0.12}
                    paused
                  />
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
