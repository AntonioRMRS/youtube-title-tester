import type { Config, Context } from "@netlify/functions";
import { authorized, denied } from "../lib/auth.mts";

// GET /api/transcript?v=VIDEO_ID -> { title, segments: [{ t, text }], source }
// Reads YouTube's own caption track for the video, server-side, with timestamps, so no browser is involved.
// Two routes to the player data: the watch page, then YouTube's app endpoint, since cloud addresses are sometimes refused on one.
type Track = { baseUrl: string; languageCode?: string; kind?: string; name?: { simpleText?: string; runs?: { text: string }[] } };
type Player = { videoDetails?: { title?: string }; captions?: { playerCaptionsTracklistRenderer?: { captionTracks?: Track[] } }; playabilityStatus?: { status?: string; reason?: string } };

const WEB_UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";

async function fromWatchPage(id: string): Promise<Player | null> {
  const res = await fetch(`https://www.youtube.com/watch?v=${id}&hl=en&bpctr=9999999999&has_verified=1`, {
    headers: { "user-agent": WEB_UA, "accept-language": "en-US,en;q=0.9", cookie: "CONSENT=YES+cb; SOCS=CAI" },
  });
  if (!res.ok) return null;
  const html = await res.text();
  const m = html.match(/ytInitialPlayerResponse\s*=\s*(\{.*?\})\s*;\s*(?:var\s|<\/script>|\n)/s);
  if (!m) return null;
  try { return JSON.parse(m[1]) as Player; } catch { return null; }
}

async function fromAppEndpoint(id: string): Promise<Player | null> {
  const res = await fetch("https://www.youtube.com/youtubei/v1/player?prettyPrint=false", {
    method: "POST",
    headers: { "content-type": "application/json", "user-agent": "com.google.android.youtube/20.10.38 (Linux; U; Android 11) gzip", "x-youtube-client-name": "3", "x-youtube-client-version": "20.10.38" },
    body: JSON.stringify({ context: { client: { clientName: "ANDROID", clientVersion: "20.10.38", androidSdkVersion: 30, hl: "en", gl: "US" } }, videoId: id, contentCheckOk: true, racyCheckOk: true }),
  });
  if (!res.ok) return null;
  try { return (await res.json()) as Player; } catch { return null; }
}

function pickTrack(tracks: Track[]): Track | null {
  const en = tracks.filter((t) => (t.languageCode || "").toLowerCase().startsWith("en"));
  return en.find((t) => t.kind !== "asr") || en[0] || tracks[0] || null;
}

async function readTrack(baseUrl: string): Promise<{ t: number; text: string }[]> {
  const url = baseUrl.replace(/&fmt=[^&]*/g, "") + "&fmt=json3";
  const res = await fetch(url, { headers: { "user-agent": WEB_UA, "accept-language": "en-US,en;q=0.9" } });
  if (!res.ok) return [];
  const raw = await res.text();
  if (!raw.trim()) return [];
  let data: { events?: { tStartMs?: number; segs?: { utf8?: string }[] }[] };
  try { data = JSON.parse(raw); } catch { return []; }
  const out: { t: number; text: string }[] = [];
  for (const ev of data.events || []) {
    const text = (ev.segs || []).map((s) => s.utf8 || "").join("").replace(/\s+/g, " ").trim();
    if (!text) continue;
    out.push({ t: Math.max(0, Math.floor((ev.tStartMs || 0) / 1000)), text });
  }
  return out;
}

export default async (req: Request, _context: Context) => {
  if (!authorized(req)) return denied(req);
  const id = new URL(req.url).searchParams.get("v") || "";
  if (!/^[A-Za-z0-9_-]{11}$/.test(id)) return Response.json({ error: "bad_video_id" }, { status: 400 });

  const reasons: string[] = [];
  let title = "", track: Track | null = null, segments: { t: number; text: string }[] = [], source = "";
  for (const [name, fn] of [["watch", fromWatchPage], ["app", fromAppEndpoint]] as const) {
    try {
      const p = await fn(id);
      if (!p) { reasons.push(name + ": no player data"); continue; }
      const tracks = p.captions?.playerCaptionsTracklistRenderer?.captionTracks || [];
      if (!tracks.length) { reasons.push(name + ": " + (p.playabilityStatus?.reason || p.playabilityStatus?.status || "no caption tracks")); continue; }
      const t = pickTrack(tracks)!;
      const segs = await readTrack(t.baseUrl);
      if (!segs.length) { reasons.push(name + ": caption track came back empty"); continue; }
      title = p.videoDetails?.title || title; track = t; segments = segs; source = name; break;
    } catch (e) { reasons.push(name + ": " + (e instanceof Error ? e.message : String(e))); }
  }
  if (!track) return Response.json({ error: "no_transcript", detail: reasons }, { status: 404, headers: { "cache-control": "no-store" } });
  return Response.json(
    { title, language: track.languageCode || "", auto: track.kind === "asr", segments, source },
    { headers: { "cache-control": "private, max-age=86400" } },
  );
};

export const config: Config = { path: "/api/transcript", method: ["GET"] };
