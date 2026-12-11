# Title Tester

A YouTube title tool for Real Men Real Style and Scenteno. Paste a video link; Claude reads the transcript, writes 25 titles, judges each one against the first 30 seconds, and ranks the best ten. Calibration rounds learn the owner's taste from blind picks and feed a taste profile into every run.

## Files

- `index.html` - the whole app, one file, no build step.
- `tokens.css`, `base.css` - the design scaffold the page was built from (the page inlines its own styles).
- `title-teaching-brief.md` - the sourced research the title rules come from (Galloway, Kallaway, Eves).
- `teaching-prompt.txt` - the condensed version of that brief that the page feeds to Claude.
- `PRODUCT.md` - product notes.

## Where it runs

The live tool is the Claude artifact at https://claude.ai/artifact/EegGwHJRbGywfh5KMwrpYB. The page depends on the Claude artifact runtime (`window.claude.use` for `sample`, `db` and the host browser), so on a plain static host it renders but cannot score, read transcripts or save ratings. Running it elsewhere needs a small backend that calls the Claude API with its own key.
