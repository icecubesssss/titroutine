// YouTube URL parser & curated study/lofi presets for background playback.

export interface YouTubePreset {
  id: string;
  label: string;
  emoji: string;
  videoId?: string;
  playlistId?: string;
  isDemo?: boolean;
}

export interface SavedYouTubeItem {
  id: string;
  label: string;
  videoId?: string;
  playlistId?: string;
  createdAt: number;
}

export const DEMO_YOUTUBE_PRESET: YouTubePreset = {
  id: "demo_me_18_12",
  label: "me in 18/12",
  emoji: "🎵",
  playlistId: "PLHsh9CNGrQ3o",
  isDemo: true,
};

export const YOUTUBE_PRESETS: YouTubePreset[] = [
  DEMO_YOUTUBE_PRESET,
  {
    id: "lofi_girl",
    label: "Lofi Girl",
    emoji: "🎧",
    videoId: "jfKfPfyJRdk",
  },
  {
    id: "synthwave",
    label: "Synthwave",
    emoji: "🌃",
    videoId: "4xDzrJKXOOY",
  },
  {
    id: "rainy_jazz",
    label: "Jazz Cafe",
    emoji: "☕",
    videoId: "NJuSStkIZBg",
  },
  {
    id: "piano_focus",
    label: "Piano",
    emoji: "🎹",
    videoId: "4Tr0otuiQuU",
  },
];

export interface ParsedYouTubeSource {
  videoId?: string;
  playlistId?: string;
}

const VIDEO_ID_RE = /^[a-zA-Z0-9_-]{11}$/;
const PLAYLIST_ID_RE = /^[a-zA-Z0-9_-]{10,64}$/;

/**
 * Extracts videoId and/or playlistId from any standard YouTube URL or raw ID.
 * Supports: watch?v=, youtu.be/, live/, shorts/, embed/, and playlist?list=.
 */
export function parseYouTubeInput(raw: string): ParsedYouTubeSource | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;

  if (VIDEO_ID_RE.test(trimmed)) {
    return { videoId: trimmed };
  }

  let url: URL;
  try {
    url = new URL(trimmed.startsWith("http") ? trimmed : `https://${trimmed}`);
  } catch {
    return null;
  }

  const host = url.hostname.replace(/^www\./, "").toLowerCase();
  const isYouTube =
    host === "youtube.com" ||
    host === "m.youtube.com" ||
    host === "music.youtube.com" ||
    host === "youtube-nocookie.com" ||
    host === "youtu.be";

  if (!isYouTube) return null;

  const listParam = url.searchParams.get("list");
  const playlistId = listParam && PLAYLIST_ID_RE.test(listParam) ? listParam : undefined;

  let videoId: string | undefined;
  if (host === "youtu.be") {
    const seg = url.pathname.split("/").filter(Boolean)[0];
    if (seg && VIDEO_ID_RE.test(seg)) videoId = seg;
  } else {
    const vParam = url.searchParams.get("v");
    if (vParam && VIDEO_ID_RE.test(vParam)) {
      videoId = vParam;
    } else {
      const segments = url.pathname.split("/").filter(Boolean);
      const markerIdx = segments.findIndex((s) => s === "embed" || s === "live" || s === "shorts");
      if (markerIdx !== -1) {
        const candidate = segments[markerIdx + 1];
        if (candidate && VIDEO_ID_RE.test(candidate)) videoId = candidate;
      }
    }
  }

  if (!videoId && !playlistId) return null;
  return { videoId, playlistId };
}

export function isSameYouTubeSource(
  a: ParsedYouTubeSource | null | undefined,
  b: ParsedYouTubeSource | null | undefined
): boolean {
  if (!a || !b) return false;
  return (a.videoId ?? null) === (b.videoId ?? null) && (a.playlistId ?? null) === (b.playlistId ?? null);
}

export function defaultLabelForSource(source: ParsedYouTubeSource): string {
  return source.playlistId ? "Playlist YouTube" : "Video YouTube";
}

export async function fetchYouTubeTitle(source: ParsedYouTubeSource): Promise<string | null> {
  const targetUrl =
    source.playlistId && !source.videoId
      ? `https://www.youtube.com/playlist?list=${source.playlistId}`
      : source.videoId
      ? `https://www.youtube.com/watch?v=${source.videoId}`
      : null;

  if (!targetUrl) return null;

  try {
    const res = await fetch(
      `https://www.youtube.com/oembed?url=${encodeURIComponent(targetUrl)}&format=json`
    );
    if (!res.ok) return null;
    const data = (await res.json()) as { title?: unknown };
    return typeof data.title === "string" && data.title.trim() ? data.title.trim() : null;
  } catch {
    return null;
  }
}

export function buildYouTubeEmbedUrl(
  source: ParsedYouTubeSource,
  autoplay = true,
  loop = true
): string {
  const params = new URLSearchParams({
    autoplay: autoplay ? "1" : "0",
    rel: "0",
    modestbranding: "1",
    playsinline: "1",
  });

  if (loop) {
    params.set("loop", "1");
  }

  if (source.playlistId && !source.videoId) {
    params.set("listType", "playlist");
    params.set("list", source.playlistId);
    return `https://www.youtube-nocookie.com/embed/videoseries?${params.toString()}`;
  }

  if (source.playlistId) {
    params.set("list", source.playlistId);
  } else if (loop && source.videoId) {
    // YouTube requires `playlist=<videoId>` for `loop=1` to work on single videos.
    params.set("playlist", source.videoId);
  }
  return `https://www.youtube-nocookie.com/embed/${source.videoId}?${params.toString()}`;
}
