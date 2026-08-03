---
name: extend-article
description: Add genuinely new material to an existing article that is still correct, then take it to a reviewed PR. Use when there is more to say about something already covered, not when the article has gone wrong.
allowed-tools: Agent, WebSearch, WebFetch, AskUserQuestion, Read, Write, Edit, Glob, Bash
---

# /extend-article — add to what is already there

Target article and optional material: "$ARGUMENTS"

**Extend, do not update.** If the existing article is *wrong* — a version moved,
a claim no longer holds, a link died — that is `/update-article`. This skill is
for an article that is still correct and now has more to say.

## Phase 1 — Resolve the target

`$ARGUMENTS` may be a slug, a path, or a description. Glob
`src/content/docs/ai-agentic-coding/*.md` and resolve it. If it is ambiguous,
ask with `AskUserQuestion` rather than guessing — extending the wrong article is
expensive to unpick from a PR.

Read the whole article. You need its thesis, its structure, and its existing
`sources` before deciding where new material belongs.

## Phase 2 — Establish what is actually new

If arriving from `/ai-news`, the material and its sources come with you. If
invoked directly, research it: one subagent (`model: "sonnet"`) on the new
material, returning claims with URLs and dates.

Then answer honestly, in writing, before going further:

- **What does this add that the article does not already say?** Restating an
  existing section in new words makes the article worse, not longer.
- **Does it belong here, or is it its own article?** One note, one idea. If the
  addition fights the article's thesis or would need its own thesis to make
  sense, stop and say it should be a new article instead. The `structure`
  reviewer flags this as `should-split` anyway; better to catch it now.

If the honest answer is that there is nothing substantially new, say so and stop.
That is a good outcome.

## Phase 3 — Extend

Dispatch the `writer` agent in `extend` mode with: the article path, the new
material and its sources, and where you judge it belongs.

The writer preserves what is there. Existing prose changes only where the
addition genuinely requires it, and it must report what it touched — a diff full
of unrelated rewording is what makes an extension impossible to review.

It will append to `sources`, set `verified` to today, and add or adjust `pins` if
the new material asserts a version.

## Phase 4 — Ship it

Follow `.claude/pipeline/article-pipeline.md` from step 1 with `MODE=extend`.

Two things differ from a new article:

- The PR body should say what was added and why the article was the right home
  for it, rather than describing the article from scratch.
- `facts` will re-verify the whole article, not only the new part. Old claims
  that were never checked can surface now. That is a feature — adjudicate them
  like any other verdict rather than dismissing them as out of scope.
