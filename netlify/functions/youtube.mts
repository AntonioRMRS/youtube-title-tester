import type { Config, Context } from "@netlify/functions";
import { authorized, denied } from "../lib/auth.mts";

// GET /api/youtube?channel=HANDLE&q=query&q=query -> { latest, popular, searches: [{ q, text }] }
// Uses the YouTube Data API (key in YOUTUBE_API_KEY) instead of a browser. Each line carries views,
// and the channel's own videos carry their multiple over the channel's median, which is how the owner judges outliers.
const API = "https://www.googleapis.com/youtube/v3/";

type VideoStat = { id: string; title: string; channel: string; published: string; views: number };

async function api(path: string, params: Record<string, string>, key: string): Promise<any> {
  const url = new URL(API + path);
  for (const [k, v] of Object.entries(params)) url.searchParams.set(k, v);
  url.searchParams.set("key", key);
  const res = await fetch(url);
  if (!res.ok) throw new Error(path + " " + res.status + ": " + (await res.text()).slice(0, 300));
  return res.json();
}

async function stats(ids: string[], key: string): Promise<VideoStat[]> {
  if (!ids.length) return [];
  const data = await api("videos", { part: "snippet,statistics", id: ids.slice(0, 50).join(","), maxResults: "50" }, key);
  return (data.items || []).map((v: any) => ({
    id: v.id, title: v.snippet?.title || "", channel: v.snippet?.channelTitle || "",
    published: (v.snippet?.publishedAt || "").slice(0, 10), views: Number(v.statistics?.viewCount) || 0,
  }));
}

function fmt(n: number): string {
  return n >= 1e6 ? (n / 1e6).toFixed(1).replace(/\.0$/, "") + "M" : n >= 1e3 ? Math.round(n / 1e3) + "K" : String(n);
}
function median(xs: number[]): number {
  const s = xs.filter((x) => x > 0).sort((a, b) => a - b);
  return s.length ? s[Math.floor(s.length / 2)] : 0;
}
function lines(vs: VideoStat[], med?: number): string {
  return vs.map((v) => fmt(v.views) + " views" + (med ? ", " + (v.views / med).toFixed(1) + "x the channel's median" : "") + " | " + v.title + " | " + v.channel + " | " + v.published).join("\n");
}

export default async (req: Request, _context: Context) => {
  if (!authorized(req)) return denied(req);
  const key = Netlify.env.get("YOUTUBE_API_KEY");
  if (!key) return Response.json({ error: "youtube_key_not_configured" }, { status: 503 });
  const url = new URL(req.url);
  const handle = (url.searchParams.get("channel") || "").replace(/^@/, "");
  const queries = url.searchParams.getAll("q").map((q) => q.trim()).filter(Boolean).slice(0, 6);
  if (!/^[A-Za-z0-9_.-]{1,60}$/.test(handle)) return Response.json({ error: "bad_channel" }, { status: 400 });

  try {
    const ch = await api("channels", { part: "contentDetails", forHandle: handle }, key);
    const uploads = ch.items?.[0]?.contentDetails?.relatedPlaylists?.uploads;
    const channelId = ch.items?.[0]?.id;
    if (!uploads || !channelId) return Response.json({ error: "channel_not_found" }, { status: 404 });

    const pl = await api("playlistItems", { part: "contentDetails", playlistId: uploads, maxResults: "30" }, key);
    const latest = await stats((pl.items || []).map((i: any) => i.contentDetails?.videoId).filter(Boolean), key);
    const med = median(latest.map((v) => v.views));

    const pop = await api("search", { part: "id", channelId, order: "viewCount", type: "video", maxResults: "15" }, key);
    const popular = await stats((pop.items || []).map((i: any) => i.id?.videoId).filter(Boolean), key);

    const since = new Date(Date.now() - 30 * 86400e3).toISOString();
    const searches = [];
    for (const q of queries) {
      const s = await api("search", { part: "id", q, order: "viewCount", type: "video", publishedAfter: since, maxResults: "12", relevanceLanguage: "en" }, key);
      const vs = await stats((s.items || []).map((i: any) => i.id?.videoId).filter(Boolean), key);
      searches.push({ q, text: lines(vs.sort((a, b) => b.views - a.views)) });
    }

    return Response.json({
      channel: handle, medianViews: med,
      latest: "Median views of the last " + latest.length + " uploads: " + fmt(med) + "\n" + lines(latest, med),
      popular: lines(popular, med),
      searches,
    }, { headers: { "cache-control": "private, max-age=1800" } });
  } catch (e) {
    return Response.json({ error: "youtube_api_error", message: e instanceof Error ? e.message : String(e) }, { status: 502 });
  }
};

export const config: Config = { path: "/api/youtube", method: ["GET"] };
