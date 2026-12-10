import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/utils/supabase/server";

const ALLOWED_MIME_TYPES = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/heic",
  "image/heif",
]);

const VALID_MEAL_TYPES = new Set([
  "breakfast",
  "lunch",
  "dinner",
  "snack",
  "other",
]);

export interface AnalyzedFoodPayload {
  name: string;
  emoji: string;
  mealType: "breakfast" | "lunch" | "dinner" | "snack" | "other";
  calories: number;
  proteinG: number;
  carbsG: number;
  fatG: number;
  sodiumMg: number;
  sugarG: number;
  note: string;
}

function clampNum(val: unknown, min: number, max: number, decimals = 0): number {
  const num = Number(val);
  if (!Number.isFinite(num)) return min;
  const clamped = Math.max(min, Math.min(max, num));
  const factor = 10 ** decimals;
  return Math.round(clamped * factor) / factor;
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
      process.env.tkluankey ||
      process.env.GOOGLE_GENERATIVE_AI_API_KEY ||
      ""
    ).trim();
    if (!apiKey) {
      return NextResponse.json(
        {
          error:
            "Chưa tìm thấy API key AI trên server. Kiểm tra lại .env.local.",
        },
        { status: 503 }
      );
    }

    const body = (await req.json().catch(() => null)) as {
      imageBase64?: string;
      mimeType?: string;
      description?: string;
      targetCalories?: number;
    } | null;

    const description = (body?.description ?? "").trim().slice(0, 400);
    const targetCalories =
      typeof body?.targetCalories === "number" &&
      Number.isFinite(body.targetCalories) &&
      body.targetCalories > 0 &&
      body.targetCalories <= 10000
        ? Math.round(body.targetCalories)
        : null;
    const imageBase64Raw = (body?.imageBase64 ?? "").trim();
    const mimeType = (body?.mimeType ?? "image/jpeg").trim().toLowerCase();

    if (!imageBase64Raw && !description) {
      return NextResponse.json(
        { error: "Vui lòng chọn ảnh món ăn hoặc nhập mô tả món." },
        { status: 400 }
      );
    }

    if (imageBase64Raw && !ALLOWED_MIME_TYPES.has(mimeType)) {
      return NextResponse.json(
        { error: "Định dạng ảnh chưa hỗ trợ (chỉ nhận JPEG, PNG, WebP, HEIC)." },
        { status: 400 }
      );
    }

    // Strip data URL prefix if present
    const cleanBase64 = imageBase64Raw.includes(",")
      ? imageBase64Raw.split(",")[1] ?? ""
      : imageBase64Raw;

    if (cleanBase64.length > 6_000_000) {
      return NextResponse.json(
        { error: "Ảnh quá lớn. Vui lòng chọn ảnh nhỏ hơn 4MB." },
        { status: 413 }
      );
    }

    const systemPrompt = [
      "Bạn là chuyên gia dinh dưỡng am hiểu ẩm thực Việt Nam và quốc tế.",
      "Hãy phân tích món ăn từ ảnh và/hoặc mô tả của người dùng, ước lượng giá trị dinh dưỡng cho KHẨU PHẦN hiển thị.",
      "Trả về JSON đúng schema yêu cầu:",
      "- name: tên món ăn ngắn gọn bằng tiếng Việt (VD: 'Phở bò tái chín', 'Cơm tấm sườn bì chả').",
      "- emoji: 1 emoji phù hợp nhất với món ăn.",
      "- mealType: gợi ý bữa phù hợp ('breakfast' | 'lunch' | 'dinner' | 'snack' | 'other').",
      "- calories: tổng kcal (số nguyên).",
      "- proteinG: lượng đạm (gram).",
      "- carbsG: lượng tinh bột (gram).",
      "- fatG: lượng chất béo (gram).",
      "- sodiumMg: ước lượng Natri (mg). Lưu ý món nước/nước mắm/đồ kho Việt Nam thường khá cao natri (VD tô phở ~1200-1800mg, cơm tấm ~800-1200mg).",
      "- sugarG: ước lượng đường (gram). Lưu ý trà sữa, cà phê sữa, món rim/kho ngọt.",
      "- note: ghi chú ngắn 1 câu tiếng Việt về khẩu phần ước lượng và lưu ý muối/đường nếu cao.",
    ].join("\n");

    const parts: Array<
      | { text: string }
      | { inline_data: { mime_type: string; data: string } }
    > = [{ text: systemPrompt }];

    if (description) {
      parts.push({ text: `Mô tả thêm từ người dùng: "${description}"` });
    }
    if (targetCalories !== null) {
      parts.push({
        text: `Người dùng đã nhập sẵn mức năng lượng là ${targetCalories} kcal. Hãy đặt calories = ${targetCalories} và ước lượng proteinG, carbsG, fatG, sodiumMg, sugarG tỷ lệ hợp lý với món ăn ở mức ${targetCalories} kcal này.`,
      });
    }

    if (cleanBase64) {
      parts.push({
        inline_data: {
          mime_type: mimeType,
          data: cleanBase64,
        },
      });
    }

    const geminiUrl = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(
      apiKey
    )}`;

    const geminiRes = await fetch(geminiUrl, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        contents: [{ parts }],
        generationConfig: {
          temperature: 0.2,
          responseMimeType: "application/json",
          responseSchema: {
            type: "OBJECT",
            properties: {
              name: { type: "STRING" },
              emoji: { type: "STRING" },
              mealType: {
                type: "STRING",
                enum: ["breakfast", "lunch", "dinner", "snack", "other"],
              },
              calories: { type: "NUMBER" },
              proteinG: { type: "NUMBER" },
              carbsG: { type: "NUMBER" },
              fatG: { type: "NUMBER" },
              sodiumMg: { type: "NUMBER" },
              sugarG: { type: "NUMBER" },
              note: { type: "STRING" },
            },
            required: [
              "name",
              "emoji",
              "mealType",
              "calories",
              "proteinG",
              "carbsG",
              "fatG",
              "sodiumMg",
              "sugarG",
              "note",
            ],
          },
        },
      }),
    });

    if (!geminiRes.ok) {
      const errText = await geminiRes.text().catch(() => "");
      console.error("Gemini API error:", geminiRes.status, errText.slice(0, 400));
      return NextResponse.json(
        {
          error:
            geminiRes.status === 400 || geminiRes.status === 403
              ? "GEMINI_API_KEY không hợp lệ hoặc bị giới hạn quyền."
              : "Không thể kết nối Gemini AI lúc này. Vui lòng thử lại.",
        },
        { status: 502 }
      );
    }

    const geminiJson = (await geminiRes.json()) as {
      candidates?: Array<{
        content?: { parts?: Array<{ text?: string }> };
      }>;
    };

    const rawText = geminiJson.candidates?.[0]?.content?.parts?.[0]?.text;
    if (!rawText) {
      return NextResponse.json(
        { error: "AI không trả về dữ liệu phân tích. Hãy thử ảnh rõ hơn." },
        { status: 502 }
      );
    }

    const parsed = JSON.parse(rawText) as Partial<AnalyzedFoodPayload>;
    const mealType = VALID_MEAL_TYPES.has(String(parsed.mealType))
      ? (parsed.mealType as AnalyzedFoodPayload["mealType"])
      : "other";

    const result: AnalyzedFoodPayload = {
      name: String(parsed.name || description || "Món ăn").trim().slice(0, 120),
      emoji: String(parsed.emoji || "🍽️").trim().slice(0, 8) || "🍽️",
      mealType,
      calories: targetCalories ?? clampNum(parsed.calories, 1, 10000, 0),
      proteinG: clampNum(parsed.proteinG, 0, 500, 1),
      carbsG: clampNum(parsed.carbsG, 0, 1000, 1),
      fatG: clampNum(parsed.fatG, 0, 300, 1),
      sodiumMg: clampNum(parsed.sodiumMg, 0, 50000, 0),
      sugarG: clampNum(parsed.sugarG, 0, 1000, 1),
      note: String(parsed.note || "Ước lượng tham khảo từ AI.").trim().slice(0, 240),
    };

    return NextResponse.json({ data: result });
  } catch (err) {
    console.error("Analyze food route error:", err);
    return NextResponse.json(
      { error: "Có lỗi xảy ra khi phân tích món ăn." },
      { status: 500 }
    );
  }
}
