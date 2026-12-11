# Title Tester

A YouTube title tool for Real Men Real Style and Scenteno. Paste a video link; Claude reads the transcript, writes 25 titles, judges each one against the first 30 seconds, and ranks the best ten. Calibration rounds learn the owner's taste from blind picks and feed a taste profile into every run.

## Files

- `index.html` - the whole app, one file, no build step.
- `tokens.css`, `base.css` - the design scaffold the page was built from (the page inlines its own styles).
- `title-teaching-brief.md` - the sourced research the title rules come from (Galloway, Kallaway, Eves).
- `teaching-prompt.txt` - the condensed version of that brief that the page feeds to Claude.
- `PRODUCT.md` - product notes.

## Where it runs

Two copies of the same page:

1. The Claude artifact at https://claude.ai/artifact/EegGwHJRbGywfh5KMwrpYB. Scoring, the store and the transcript reader come from the Claude artifact runtime; link reading works only when the artifact is opened in the Claude desktop app's own artifact view.
2. The standalone copy at https://title-tester.netlify.app, deployed from this repo. The page detects that it is not inside claude.ai and talks to its own Netlify functions instead:

| Function | Route | Does |
|---|---|---|
| `netlify/functions/claude.mts` | `POST /api/claude` | Streams a Claude answer (claude-opus-5-5, adaptive thinking, server-side refusal fallback) as newline-delimited JSON |
| `netlify/functions/store.mts` | `GET/PUT/DELETE /api/store` | Runs, ratings, calibration rounds and the taste profile, in Netlify Blobs |
| `netlify/functions/transcript.mts` | `GET /api/transcript?v=ID` | YouTube's own caption track with timestamps, read server-side |
| `netlify/functions/youtube.mts` | `GET /api/youtube?channel=HANDLE&q=...` | Channel uploads with each video's multiple over the channel median, most-viewed videos, and view-sorted searches, from the YouTube Data API |

Every function requires `Authorization: Bearer <passcode>`; without it the call is refused, so strangers cannot spend the API credit.

### Environment variables (Netlify project, scope Functions; redeploy after changing)

| Variable | Required | Where to get it |
|---|---|---|
| `TITLE_TESTER_PASSCODE` | yes | Any passcode you choose. Enter the same one in the page's Passcode field once; it is kept in that browser. |
| `ANTHROPIC_API_KEY` | yes | Claude Console, API keys. |
| `YOUTUBE_API_KEY` | for Suggest 10 topics only | Google Cloud Console, enable YouTube Data API v3, create an API key. |

### Working locally

```
npm install
npm run check        # type-checks the functions
```

Deploy by pushing to `main` once the Netlify project is linked to this repo, or with the Netlify CLI.
