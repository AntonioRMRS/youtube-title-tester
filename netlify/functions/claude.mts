import Anthropic from "@anthropic-ai/sdk";
import type { Config, Context } from "@netlify/functions";
import { authorized, denied } from "../lib/auth.mts";

// POST { prompt, max_tokens?, effort? } -> newline-delimited JSON: {"t":"..."} per text delta, then {"done":true,"stop":...}.
// The page accumulates the deltas exactly as it did with the claude.ai artifact runtime.
export default async (req: Request, _context: Context) => {
  if (!authorized(req)) return denied(req);
  const apiKey = Netlify.env.get("ANTHROPIC_API_KEY");
  if (!apiKey) return Response.json({ error: "api_key_not_configured" }, { status: 503 });

  let body: { prompt?: unknown; max_tokens?: unknown; effort?: unknown };
  try { body = await req.json(); } catch { return Response.json({ error: "bad_json" }, { status: 400 }); }
  const prompt = typeof body.prompt === "string" ? body.prompt : "";
  if (!prompt.trim()) return Response.json({ error: "empty_prompt" }, { status: 400 });
  const maxTokens = Math.min(Math.max(Number(body.max_tokens) || 16000, 1024), 32000);
  const effort = (["low", "medium", "high"] as const).find((e) => e === body.effort) ?? "medium";

  const client = new Anthropic({ apiKey, maxRetries: 1 });
  const encoder = new TextEncoder();
  const stream = client.beta.messages.stream({
    model: "claude-opus-5-5",
    max_tokens: maxTokens,
    betas: ["server-side-fallback-2026-07-01"],
    fallbacks: "default",
    output_config: { effort },
    messages: [{ role: "user", content: prompt }],
  });

  const out = new ReadableStream<Uint8Array>({
    async start(controller) {
      const line = (o: unknown) => controller.enqueue(encoder.encode(JSON.stringify(o) + "\n"));
      try {
        for await (const event of stream) {
          if (event.type === "content_block_delta" && event.delta.type === "text_delta") line({ t: event.delta.text });
        }
        const final = await stream.finalMessage();
        line({ done: true, stop: final.stop_reason, model: final.model, usage: { input: final.usage.input_tokens, output: final.usage.output_tokens } });
      } catch (err) {
        if (err instanceof Anthropic.AuthenticationError) line({ error: "api_key_invalid", status: 401 });
        else if (err instanceof Anthropic.RateLimitError) line({ error: "rate_limited", status: 429 });
        else if (err instanceof Anthropic.APIError) line({ error: "upstream_error", status: err.status, message: err.message });
        else line({ error: "upstream_error", message: err instanceof Error ? err.message : String(err) });
      } finally {
        controller.close();
      }
    },
    cancel() { stream.abort(); },
  });

  return new Response(out, { headers: { "content-type": "application/x-ndjson; charset=utf-8", "cache-control": "no-store" } });
};

export const config: Config = { path: "/api/claude", method: ["POST"] };
