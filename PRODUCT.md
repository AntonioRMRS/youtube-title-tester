# YouTube Title Tester

Inferred from the brief on 2026-12-02. Every line marked *assumed* is a guess made because no interview ran; correct it and the next build follows.

## What it is

A single working screen. The owner pastes a video topic, optionally some candidate titles, picks the channel, and asks Claude to score each title 1 to 100 on clarity, curiosity, keyword strength and length. Titles over 60 characters are flagged because YouTube cuts them off on mobile. The page shows the scores in a table, marks the winner, explains the pick in one sentence, and offers two rewrites. Every title has a copy button.

## Who uses it

Antonio Centeno and his content team, for two channels:

- **Real Men Real Style**, men's style: dressing well, suits, grooming, first impressions. Audience is men 25 to 55 who want to look sharper. *Assumed* audience range.
- **Scenteno**, men's fragrance: colognes, reviews, signature scents, compliments, longevity. *Assumed* audience overlaps RMRS and skews younger.

## The job

Pick the title to publish in under a minute. Done looks like: a copied title on the clipboard.

## Mode and surface

Operate. One app screen, no marketing. Runs as a published Claude artifact that calls Claude through the `sample` capability, on the viewer's own account.

## Constraints

- Scores come from Claude, never invented by the page. The page computes only character counts and the 60-character flag.
- No data persists except a per-viewer convenience (last channel and topic in browser storage).
- The design uses the Hallmark Almanac theme (slate stock, blue-black ink, mono figures, one magenta) and ships light and dark.
