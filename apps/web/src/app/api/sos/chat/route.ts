import { NextRequest, NextResponse } from "next/server";
import { getTranslations } from "next-intl/server";
import { routing } from "@/i18n/routing";
import { createClient } from "@/utils/supabase/server";

interface ChatTurn {
  role: "user" | "assistant";
  content: string;
}

interface SosContextSummary {
  cleanDays?: number;
  totalRelapses?: number;
  totalResisted?: number;
  willpowerPct?: number;
  peakHourLabel?: string;
  rankTitle?: string;
  xp?: number;
  topTriggers?: string[];
}

type Locale = (typeof routing.locales)[number];

const isLocale = (value: unknown): value is Locale =>
  routing.locales.includes(value as Locale);

// The prompt itself stays in Vietnamese; this is what the user reads.
const REPLY: Record<Locale, { language: string; meditationTab: string; reminder: string }> = {
  vi: { language: "tiếng Việt", meditationTab: "Thiền định", reminder: "" },
  en: {
    language: "tiếng Anh",
    meditationTab: "Meditation",
    reminder:
      "Always reply in English, whatever language these instructions or the user data are in.",
  },
  zh: {
    language: "tiếng Trung giản thể",
    meditationTab: "冥想",
    reminder: "无论这些说明或用户数据使用什么语言，始终用简体中文回复。",
  },
};

export async function POST(req: NextRequest) {
  let locale: Locale = routing.defaultLocale;
  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const body = (await req.json()) as {
      locale?: string;
      messages?: ChatTurn[];
      context?: SosContextSummary;
    };

    if (isLocale(body.locale)) locale = body.locale;
    const t = await getTranslations({ locale, namespace: "Sos.chat" });
    const tRanks = await getTranslations({ locale, namespace: "Sos.ranks" });

    const apiKey = (
      process.env.GEMINI_API_KEY ||
      process.env.GOOGLE_GENERATIVE_AI_API_KEY ||
      ""
    ).trim();

    if (!apiKey) {
      return NextResponse.json(
        {
          error: t("noKey"),
        },
        { status: 503 }
      );
    }

    const messages = Array.isArray(body.messages)
      ? body.messages.slice(-12)
      : [];
    if (messages.length === 0) {
      return NextResponse.json(
        { error: t("emptyMessage") },
        { status: 400 }
      );
    }

    const ctx = body.context ?? {};
    const { language, meditationTab, reminder } = REPLY[locale];
    const systemPrompt = [
      `Bạn là ${t("name")} — trợ lý AI đồng hành cai thói quen xấu & rèn kỷ luật trong ứng dụng Titroutine.`,
      "Phong cách: hài hước kiểu tỉnh bơ (deadpan), thẳng thắn nhưng ấm áp, tôn trọng, KHÔNG phán xét độc hại, KHÔNG mô tả nội dung 18+ nhạy cảm.",
      `Mục tiêu: giúp người dùng bình tĩnh lại, cắt cơn bốc đồng, đưa ra hành động thực tế ngay lúc này (uống nước, rời phòng, mở tab ${meditationTab} hít thở 4-7-8, tắt Wi-Fi đi ngủ).`,
      `Trả lời bằng ${language} tự nhiên, ngắn gọn (tối đa 3-4 câu hoặc gạch đầu dòng ngắn gọn).`,
      "Dữ liệu hiện tại của người dùng:",
      `- Chuỗi ngày tử tế: ${ctx.cleanDays ?? 0} ngày`,
      `- Cấp bậc: ${ctx.rankTitle ?? tRanks("1")} (${ctx.xp ?? 0} XP)`,
      `- Nghị lực ước tính: ${ctx.willpowerPct ?? 50}%`,
      `- Số lần tái phạm đã ghi nhận: ${ctx.totalRelapses ?? 0}, số lần giữ được liêm sỉ: ${ctx.totalResisted ?? 0}`,
      `- Giờ vàng hay yếu lòng: ${ctx.peakHourLabel ?? "23:00"}`,
      ctx.topTriggers && ctx.topTriggers.length > 0
        ? `- Nguyên nhân hay gặp: ${ctx.topTriggers.join(", ")}`
        : "",
      reminder,
    ]
      .filter(Boolean)
      .join("\n");

    const contents = messages.map((m) => ({
      role: m.role === "assistant" ? "model" : "user",
      parts: [{ text: String(m.content).slice(0, 1500) }],
    }));

    const modelsToTry = ["gemini-2.5-flash", "gemini-2.0-flash"];
    let replyText = "";
    let lastError = "";

    for (const model of modelsToTry) {
      const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(
        apiKey
      )}`;
      const res = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          systemInstruction: {
            parts: [{ text: systemPrompt }],
          },
          contents,
          generationConfig: {
            temperature: 0.8,
            maxOutputTokens: 420,
          },
        }),
      });

      if (!res.ok) {
        lastError = `Gemini ${model} error (${res.status})`;
        continue;
      }

      const json = (await res.json()) as {
        candidates?: { content?: { parts?: { text?: string }[] } }[];
      };
      const text =
        json.candidates?.[0]?.content?.parts
          ?.map((p) => p.text ?? "")
          .join("")
          .trim() ?? "";

      if (text) {
        replyText = text;
        break;
      }
    }

    if (!replyText) {
      return NextResponse.json(
        {
          error:
            lastError || t("overloaded"),
        },
        { status: 502 }
      );
    }

    return NextResponse.json({ reply: replyText });
  } catch (err) {
    console.error("[api/sos/chat] error:", err);
    const t = await getTranslations({ locale, namespace: "Sos.chat" });
    return NextResponse.json(
      { error: t("failed") },
      { status: 500 }
    );
  }
}
