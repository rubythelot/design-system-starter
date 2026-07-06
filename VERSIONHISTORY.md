# Version History — <Design System Name>

A log of every Figma → tokens sync: what changed in `design-system/tokens/*.json`,
which Figma version it came from, and why. Appended by `changelog.mjs` at sync time.
Newest first.

Workflow (after editing the token JSON, before committing):

```bash
node design-system/tokens/build.mjs
node design-system/tokens/changelog.mjs --note "why" [--figma-version "name/ID/link"]
```

---

## 2026-06-23 — Baseline
**Note:** Starter baseline — EXAMPLE tokens (system fonts, neutral + accent ramps,
light/dark themes, sm–2xl breakpoints). Not yet synced from a client Figma file;
the first real extraction replaces these values and gets logged here.
