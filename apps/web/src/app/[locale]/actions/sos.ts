"use server";

import { revalidatePath } from "next/cache";
import { getTranslations } from "next-intl/server";
import { todayInTimezone } from "@/lib/game";
import {
  SOS_BACKFILL_REASON,
  SOS_BACKFILL_WINDOW_DAYS,
  SOS_COURSES,
  SOS_UNKNOWN,
  shiftDateStr,
  type SosBackfillEntry,
  type SosCourseCompletion,
  type SosIncident,
  type SosProfile,
} from "@/lib/sos";
import { getUserId, type ActionResult } from "./_shared";

const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

async function ensureSosProfile(
  supabase: Awaited<ReturnType<typeof getUserId>>["supabase"],
  userId: string
): Promise<{ profile: SosProfile | null; error?: string }> {
  const { data: existing, error: readErr } = await supabase
    .from("sos_profiles")
    .select(
      "onboarded_at, xp, clean_since, pledge_count, broken_pledge_count, last_pledge_date"
    )
    .eq("user_id", userId)
    .maybeSingle();

  if (readErr) {
    const t = await getTranslations("Sos.errors");
    return {
      profile: null,
      error: t("readFailed"),
    };
  }

  if (existing) {
    return {
      profile: {
        onboardedAt: (existing.onboarded_at as string | null) ?? null,
        xp: Number(existing.xp) || 0,
        cleanSince:
          (existing.clean_since as string) || new Date().toISOString(),
        pledgeCount: Number(existing.pledge_count) || 0,
        brokenPledgeCount: Number(existing.broken_pledge_count) || 0,
        lastPledgeDate: (existing.last_pledge_date as string | null) ?? null,
      },
    };
  }

  const nowIso = new Date().toISOString();
  const { error: insertErr } = await supabase.from("sos_profiles").insert({
    user_id: userId,
    xp: 0,
    clean_since: nowIso,
    pledge_count: 0,
    broken_pledge_count: 0,
  });

  if (insertErr) {
    return { profile: null, error: insertErr.message };
  }

  return {
    profile: {
      onboardedAt: null,
      xp: 0,
      cleanSince: nowIso,
      pledgeCount: 0,
      brokenPledgeCount: 0,
      lastPledgeDate: null,
    },
  };
}

export async function completeSosOnboardingAction(): Promise<
  ActionResult & { sosProfile?: SosProfile }
> {
  const { supabase, userId } = await getUserId();
  if (!userId) return { error: "unauthorized" };

  const { profile, error } = await ensureSosProfile(supabase, userId);
  if (error || !profile) return { error: error || "failed" };

  const nowIso = new Date().toISOString();
  const onboardedAt = profile.onboardedAt ?? nowIso;
  const xp = profile.onboardedAt ? profile.xp : profile.xp + 50;

  const { error: updateErr } = await supabase
    .from("sos_profiles")
    .update({
      onboarded_at: onboardedAt,
      xp,
      updated_at: nowIso,
    })
    .eq("user_id", userId);

  if (updateErr) return { error: updateErr.message };

  revalidatePath("/", "layout");
  return {
    sosProfile: {
      ...profile,
      onboardedAt,
      xp,
    },
  };
}

export async function logSosIncidentAction(input: {
  occurredAtIso: string;
  localDate: string;
  localHour: number;
  moodBefore: string;
  moodAfter: string;
  triggerReason: string;
  note?: string | null;
  wasResisted: boolean;
}): Promise<
  ActionResult & {
    incident?: SosIncident;
    sosProfile?: SosProfile;
    xpAwarded?: number;
  }
> {
  const { supabase, userId } = await getUserId();
  if (!userId) return { error: "unauthorized" };
  const t = await getTranslations("Sos.errors");

  const { profile, error } = await ensureSosProfile(supabase, userId);
  if (error || !profile) return { error: error || "failed" };

  const parsedDate = Date.parse(input.occurredAtIso);
  const occurredAt = Number.isFinite(parsedDate)
    ? new Date(parsedDate).toISOString()
    : new Date().toISOString();

  if (Date.parse(occurredAt) > Date.now() + 5 * 60_000) {
    return { error: t("future") };
  }

  const localDate = ISO_DATE_RE.test(input.localDate)
    ? input.localDate
    : occurredAt.slice(0, 10);
  const localHour = Math.max(0, Math.min(23, Math.floor(input.localHour || 0)));

  const { data: inserted, error: insertErr } = await supabase
    .from("sos_incidents")
    .insert({
      user_id: userId,
      occurred_at: occurredAt,
      local_date: localDate,
      local_hour: localHour,
      mood_before: input.moodBefore.trim().slice(0, 120) || SOS_UNKNOWN,
      mood_after: input.moodAfter.trim().slice(0, 120) || SOS_UNKNOWN,
      trigger_reason: input.triggerReason.trim().slice(0, 160) || SOS_UNKNOWN,
      note: input.note ? input.note.trim().slice(0, 500) : null,
      was_resisted: Boolean(input.wasResisted),
    })
    .select(
      "id, occurred_at, local_date, local_hour, mood_before, mood_after, trigger_reason, note, was_resisted, created_at"
    )
    .single();

  if (insertErr || !inserted) {
    return { error: insertErr?.message || t("saveFailed") };
  }

  if (!input.wasResisted) {
    // A relapse overrides an earlier "clean" confirmation for the same day.
    await supabase
      .from("sos_clean_days")
      .delete()
      .eq("user_id", userId)
      .eq("local_date", localDate);
  }

  let nextXp = profile.xp;
  let nextCleanSince = profile.cleanSince;
  let nextBrokenPledgeCount = profile.brokenPledgeCount;
  let xpAwarded = 0;

  if (input.wasResisted) {
    xpAwarded = 50;
    nextXp += xpAwarded;
  } else {
    const cleanSinceMs = Date.parse(profile.cleanSince);
    const occurredMs = Date.parse(occurredAt);
    if (!Number.isFinite(cleanSinceMs) || occurredMs >= cleanSinceMs) {
      nextCleanSince = occurredAt;
    }
    if (profile.lastPledgeDate === localDate) {
      nextBrokenPledgeCount += 1;
    }
  }

  const nowIso = new Date().toISOString();
  const { error: updateErr } = await supabase
    .from("sos_profiles")
    .update({
      xp: nextXp,
      clean_since: nextCleanSince,
      broken_pledge_count: nextBrokenPledgeCount,
      updated_at: nowIso,
    })
    .eq("user_id", userId);

  if (updateErr) return { error: updateErr.message };

  revalidatePath("/", "layout");
  return {
    incident: {
      id: inserted.id as string,
      occurredAt: inserted.occurred_at as string,
      localDate: inserted.local_date as string,
      localHour: Number(inserted.local_hour) || 0,
      moodBefore: inserted.mood_before as string,
      moodAfter: inserted.mood_after as string,
      triggerReason: inserted.trigger_reason as string,
      note: (inserted.note as string | null) ?? null,
      wasResisted: Boolean(inserted.was_resisted),
      createdAt: inserted.created_at as string,
    },
    sosProfile: {
      ...profile,
      xp: nextXp,
      cleanSince: nextCleanSince,
      brokenPledgeCount: nextBrokenPledgeCount,
    },
    xpAwarded,
  };
}

/**
 * Declare missed days in bulk: confirm them clean, or record the relapse that
 * wasn't logged at the time. Days that already have a relapse are left alone, so
 * retrying after a partial failure is safe.
 */
export async function backfillSosDaysAction(entries: SosBackfillEntry[]): Promise<
  ActionResult & {
    incidents?: SosIncident[];
    cleanDates?: string[];
    sosProfile?: SosProfile;
  }
> {
  const { supabase, userId } = await getUserId();
  if (!userId) return { error: "unauthorized" };
  const t = await getTranslations("Sos.errors");

  const { data: userProfile } = await supabase
    .from("profiles")
    .select("timezone")
    .eq("id", userId)
    .single();
  const today = todayInTimezone(userProfile?.timezone || "Asia/Ho_Chi_Minh");
  const earliest = shiftDateStr(today, -SOS_BACKFILL_WINDOW_DAYS);

  const byDate = new Map<string, SosBackfillEntry>();
  for (const entry of Array.isArray(entries) ? entries : []) {
    if (
      !ISO_DATE_RE.test(entry.date) ||
      entry.date < earliest ||
      entry.date > today
    ) {
      return { error: t("outOfRange") };
    }
    if (entry.status === "relapse") {
      const ms = Date.parse(entry.occurredAtIso ?? "");
      const offset = ms - Date.parse(`${entry.date}T12:00:00Z`);
      // Any timezone's version of that calendar day falls within ±26h of its UTC noon.
      if (!Number.isFinite(ms) || Math.abs(offset) > 26 * 3_600_000) {
        return { error: t("badTime") };
      }
      if (ms > Date.now() + 5 * 60_000) {
        return { error: t("future") };
      }
    } else if (entry.status !== "clean") {
      return { error: t("badStatus") };
    }
    byDate.set(entry.date, entry);
  }
  if (byDate.size === 0) return { error: t("noDays") };

  const { profile, error } = await ensureSosProfile(supabase, userId);
  if (error || !profile) return { error: error || "failed" };

  const { data: existing, error: existingErr } = await supabase
    .from("sos_incidents")
    .select("local_date")
    .eq("user_id", userId)
    .eq("was_resisted", false)
    .in("local_date", [...byDate.keys()]);
  if (existingErr) return { error: existingErr.message };
  for (const row of existing ?? []) byDate.delete(row.local_date as string);

  const cleanDates = [...byDate.values()]
    .filter((e) => e.status === "clean")
    .map((e) => e.date);
  const relapses = [...byDate.values()].filter((e) => e.status === "relapse");

  // Clean days go first: if the table is missing we stop before writing anything.
  if (cleanDates.length > 0) {
    const { error: cleanErr } = await supabase.from("sos_clean_days").upsert(
      cleanDates.map((local_date) => ({ user_id: userId, local_date })),
      { onConflict: "user_id,local_date", ignoreDuplicates: true }
    );
    if (cleanErr) {
      return {
        error: t("cleanFailed"),
      };
    }
  }

  let nextProfile = profile;
  let incidents: SosIncident[] = [];
  if (relapses.length > 0) {
    const { data: inserted, error: insertErr } = await supabase
      .from("sos_incidents")
      .insert(
        relapses.map((e) => ({
          user_id: userId,
          occurred_at: new Date(e.occurredAtIso!).toISOString(),
          local_date: e.date,
          local_hour: Math.max(0, Math.min(23, Math.floor(e.localHour || 0))),
          mood_before: SOS_UNKNOWN,
          mood_after: SOS_UNKNOWN,
          trigger_reason: SOS_BACKFILL_REASON,
          was_resisted: false,
        }))
      )
      .select(
        "id, occurred_at, local_date, local_hour, mood_before, mood_after, trigger_reason, note, was_resisted, created_at"
      );
    if (insertErr || !inserted) {
      return { error: insertErr?.message || t("backfillFailed") };
    }
    incidents = inserted.map((row) => ({
      id: row.id as string,
      occurredAt: row.occurred_at as string,
      localDate: row.local_date as string,
      localHour: Number(row.local_hour) || 0,
      moodBefore: row.mood_before as string,
      moodAfter: row.mood_after as string,
      triggerReason: row.trigger_reason as string,
      note: (row.note as string | null) ?? null,
      wasResisted: Boolean(row.was_resisted),
      createdAt: row.created_at as string,
    }));

    await supabase
      .from("sos_clean_days")
      .delete()
      .eq("user_id", userId)
      .in(
        "local_date",
        relapses.map((e) => e.date)
      );

    const latestMs = Math.max(...incidents.map((i) => Date.parse(i.occurredAt)));
    const cleanSinceMs = Date.parse(profile.cleanSince);
    nextProfile = {
      ...profile,
      cleanSince:
        !Number.isFinite(cleanSinceMs) || latestMs >= cleanSinceMs
          ? new Date(latestMs).toISOString()
          : profile.cleanSince,
      brokenPledgeCount:
        profile.brokenPledgeCount +
        (relapses.some((e) => e.date === profile.lastPledgeDate) ? 1 : 0),
    };
    const { error: updateErr } = await supabase
      .from("sos_profiles")
      .update({
        clean_since: nextProfile.cleanSince,
        broken_pledge_count: nextProfile.brokenPledgeCount,
        updated_at: new Date().toISOString(),
      })
      .eq("user_id", userId);
    if (updateErr) return { error: updateErr.message };
  }

  revalidatePath("/", "layout");
  return { incidents, cleanDates, sosProfile: nextProfile };
}

export async function deleteSosIncidentAction(
  incidentId: string
): Promise<ActionResult & { cleanSince?: string }> {
  const { supabase, userId } = await getUserId();
  if (!userId) return { error: "unauthorized" };

  const { data: deleted, error } = await supabase
    .from("sos_incidents")
    .delete()
    .eq("id", incidentId)
    .eq("user_id", userId)
    .select("occurred_at, was_resisted")
    .maybeSingle();
  if (error) return { error: error.message };

  // Removing the relapse the streak was counted from: fall back to the previous
  // relapse, or to the day tracking started.
  let cleanSince: string | undefined;
  if (deleted && !deleted.was_resisted) {
    const [{ data: sosRow }, { data: previous }] = await Promise.all([
      supabase
        .from("sos_profiles")
        .select("clean_since, created_at")
        .eq("user_id", userId)
        .maybeSingle(),
      supabase
        .from("sos_incidents")
        .select("occurred_at")
        .eq("user_id", userId)
        .eq("was_resisted", false)
        .order("occurred_at", { ascending: false })
        .limit(1)
        .maybeSingle(),
    ]);
    if (
      sosRow &&
      Date.parse(sosRow.clean_since as string) ===
        Date.parse(deleted.occurred_at as string)
    ) {
      cleanSince = (previous?.occurred_at ?? sosRow.created_at) as string;
      const { error: updateErr } = await supabase
        .from("sos_profiles")
        .update({ clean_since: cleanSince, updated_at: new Date().toISOString() })
        .eq("user_id", userId);
      if (updateErr) return { error: updateErr.message };
    }
  }

  revalidatePath("/", "layout");
  return { cleanSince };
}

export async function makeSosPledgeAction(): Promise<
  ActionResult & { sosProfile?: SosProfile; xpAwarded?: number }
> {
  const { supabase, userId } = await getUserId();
  if (!userId) return { error: "unauthorized" };

  const { data: userProfile } = await supabase
    .from("profiles")
    .select("timezone")
    .eq("id", userId)
    .single();
  const today = todayInTimezone(userProfile?.timezone || "Asia/Ho_Chi_Minh");

  const { profile, error } = await ensureSosProfile(supabase, userId);
  if (error || !profile) return { error: error || "failed" };

  if (profile.lastPledgeDate === today) {
    return { sosProfile: profile, xpAwarded: 0 };
  }

  const xpAwarded = 30;
  const nextProfile: SosProfile = {
    ...profile,
    xp: profile.xp + xpAwarded,
    pledgeCount: profile.pledgeCount + 1,
    lastPledgeDate: today,
  };

  const { error: updateErr } = await supabase
    .from("sos_profiles")
    .update({
      xp: nextProfile.xp,
      pledge_count: nextProfile.pledgeCount,
      last_pledge_date: today,
      updated_at: new Date().toISOString(),
    })
    .eq("user_id", userId);

  if (updateErr) return { error: updateErr.message };

  revalidatePath("/", "layout");
  return { sosProfile: nextProfile, xpAwarded };
}

export async function completeSosCourseAction(
  courseId: string
): Promise<
  ActionResult & {
    completion?: SosCourseCompletion;
    sosProfile?: SosProfile;
    xpAwarded?: number;
  }
> {
  const { supabase, userId } = await getUserId();
  if (!userId) return { error: "unauthorized" };
  const t = await getTranslations("Sos.errors");

  const course = SOS_COURSES.find((c) => c.id === courseId);
  if (!course) return { error: t("noCourse") };

  const { profile, error } = await ensureSosProfile(supabase, userId);
  if (error || !profile) return { error: error || "failed" };

  const { data: inserted, error: insertErr } = await supabase
    .from("sos_course_completions")
    .insert({
      user_id: userId,
      course_id: course.id,
      xp_awarded: course.xp,
    })
    .select("id, course_id, xp_awarded, completed_at")
    .single();

  if (insertErr || !inserted) {
    return { error: insertErr?.message || t("completeFailed") };
  }

  const nextXp = profile.xp + course.xp;
  const { error: updateErr } = await supabase
    .from("sos_profiles")
    .update({
      xp: nextXp,
      updated_at: new Date().toISOString(),
    })
    .eq("user_id", userId);

  if (updateErr) return { error: updateErr.message };

  revalidatePath("/", "layout");
  return {
    completion: {
      id: inserted.id as string,
      courseId: inserted.course_id as string,
      xpAwarded: Number(inserted.xp_awarded) || course.xp,
      completedAt: inserted.completed_at as string,
    },
    sosProfile: {
      ...profile,
      xp: nextXp,
    },
    xpAwarded: course.xp,
  };
}
