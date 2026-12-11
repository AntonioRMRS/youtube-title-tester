import { getStore } from "@netlify/blobs";
import type { Config, Context } from "@netlify/functions";
import { authorized, denied } from "../lib/auth.mts";

// A small document store over Netlify Blobs, shaped like the claude.ai artifact store the page already uses.
//   GET    /api/store?path=runs/abc                      -> { exists, data }
//   GET    /api/store?collection=runs&orderBy=at&dir=desc&limit=50 -> { docs: [{ id, data }] }
//   PUT    /api/store?path=runs/abc  (JSON body)        -> { ok: true }
//   DELETE /api/store?path=runs/abc                     -> { ok: true }
const COLLECTIONS = new Set(["runs", "taste", "calibration", "profile"]);
const SEGMENT = /^[A-Za-z0-9_.~:@+-]{1,200}$/;

function parsePath(path: string | null): { collection: string; id: string } | null {
  if (!path) return null;
  const parts = path.split("/");
  if (parts.length !== 2 || !COLLECTIONS.has(parts[0]) || !SEGMENT.test(parts[1])) return null;
  return { collection: parts[0], id: parts[1] };
}

export default async (req: Request, _context: Context) => {
  if (!authorized(req)) return denied(req);
  const url = new URL(req.url);
  const store = getStore({ name: "title-tester", consistency: "strong" });
  const noStore = { "cache-control": "no-store" };

  if (req.method === "GET" && url.searchParams.get("collection")) {
    const collection = url.searchParams.get("collection") || "";
    if (!COLLECTIONS.has(collection)) return Response.json({ error: "unknown_collection" }, { status: 400 });
    const orderBy = url.searchParams.get("orderBy") || "";
    const dir = url.searchParams.get("dir") === "desc" ? -1 : 1;
    const limit = Math.min(Math.max(Number(url.searchParams.get("limit")) || 100, 1), 1000);
    const { blobs } = await store.list({ prefix: collection + "/" });
    const docs = await Promise.all(blobs.map(async (b) => {
      const data = await store.get(b.key, { type: "json" });
      return { id: b.key.slice(collection.length + 1), data };
    }));
    const kept = docs.filter((d) => d.data && typeof d.data === "object");
    if (orderBy) {
      kept.sort((a, b) => {
        const x = (a.data as Record<string, unknown>)[orderBy] as string | number | undefined, y = (b.data as Record<string, unknown>)[orderBy] as string | number | undefined;
        if (x === undefined && y === undefined) return 0;
        if (x === undefined) return 1;
        if (y === undefined) return -1;
        return (x < y ? -1 : x > y ? 1 : 0) * dir;
      });
    } else kept.sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
    return Response.json({ docs: kept.slice(0, limit) }, { headers: noStore });
  }

  const ref = parsePath(url.searchParams.get("path"));
  if (!ref) return Response.json({ error: "bad_path" }, { status: 400 });
  const key = ref.collection + "/" + ref.id;

  if (req.method === "GET") {
    const data = await store.get(key, { type: "json" });
    return Response.json({ exists: data !== null, data: data ?? null }, { headers: noStore });
  }
  if (req.method === "PUT") {
    let data: unknown;
    try { data = await req.json(); } catch { return Response.json({ error: "bad_json" }, { status: 400 }); }
    if (!data || typeof data !== "object" || Array.isArray(data)) return Response.json({ error: "body_must_be_object" }, { status: 400 });
    const bytes = JSON.stringify(data).length;
    if (bytes > 256 * 1024) return Response.json({ error: "too_large" }, { status: 413 });
    await store.setJSON(key, data);
    return Response.json({ ok: true }, { headers: noStore });
  }
  if (req.method === "DELETE") {
    await store.delete(key);
    return Response.json({ ok: true }, { headers: noStore });
  }
  return Response.json({ error: "method_not_allowed" }, { status: 405 });
};

export const config: Config = { path: "/api/store", method: ["GET", "PUT", "DELETE"] };
