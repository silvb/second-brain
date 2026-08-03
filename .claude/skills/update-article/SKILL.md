---
name: update-article
description: Correct an article that has gone wrong or stale — drifted versions, changed behaviour, dead sources — then take it to a reviewed PR. Pairs with pnpm staleness.
allowed-tools: Agent, WebSearch, WebFetch, AskUserQuestion, Read, Write, Edit, Glob, Bash
---

# /update-article — fix what has gone wrong

Target article: "$ARGUMENTS"

**Update, do not extend.** This skill corrects claims that are no longer true. If
the article is still correct and simply has more to say, that is
`/extend-article`.

## Phase 1 — Resolve the target

`$ARGUMENTS` may be a slug, a path, or nothing. With nothing, run:

```bash
pnpm staleness
```

and present the drifted articles with `AskUserQuestion` so I can pick. That
command diffs each article's `pins` against current upstream versions — it is
the detector this skill is the fix path for.

Read the whole article, its `pins`, and its `verified` date.

## Phase 2 — Establish what is actually wrong

Do not assume drift means wrong. A version bump does not automatically falsify
anything; the article may describe behaviour that did not change.

For each drifted pin and each suspect claim, fetch the current primary source —
changelog, release notes, spec, docs — and classify:

- **Wrong** — the source contradicts the article. Fix it.
- **Stale framing** — still true but describes an older shape of the thing, or
  omits something that now matters. Adjust.
- **Still true** — no edit. Bump the pin, because the article has now been
  confirmed against the newer version, and that is exactly what pins record.

Write this classification out before editing. It becomes the PR body, and it is
what stops an "update" from quietly becoming an unreviewable rewrite.

If the honest conclusion is that the article is beyond patching — the topic moved
under it, or half the piece is now wrong — **say so and stop.** A rewrite or a
retirement is my decision, not yours.

## Phase 3 — Correct

Dispatch the `writer` agent in `update` mode with: the article path, the
classification from Phase 2, and the current sources you fetched.

Surgical. Change the claims that are wrong and leave the rest alone. The writer
will bump the affected `pins` to the versions actually verified, set `verified`
to today, and add the new sources.

A rewrite disguised as an update destroys the article's review history and makes
the diff unreadable.

## Phase 4 — Ship it

Follow `.claude/pipeline/article-pipeline.md` from step 1 with `MODE=update`.

The PR body is the Phase 2 classification: what was wrong, what was stale, what
was confirmed still true, and which pins moved.

After the merge, re-run `pnpm staleness` to confirm the article now reports
clean.
