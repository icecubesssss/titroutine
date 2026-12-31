import { createClient } from "@/utils/supabase/client";

const MAX_UPLOAD_BYTES = 2 * 1024 * 1024;

const ENCODE_ATTEMPTS = [
  { maxSide: 1600, quality: 0.82 },
  { maxSide: 1200, quality: 0.72 },
  { maxSide: 900, quality: 0.6 },
  { maxSide: 720, quality: 0.5 },
] as const;

export type VisionUploadErrorCode = "unreadable" | "encode_failed" | "upload_failed";

export class VisionUploadError extends Error {
  readonly code: VisionUploadErrorCode;
  readonly fileName: string;

  constructor(code: VisionUploadErrorCode, fileName: string, message?: string) {
    super(message ?? code);
    this.code = code;
    this.fileName = fileName;
  }
}

function canvasToBlob(canvas: HTMLCanvasElement, mime: string, quality: number): Promise<Blob | null> {
  return new Promise((resolve) => {
    canvas.toBlob((blob) => resolve(blob), mime, quality);
  });
}

async function encodeBitmap(
  bitmap: ImageBitmap,
  maxSide: number,
  quality: number,
  fileName: string
): Promise<{ blob: Blob; ext: "webp" | "jpg"; contentType: "image/webp" | "image/jpeg" }> {
  const longest = Math.max(bitmap.width, bitmap.height);
  const scale = longest > maxSide ? maxSide / longest : 1;
  const width = Math.max(1, Math.round(bitmap.width * scale));
  const height = Math.max(1, Math.round(bitmap.height * scale));

  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    throw new VisionUploadError("encode_failed", fileName);
  }
  ctx.drawImage(bitmap, 0, 0, width, height);

  let blob = await canvasToBlob(canvas, "image/webp", quality);
  // Safari returns image/png instead of image/webp when encoding to WebP is unsupported.
  if (!blob || blob.type !== "image/webp") {
    // JPEG has no transparency: without this, see-through areas turn black.
    ctx.globalCompositeOperation = "destination-over";
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, width, height);
    blob = await canvasToBlob(canvas, "image/jpeg", quality);
  }
  if (!blob) {
    throw new VisionUploadError("encode_failed", fileName);
  }

  const ext: "webp" | "jpg" = blob.type === "image/webp" ? "webp" : "jpg";
  const contentType = ext === "webp" ? "image/webp" : "image/jpeg";
  return { blob, ext, contentType };
}

/**
 * Decodes, resizes, compresses, and uploads a vision board image to Supabase Storage.
 * Closes the bitmap in all cases and throws VisionUploadError on failure.
 */
export async function uploadVisionImage(file: File, ownerId: string): Promise<{ path: string }> {
  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
  } catch {
    throw new VisionUploadError("unreadable", file.name);
  }

  let encoded: { blob: Blob; ext: "webp" | "jpg"; contentType: "image/webp" | "image/jpeg" } | null = null;
  try {
    if (bitmap.width === 0 || bitmap.height === 0) {
      throw new VisionUploadError("unreadable", file.name);
    }
    for (const attempt of ENCODE_ATTEMPTS) {
      const candidate = await encodeBitmap(bitmap, attempt.maxSide, attempt.quality, file.name);
      encoded = candidate;
      if (candidate.blob.size <= MAX_UPLOAD_BYTES) break;
    }
  } finally {
    bitmap.close();
  }

  if (!encoded) {
    throw new VisionUploadError("encode_failed", file.name);
  }

  const path = `${ownerId}/${crypto.randomUUID()}.${encoded.ext}`;
  const supabase = createClient();
  const { error } = await supabase.storage.from("vision").upload(path, encoded.blob, {
    contentType: encoded.contentType,
    cacheControl: "31536000",
  });

  if (error) {
    throw new VisionUploadError("upload_failed", file.name, error.message);
  }

  return { path };
}
