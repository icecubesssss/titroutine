import { NextRequest, NextResponse } from "next/server";
import { buildChibiPrompt, parseChibiDesign, referenceUrls } from "@/lib/chibi";
import { createClient } from "@/utils/supabase/server";

export const maxDuration = 120;

const MODEL = "gemini-nano-banana-3";
const ENDPOINT = "https://generativelanguage.googleapis.com/v1beta/interactions";

/** Error codes are translated client-side (`Chibi.errors.*`). */
function fail(code: string, status: number) {
  return NextResponse.json({ error: code }, { status });
}

/**
 * The SDKs expose `output_image`; over REST the image sits inside the output
 * steps. Take the last one, since earlier images can be intermediate drafts.
 */
function findImage(node: unknown): { data: string; mimeType: string } | null {
  if (!node || typeof node !== "object") return null;
  if (!Array.isArray(node)) {
    const obj = node as Record<string, unknown>;
    if (obj.type === "image" && typeof obj.data === "string") {
      return {
        data: obj.data,
        mimeType: typeof obj.mime_type === "string" ? obj.mime_type : "image/png",
      };
    }
  }
  for (const child of Object.values(node).reverse()) {
    const found = findImage(child);
    if (found) return found;
  }
  return null;
}

async function loadReference(url: string) {
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(10_000) });
    if (!res.ok) return null;
    return {
      type: "image",
      mime_type: url.endsWith(".jpg") ? "image/jpeg" : "image/webp",
      data: Buffer.from(await res.arrayBuffer()).toString("base64"),
    };
  } catch {
    return null; // the text prompt alone still describes the design
  }
}

export async function POST(req: NextRequest) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return fail("unauthorized", 401);

  const apiKey = (
    process.env.GEMINI_API_KEY ||
    process.env.GOOGLE_GENERATIVE_AI_API_KEY ||
    ""
  ).trim();
  if (!apiKey) return fail("noKey", 503);

  const design = parseChibiDesign(await req.json().catch(() => null));
  const references = (
    await Promise.all(referenceUrls(design).map(loadReference))
  ).filter((ref) => ref !== null);

  try {
    const res = await fetch(ENDPOINT, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-goog-api-key": apiKey,
        "Api-Revision": "2026-05-20",
      },
      body: JSON.stringify({
        model: MODEL,
        input: [
          { type: "text", text: buildChibiPrompt(design) },
          ...references,
        ],
        response_format: {
          type: "image",
          background: "transparent",
          mime_type: "image/png",
          aspect_ratio: design.output === "sheet" ? "16:9" : "1:1",
          image_size: "1K",
        },
      }),
      signal: AbortSignal.timeout(110_000),
    });

    if (!res.ok) {
      console.error("[api/chibi/generate] Gemini", res.status, (await res.text()).slice(0, 500));
      return fail(res.status === 429 || res.status === 403 ? "quota" : "failed", 502);
    }

    const image = findImage(await res.json());
    if (!image) return fail("noImage", 502);
    return NextResponse.json({ image: `data:${image.mimeType};base64,${image.data}` });
  } catch (err) {
    console.error("[api/chibi/generate] error:", err);
    return fail("failed", 502);
  }
}
