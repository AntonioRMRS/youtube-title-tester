// Every function is gated by one passcode, set as TITLE_TESTER_PASSCODE in the Netlify project.
// The site is public and each call spends the owner's API credit, so a missing passcode denies everything.
export function authorized(req: Request): boolean {
  const expected = Netlify.env.get("TITLE_TESTER_PASSCODE");
  if (!expected) return false;
  const header = req.headers.get("authorization") || "";
  const given = header.startsWith("Bearer ") ? header.slice(7).trim() : "";
  return given.length > 0 && safeEqual(given, expected);
}

function safeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

export function denied(req: Request): Response {
  const configured = !!Netlify.env.get("TITLE_TESTER_PASSCODE");
  return Response.json(
    { error: configured ? "passcode_rejected" : "passcode_not_configured" },
    { status: 401, headers: { "cache-control": "no-store" } },
  );
}
