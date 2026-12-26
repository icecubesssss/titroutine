import type { CharacterId } from "@/lib/characters";

export interface SosProfile {
  onboardedAt: string | null;
  xp: number;
  cleanSince: string; // ISO timestamp
  pledgeCount: number;
  brokenPledgeCount: number;
  lastPledgeDate: string | null; // YYYY-MM-DD
}

export interface SosIncident {
  id: string;
  occurredAt: string; // ISO timestamp
  localDate: string; // YYYY-MM-DD
  localHour: number; // 0..23
  moodBefore: string;
  moodAfter: string;
  triggerReason: string;
  note: string | null;
  wasResisted: boolean;
  createdAt: string;
}

export interface SosCourseCompletion {
  id: string;
  courseId: string;
  xpAwarded: number;
  completedAt: string;
}

export interface SosPageData {
  today: string; // YYYY-MM-DD
  timezone: string;
  userProfile: {
    coins: number;
    currentStreak: number;
    characterId: CharacterId;
    characterName: string;
  };
  sosProfile: SosProfile;
  incidents: SosIncident[];
  courseCompletions: SosCourseCompletion[];
  /** Days confirmed clean; null when migration 23 hasn't been applied yet. */
  cleanDates: string[] | null;
}

/** How far back missed days can be declared (and are nagged about). */
export const SOS_BACKFILL_WINDOW_DAYS = 30;

export interface SosBackfillEntry {
  date: string; // YYYY-MM-DD
  status: "clean" | "relapse";
  /** Required for a relapse: the approximate moment, resolved in the client's timezone. */
  occurredAtIso?: string;
  localHour?: number;
}

export interface SosRank {
  level: number;
  title: string;
  minXp: number;
  badge?: string;
}

export const SOS_RANKS: SosRank[] = [
  { level: 1, title: "Lọ tập sự", minXp: 0 },
  { level: 2, title: "Lọ chuyên viên", minXp: 150 },
  { level: 3, title: "Lọ tổ trưởng", minXp: 350 },
  { level: 4, title: "Lọ trưởng phòng", minXp: 650 },
  { level: 5, title: "Giám đốc nghị lực", minXp: 1000 },
  { level: 6, title: "Tổng tư lệnh bàn tay", minXp: 1500 },
  { level: 7, title: "Chủ tịch tập đoàn Lọ", minXp: 2500 },
  { level: 8, title: "Lọ Vương", minXp: 4000 },
  { level: 9, title: "Lọ Đế", minXp: 6000 },
  { level: 10, title: "Thánh nhân hoàn lương", minXp: 10000 },
  { level: 11, title: "Đại đạo vô Lọ", minXp: 15000 },
  { level: 12, title: "Phi thăng khỏi nhân gian", minXp: 25000, badge: "Huyền thoại" },
];

export interface SosCourse {
  id: string;
  code: string;
  title: string;
  durationLabel: string;
  difficulty: string;
  xp: number;
  description: string;
  badge?: string;
  badgeTone?: "emerald" | "purple" | "rose";
  actionLabel: string;
  redirectToMeditation?: boolean;
  steps: string[];
}

export const SOS_COURSES: SosCourse[] = [
  {
    id: "course_01",
    code: "Khóa 01",
    title: "Bàn tay nghe lời",
    durationLabel: "15 phút",
    difficulty: "Dễ",
    xp: 150,
    description:
      "Bài tập cai nghiện phản xạ bấm nhầm vào tab ẩn danh lúc nửa đêm.",
    badge: "Cơ bản",
    badgeTone: "emerald",
    actionLabel: "Vào học ngay",
    steps: [
      "Nhận diện 3 dấu hiệu báo trước cơn bốc đồng (lướt feed vô thức, khóa cửa phòng, ở một mình khuya).",
      "Đặt điện thoại cách giường ít nhất 2 mét trước giờ ngủ.",
      "Quy tắc 5 phút: khi muốn mở tab ẩn danh, đứng dậy uống 1 ly nước lạnh trước.",
    ],
  },
  {
    id: "course_02",
    code: "Khóa 02",
    title: "Hít thở thay vì suy nghĩ linh tinh",
    durationLabel: "5 phút",
    difficulty: "Cấp tốc",
    xp: 100,
    description:
      "Chuyển sang phòng Thiền định để hít thở 4-7-8, hạ nhiệt hệ thần kinh trước khi quá muộn.",
    badge: "Mới",
    badgeTone: "purple",
    actionLabel: "Mở Thiền định",
    redirectToMeditation: true,
    steps: [
      "Hít vào bằng mũi 4 giây.",
      "Giữ hơi thở 7 giây để làm chậm nhịp tim.",
      "Thở ra chậm rãi 8 giây và lặp lại 4 chu kỳ.",
    ],
  },
  {
    id: "course_03",
    code: "Khóa 03",
    title: "Ngủ sớm cứu lấy nhân phẩm",
    durationLabel: "20 phút",
    difficulty: "Khó",
    xp: 200,
    description:
      "Đóng TikTok, tắt Wi-Fi và đi ngủ trước khi thuật toán dẫn lối sau 23h.",
    badge: "Cảnh báo 23h",
    badgeTone: "rose",
    actionLabel: "Xem giáo án",
    steps: [
      "Đặt giới nghiêm màn hình lúc 22:45 — bật chế độ Không làm phiền.",
      "Thay 15 phút lướt mạng trên giường bằng đọc sách giấy hoặc viết 3 dòng nhật ký.",
      "Nếu không ngủ được sau 20 phút, ngồi dậy uống nước thay vì cầm điện thoại.",
    ],
  },
];

export const ONBOARDING_TRUTHS = [
  {
    code: "SỰ THẬT 01/04",
    quote: "“Người ta có người yêu. Bạn có Dashboard.”",
    sub: "Cứu lấy đôi tay trước khi quá muộn.",
  },
  {
    code: "SỰ THẬT 02/04",
    quote: "“Nghị lực thường bốc hơi nhanh nhất sau 23 giờ.”",
    sub: "Số liệu không nói dối — ghi nhận để biết giờ nào cần tắt Wi-Fi.",
  },
  {
    code: "SỰ THẬT 03/04",
    quote: "“Thuật toán rất mạnh, nhưng bạn có nút bấm cắt cơn.”",
    sub: "Mỗi lần vượt qua cám dỗ đều được cộng điểm kinh nghiệm thực.",
  },
  {
    code: "SỰ THẬT 04/04",
    quote: "“Dữ liệu này 100% bí mật — chỉ riêng bạn thấy.”",
    sub: "Không hiện ở Hàng Xóm, không chia sẻ ra ngoài. Bắt đầu thôi!",
  },
] as const;

export const MOOD_BEFORE_OPTIONS = [
  "Cô đơn có tổ chức",
  "Rảnh rỗi sinh nông nổi",
  "Căng thẳng / Stress",
  "Chán đời nhẹ",
  "Mất ngủ lúc khuya",
  "Tò mò vô hại",
] as const;

export const MOOD_AFTER_OPTIONS = [
  "Trống rỗng toàn tập",
  "Hối hận sâu sắc",
  "Buồn ngủ ngang",
  "Tự vấn nhân sinh",
  "Bình thường nhưng mệt",
] as const;

export const TRIGGER_REASON_OPTIONS = [
  "Rảnh quá sinh nông nổi.",
  "Thuật toán TikTok / Reels hãm hại",
  "Thức khuya sau 23h một mình",
  "Áp lực công việc / học tập",
  "Thói quen cũ tự động kích hoạt",
  "Mất ngủ không biết làm gì",
] as const;

export const SOS_DISTRACTION_CHECKLIST = [
  { id: "water", label: "Đứng dậy uống ngay 1 cốc nước lạnh", emoji: "💧" },
  { id: "leave", label: "Rời khỏi phòng / đi ra chỗ có người", emoji: "🚪" },
  { id: "pushup", label: "Hít đất 15 cái hoặc giãn cơ 2 phút", emoji: "💪" },
  { id: "wifi", label: "Đóng ngay TikTok / tab ẩn danh & đặt máy xuống", emoji: "📵" },
] as const;

export interface SosBadge {
  id: string;
  title: string;
  description: string;
  emoji: string;
  unlocked: boolean;
}

export function shiftDateStr(iso: string, deltaDays: number): string {
  const ms = Date.parse(`${iso}T00:00:00Z`) + deltaDays * 86_400_000;
  return new Date(ms).toISOString().slice(0, 10);
}

export function dateInTimezone(iso: string, timezone: string): string {
  const date = new Date(iso);
  try {
    return new Intl.DateTimeFormat("en-CA", { timeZone: timezone }).format(date);
  } catch {
    return new Intl.DateTimeFormat("en-CA", { timeZone: "UTC" }).format(date);
  }
}

/**
 * Past days (newest first, today excluded) since onboarding that have neither an
 * incident nor a clean confirmation.
 */
export function undeclaredPastDays(
  onboardedDate: string,
  today: string,
  declared: ReadonlySet<string>
): string[] {
  const days: string[] = [];
  for (let i = 1; i <= SOS_BACKFILL_WINDOW_DAYS; i++) {
    const d = shiftDateStr(today, -i);
    if (d < onboardedDate) break;
    if (!declared.has(d)) days.push(d);
  }
  return days;
}

export function getRankForXp(xp: number): {
  current: SosRank;
  next: SosRank | null;
  progressPct: number;
  xpToNext: number;
} {
  let current = SOS_RANKS[0];
  let next: SosRank | null = SOS_RANKS[1] ?? null;

  for (let i = 0; i < SOS_RANKS.length; i++) {
    if (xp >= SOS_RANKS[i].minXp) {
      current = SOS_RANKS[i];
      next = SOS_RANKS[i + 1] ?? null;
    }
  }

  if (!next) {
    return { current, next: null, progressPct: 100, xpToNext: 0 };
  }

  const span = Math.max(1, next.minXp - current.minXp);
  const gained = Math.max(0, xp - current.minXp);
  const progressPct = Math.min(100, Math.round((gained / span) * 100));
  return {
    current,
    next,
    progressPct,
    xpToNext: Math.max(0, next.minXp - xp),
  };
}

export interface SosComputedStats {
  cleanDays: number;
  totalRelapses: number;
  totalResisted: number;
  willpowerPct: number;
  kpiHumanPct: number;
  lonelinessPct: number;
  handStatus: "Đang nghỉ" | "Cảnh báo";
  peakHourLabel: string;
  peakHour: number | null;
  internalNews: string;
  willpowerSeries: { label: string; value: number }[];
  willpowerDeltaPct: number;
  heatmapDays: {
    date: string;
    status: "clean" | "relapse" | "today" | "resisted" | "unknown";
  }[];
  hourBuckets: { label: string; count: number; isPeak: boolean }[];
  badges: SosBadge[];
  unlockedBadgeCount: number;
}

export function computeSosStats(
  sosProfile: SosProfile,
  incidents: SosIncident[],
  courseCompletions: SosCourseCompletion[],
  today: string,
  cleanDates: string[] | null
): SosComputedStats {
  const relapses = incidents.filter((i) => !i.wasResisted);
  const resisted = incidents.filter((i) => i.wasResisted);

  const cleanSinceMs = Date.parse(sosProfile.cleanSince);
  const nowMs = Date.now();
  const cleanDays = Number.isFinite(cleanSinceMs)
    ? Math.max(0, Math.floor((nowMs - cleanSinceMs) / 86_400_000))
    : 0;

  // Relapse dates map
  const relapseDates = new Set(relapses.map((r) => r.localDate));
  const resistedDates = new Set(resisted.map((r) => r.localDate));
  const relapsedToday = relapseDates.has(today);
  // Without the clean-days table we can't tell undeclared from clean, so keep the
  // old assumption that every day without a relapse was clean.
  const confirmedClean = cleanDates ? new Set(cleanDates) : null;
  const isUndeclared = (d: string) =>
    confirmedClean !== null &&
    d !== today &&
    !confirmedClean.has(d) &&
    !relapseDates.has(d) &&
    !resistedDates.has(d);

  // 12-week heatmap (84 days, oldest -> newest)
  const heatmapDays: SosComputedStats["heatmapDays"] = [];
  let cleanInWindow = 0;
  let knownInWindow = 0;
  for (let i = 83; i >= 0; i--) {
    const d = shiftDateStr(today, -i);
    if (isUndeclared(d)) {
      heatmapDays.push({ date: d, status: "unknown" });
      continue;
    }
    knownInWindow += 1;
    if (relapseDates.has(d)) {
      heatmapDays.push({ date: d, status: "relapse" });
    } else if (d === today) {
      cleanInWindow += 1;
      heatmapDays.push({ date: d, status: "today" });
    } else if (resistedDates.has(d)) {
      cleanInWindow += 1;
      heatmapDays.push({ date: d, status: "resisted" });
    } else {
      cleanInWindow += 1;
      heatmapDays.push({ date: d, status: "clean" });
    }
  }

  const kpiHumanPct =
    Math.round((cleanInWindow / Math.max(1, knownInWindow)) * 1000) / 10;

  // Willpower % (starts at 50, +4 per clean day, +5 per resisted, -12 per relapse in last 14d, clamped 5..100)
  const fourteenDaysAgo = shiftDateStr(today, -13);
  const recentRelapses = relapses.filter((r) => r.localDate >= fourteenDaysAgo).length;
  const recentResisted = resisted.filter((r) => r.localDate >= fourteenDaysAgo).length;
  const willpowerPct = Math.max(
    5,
    Math.min(100, Math.round(45 + cleanDays * 4 + recentResisted * 6 - recentRelapses * 14))
  );

  // Humorous "Độ ế toàn phần" derived gently from clean streak
  const lonelinessPct = Math.max(
    50,
    Math.round((99.9 - Math.min(cleanDays, 30) * 0.4) * 10) / 10
  );

  // 10-point willpower stock series over last 10 days
  const willpowerSeries: { label: string; value: number }[] = [];
  let running = 52;
  for (let i = 9; i >= 0; i--) {
    const d = shiftDateStr(today, -i);
    if (relapseDates.has(d)) {
      running = Math.max(10, running - 18);
    } else if (resistedDates.has(d)) {
      running = Math.min(100, running + 9);
    } else if (!isUndeclared(d)) {
      running = Math.min(100, running + 5);
    }
    const [, m, day] = d.split("-");
    willpowerSeries.push({ label: `${day}/${m}`, value: running });
  }
  const firstVal = willpowerSeries[0]?.value ?? 50;
  const lastVal = willpowerSeries[willpowerSeries.length - 1]?.value ?? 50;
  const willpowerDeltaPct =
    firstVal > 0 ? Math.round(((lastVal - firstVal) / firstVal) * 100) : 0;

  // Golden hour buckets: 08h (6-10), 12h (11-14), 17h (15-18), 21h (19-21), 23h (22-23), 01h (0-5)
  const bucketDefs = [
    { label: "08h", test: (h: number) => h >= 6 && h <= 10 },
    { label: "12h", test: (h: number) => h >= 11 && h <= 14 },
    { label: "17h", test: (h: number) => h >= 15 && h <= 18 },
    { label: "21h", test: (h: number) => h >= 19 && h <= 21 },
    { label: "23h", test: (h: number) => h >= 22 && h <= 23 },
    { label: "01h", test: (h: number) => h >= 0 && h <= 5 },
  ];
  const rawCounts = bucketDefs.map((b) => ({
    label: b.label,
    count: relapses.filter((r) => b.test(r.localHour)).length,
  }));
  const maxCount = Math.max(0, ...rawCounts.map((b) => b.count));
  const hourBuckets = rawCounts.map((b) => ({
    ...b,
    isPeak: maxCount > 0 && b.count === maxCount,
  }));

  // Most frequent exact hour
  let peakHour: number | null = null;
  if (relapses.length > 0) {
    const hourFreq = new Map<number, number>();
    for (const r of relapses) {
      hourFreq.set(r.localHour, (hourFreq.get(r.localHour) ?? 0) + 1);
    }
    let bestCount = -1;
    for (const [h, c] of hourFreq.entries()) {
      if (c > bestCount) {
        bestCount = c;
        peakHour = h;
      }
    }
  }
  const peakHourLabel =
    peakHour !== null ? `${String(peakHour).padStart(2, "0")}:00` : "23:00";

  const internalNews =
    relapses.length === 0
      ? "Chưa ghi nhận biến cố nào! Hệ thống đang theo dõi chặt chẽ sau 23 giờ."
      : `KHẨN: Phát hiện nghị lực giảm mạnh quanh khung ${peakHourLabel}! Hãy cân nhắc tắt Wi-Fi sớm.`;

  // 10 Achievements / Badges
  const uniqueCourses = new Set(courseCompletions.map((c) => c.courseId)).size;
  const badges: SosBadge[] = [
    {
      id: "onboard",
      title: "Dám nhìn sự thật",
      description: "Hoàn tất thủ tục nhập môn Lọ SOS",
      emoji: "🪪",
      unlocked: Boolean(sosProfile.onboardedAt),
    },
    {
      id: "day_1",
      title: "24 giờ tử tế",
      description: "Giữ chuỗi sạch ít nhất 1 ngày",
      emoji: "🌱",
      unlocked: cleanDays >= 1,
    },
    {
      id: "day_3",
      title: "Qua cơn bĩ cực",
      description: "Giữ chuỗi sạch liên tiếp 3 ngày",
      emoji: "🛡️",
      unlocked: cleanDays >= 3,
    },
    {
      id: "day_7",
      title: "Tuần lễ vàng",
      description: "Đạt 7 ngày làm người tử tế",
      emoji: "🏅",
      unlocked: cleanDays >= 7,
    },
    {
      id: "day_14",
      title: "Kỳ tích 2 tuần",
      description: "Đạt 14 ngày liên tiếp không mất lý trí",
      emoji: "🏆",
      unlocked: cleanDays >= 14,
    },
    {
      id: "day_30",
      title: "Bậc thầy tự chủ",
      description: "Đạt mốc 30 ngày sạch",
      emoji: "👑",
      unlocked: cleanDays >= 30,
    },
    {
      id: "first_pledge",
      title: "Lời thề đầu tiên",
      description: "Bấm Hứa sẽ bỏ ít nhất 1 lần",
      emoji: "🤝",
      unlocked: sosProfile.pledgeCount >= 1,
    },
    {
      id: "first_resist",
      title: "Còn liêm sỉ",
      description: "Vượt qua cám dỗ thành công 1 lần",
      emoji: "⚡",
      unlocked: resisted.length >= 1,
    },
    {
      id: "student",
      title: "Học viên gương mẫu",
      description: "Hoàn thành ít nhất 1 khóa tại Học viện",
      emoji: "🎓",
      unlocked: uniqueCourses >= 1,
    },
    {
      id: "xp_1000",
      title: "Giám đốc nghị lực",
      description: "Tích lũy từ 1.000 XP trở lên",
      emoji: "💎",
      unlocked: sosProfile.xp >= 1000,
    },
  ];

  return {
    cleanDays,
    totalRelapses: relapses.length,
    totalResisted: resisted.length,
    willpowerPct,
    kpiHumanPct,
    lonelinessPct,
    handStatus: relapsedToday ? "Cảnh báo" : "Đang nghỉ",
    peakHourLabel,
    peakHour,
    internalNews,
    willpowerSeries,
    willpowerDeltaPct,
    heatmapDays,
    hourBuckets,
    badges,
    unlockedBadgeCount: badges.filter((b) => b.unlocked).length,
  };
}
