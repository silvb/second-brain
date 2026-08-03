---
name: ai-news
description: Research what would change how I use AI for software development, pick one topic, and take it all the way to a reviewed PR
allowed-tools: Agent, WebSearch, WebFetch, AskUserQuestion, Read, Write, Edit, Glob, Bash
---

# /ai-news — from research to a reviewed article

Find something that would change how I actually work, then write it up, check it,
review it, and hand me a PR.

Optional focus: "$ARGUMENTS" (if non-empty, bias the research toward it).

> The name is a holdover. This is not a news digest — Phase 2 rejects most things
> that are actually news.

## Phase 0 — What already exists

Two reads, both cheap, both before any research:

1. Fold `.pipeline/topics.jsonl` by `id`. Anything with `status: "passed"` was
   offered before and turned down — **deprioritise, do not ban.** A topic skipped
   in August can be the right call in October.
2. Glob `src/content/docs/ai-agentic-coding/*.md` and read the frontmatter
   `title` and `description` plus the `##` headings of each. This is the whole
   retrieval layer, deliberately: at this corpus size, overlap detection is a
   glob and a table of contents, not a vector store.

## Phase 1 — Research

Launch **three subagents in parallel** with `model: "sonnet"`. Only surface
developments from roughly the last four weeks; always capture publication dates
and URLs.

1. **Practice** — how practitioners actually work: workflows, CLAUDE.md
   conventions, hook and skill setups, prompting patterns, field reports on what
   broke.
2. **Capability** — what the tools can now do that they could not: Claude Code
   features, MCP, subagents, harness behaviour. Focus on the *technique it
   unlocks*, not the release.
3. **Craft** — the surrounding discipline: context and loop engineering,
   evaluation, review practice, agent architecture write-ups.

Each returns 2–3 candidates with a headline, a two-sentence gist, dates, and
source URLs.

## Phase 2 — The Monday test

**Every candidate must answer: what would I do differently on Monday?**

The answer has to name a specific change — a config, a command, a habit, a file
in this repo. "Understand agents better" fails. "Add a Stop hook that reruns
`pnpm test` and feeds failures back" passes.

Drop everything that cannot answer. Apply it ruthlessly; the filter is the whole
point, and a weak week producing two candidates is a better outcome than three
padded ones. This is what keeps announcement-shaped material out: a launch, a
funding round, or a benchmark score almost never survives it.

If fewer than three survive, present fewer and say why.

## Phase 3 — Overlap, then choose

For each survivor, compare against the Phase 0 inventory and label it:

- **NEW** — nothing covers this.
- **PARTIAL** — an existing article touches it, but there is a full piece here.
- **OVERLAP** — an existing article already covers it.

Present via `AskUserQuestion`: headline as label, gist plus the Monday answer
plus the overlap label as description.

Where a candidate is **OVERLAP or PARTIAL and carries genuinely new or
meaningfully different information**, offer branching instead of a new article:

- new material to add to a still-correct article → `/extend-article <slug>`
- the existing article is now wrong or out of date → `/update-article <slug>`

Say which and why in the option. If the overlap is total and there is nothing new
to say, recommend skipping.

## Phase 4 — Record the choice

Append **all** candidates to `.pipeline/topics.jsonl` — one record each, with
rank, and `status` of `picked` or `passed`:

```jsonc
{"id":"stop-hook-test-gating","rank":1,"status":"picked","title":"…","monday":"add a Stop hook that reruns pnpm test","overlap":"NEW","trigger":"https://…"}
{"id":"skill-budget-tuning","rank":2,"status":"passed","title":"…","monday":"…","overlap":"PARTIAL"}
```

Recording the ones I turned down is what stops them resurfacing next week, and it
is the only measure of whether the selection step earns its place —
`pnpm ledger:report` shows how often the top-ranked candidate was the one picked.

If I branch to `/extend-article` or `/update-article`, record the picked topic
with that status and hand over. Your work is done.

## Phase 5 — Deep research

One subagent (`model: "sonnet"`) on the chosen topic: fetch the primary sources,
the linked repos and docs, and the substantive discussion. Return findings with
every claim attached to a URL and a date.

Then sanity-check it yourself. A subagent that could not find a figure sometimes
supplies one — spot-check anything numeric before it reaches the writer, because
`facts` will catch it later and that is a slower, more expensive way to find out.

## Phase 6 — Write

Dispatch the `writer` agent in `new` mode with: the topic, the Monday answer as
the article's spine, the research findings with URLs and dates, the target path
`src/content/docs/ai-agentic-coding/<YYYY-MM-DD>-<slug>.md`, and the overlap
notes so it can link rather than restate.

## Phase 7 — Ship it

Follow `.claude/pipeline/article-pipeline.md` from step 1 with `MODE=new`.
Check, draft PR, review, one revision if `facts` blocked, then hand back to me
for adjudication and merge. Do not merge.
