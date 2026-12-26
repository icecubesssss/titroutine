import { createClient } from "@/utils/supabase/server";
import { todayInTimezone } from "@/lib/game";
import { characterDisplayName, getCharacter } from "@/lib/characters";
import type {
  SosCourseCompletion,
  SosIncident,
  SosPageData,
  SosProfile,
} from "@/lib/sos";

export async function getSosData(): Promise<SosPageData | null> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;

  const { data: profile } = await supabase
    .from("profiles")
    .select("timezone, coins, current_streak, character_id, character_name")
    .eq("id", user.id)
    .single();

  const timezone = profile?.timezone || "Asia/Ho_Chi_Minh";
  const today = todayInTimezone(timezone);

  const [
    { data: sosProfileRow },
    { data: incidentRows },
    { data: completionRows },
    { data: cleanRows, error: cleanErr },
  ] = await Promise.all([
    supabase
      .from("sos_profiles")
      .select(
        "onboarded_at, xp, clean_since, pledge_count, broken_pledge_count, last_pledge_date"
      )
      .eq("user_id", user.id)
      .maybeSingle(),
    supabase
      .from("sos_incidents")
      .select(
        "id, occurred_at, local_date, local_hour, mood_before, mood_after, trigger_reason, note, was_resisted, created_at"
      )
      .eq("user_id", user.id)
      .order("occurred_at", { ascending: false })
      .limit(200),
    supabase
      .from("sos_course_completions")
      .select("id, course_id, xp_awarded, completed_at")
      .eq("user_id", user.id)
      .order("completed_at", { ascending: false })
      .limit(100),
    supabase
      .from("sos_clean_days")
      .select("local_date")
      .eq("user_id", user.id)
      .order("local_date", { ascending: false })
      .limit(120),
  ]);

  const sosProfile: SosProfile = sosProfileRow
    ? {
        onboardedAt: (sosProfileRow.onboarded_at as string | null) ?? null,
        xp: Number(sosProfileRow.xp) || 0,
        cleanSince:
          (sosProfileRow.clean_since as string) || new Date().toISOString(),
        pledgeCount: Number(sosProfileRow.pledge_count) || 0,
        brokenPledgeCount: Number(sosProfileRow.broken_pledge_count) || 0,
        lastPledgeDate:
          (sosProfileRow.last_pledge_date as string | null) ?? null,
      }
    : {
        onboardedAt: null,
        xp: 0,
        cleanSince: new Date().toISOString(),
        pledgeCount: 0,
        brokenPledgeCount: 0,
        lastPledgeDate: null,
      };

  const incidents: SosIncident[] = (incidentRows ?? []).map((row) => ({
    id: row.id as string,
    occurredAt: row.occurred_at as string,
    localDate: row.local_date as string,
    localHour: Number(row.local_hour) || 0,
    moodBefore: (row.mood_before as string) || "",
    moodAfter: (row.mood_after as string) || "",
    triggerReason: (row.trigger_reason as string) || "",
    note: (row.note as string | null) ?? null,
    wasResisted: Boolean(row.was_resisted),
    createdAt: row.created_at as string,
  }));

  const courseCompletions: SosCourseCompletion[] = (completionRows ?? []).map(
    (row) => ({
      id: row.id as string,
      courseId: row.course_id as string,
      xpAwarded: Number(row.xp_awarded) || 0,
      completedAt: row.completed_at as string,
    })
  );

  const character = getCharacter(profile?.character_id);

  return {
    today,
    timezone,
    userProfile: {
      coins: profile?.coins ?? 0,
      currentStreak: profile?.current_streak ?? 0,
      characterId: character.id,
      characterName: characterDisplayName(character.id, profile?.character_name),
    },
    sosProfile,
    incidents,
    courseCompletions,
    cleanDates: cleanErr
      ? null
      : (cleanRows ?? []).map((row) => row.local_date as string),
  };
}
