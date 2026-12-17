"use server";

import { revalidatePath } from "next/cache";
import { todayInTimezone } from "@/lib/game";
import {
  SOS_COURSES,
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
    return {
      profile: null,
      error:
        "Không đọc được dữ liệu Lọ SOS. Hãy chắc chắn đã chạy migration 22_sos_recovery.sql.",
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

  const { profile, error } = await ensureSosProfile(supabase, userId);
  if (error || !profile) return { error: error || "failed" };

  const parsedDate = Date.parse(input.occurredAtIso);
  const occurredAt = Number.isFinite(parsedDate)
    ? new Date(parsedDate).toISOString()
    : new Date().toISOString();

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
      mood_before: input.moodBefore.trim().slice(0, 120) || "Không rõ",
      mood_after: input.moodAfter.trim().slice(0, 120) || "Không rõ",
      trigger_reason: input.triggerReason.trim().slice(0, 160) || "Không rõ",
      note: input.note ? input.note.trim().slice(0, 500) : null,
      was_resisted: Boolean(input.wasResisted),
    })
    .select(
      "id, occurred_at, local_date, local_hour, mood_before, mood_after, trigger_reason, note, was_resisted, created_at"
    )
    .single();

  if (insertErr || !inserted) {
    return { error: insertErr?.message || "Không thể lưu khai báo." };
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

export async function deleteSosIncidentAction(
  incidentId: string
): Promise<ActionResult> {
  const { supabase, userId } = await getUserId();
  if (!userId) return { error: "unauthorized" };

  const { error } = await supabase
    .from("sos_incidents")
    .delete()
    .eq("id", incidentId)
    .eq("user_id", userId);

  if (error) return { error: error.message };
  revalidatePath("/", "layout");
  return {};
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

  const course = SOS_COURSES.find((c) => c.id === courseId);
  if (!course) return { error: "Khóa học không tồn tại." };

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
    return { error: insertErr?.message || "Không thể ghi nhận hoàn thành." };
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
