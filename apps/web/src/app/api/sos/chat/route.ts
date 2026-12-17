import { NextRequest, NextResponse } from "next/server";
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

export async function POST(req: NextRequest) {
  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const apiKey = (
      process.env.GEMINI_API_KEY ||
      process.env.GOOGLE_GENERATIVE_AI_API_KEY ||
      ""
    ).trim();

    if (!apiKey) {
      return NextResponse.json(
        {
          error:
            "Chưa cấu hình GEMINI_API_KEY trong .env.local nên LọGPT chưa thể trả lời.",
        },
        { status: 503 }
      );
    }

    const body = (await req.json()) as {
      messages?: ChatTurn[];
      context?: SosContextSummary;
    };

    const messages = Array.isArray(body.messages)
      ? body.messages.slice(-12)
      : [];
    if (messages.length === 0) {
      return NextResponse.json(
        { error: "Tin nhắn không được để trống." },
        { status: 400 }
      );
    }

    const ctx = body.context ?? {};
    const systemPrompt = [
      "Bạn là LọGPT — trợ lý AI đồng hành cai thói quen xấu & rèn kỷ luật trong ứng dụng Titroutine.",
      "Phong cách: hài hước kiểu tỉnh bơ (deadpan), thẳng thắn nhưng ấm áp, tôn trọng, KHÔNG phán xét độc hại, KHÔNG mô tả nội dung 18+ nhạy cảm.",
      "Mục tiêu: giúp người dùng bình tĩnh lại, cắt cơn bốc đồng, đưa ra hành động thực tế ngay lúc này (uống nước, rời phòng, mở tab Thiền định hít thở 4-7-8, tắt Wi-Fi đi ngủ).",
      "Trả lời bằng tiếng Việt tự nhiên, ngắn gọn (tối đa 3-4 câu hoặc gạch đầu dòng ngắn gọn).",
      "Dữ liệu hiện tại của người dùng:",
      `- Chuỗi ngày tử tế: ${ctx.cleanDays ?? 0} ngày`,
      `- Cấp bậc: ${ctx.rankTitle ?? "Lọ tập sự"} (${ctx.xp ?? 0} XP)`,
      `- Nghị lực ước tính: ${ctx.willpowerPct ?? 50}%`,
      `- Số lần tái phạm đã ghi nhận: ${ctx.totalRelapses ?? 0}, số lần giữ được liêm sỉ: ${ctx.totalResisted ?? 0}`,
      `- Giờ vàng hay yếu lòng: ${ctx.peakHourLabel ?? "23:00"}`,
      ctx.topTriggers && ctx.topTriggers.length > 0
        ? `- Nguyên nhân hay gặp: ${ctx.topTriggers.join(", ")}`
        : "",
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
            lastError ||
            "LọGPT đang quá tải, bạn thử lại sau vài giây nhé.",
        },
        { status: 502 }
      );
    }

    return NextResponse.json({ reply: replyText });
  } catch (err) {
    console.error("[api/sos/chat] error:", err);
    return NextResponse.json(
      { error: "Có lỗi xảy ra khi kết nối LọGPT." },
      { status: 500 }
    );
  }
}
