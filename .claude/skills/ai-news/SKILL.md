---
name: ai-news
description: Research the latest in AI agentic coding (Claude Code focus), pick a topic, get a deep dive
allowed-tools: Agent, WebSearch, WebFetch, AskUserQuestion, Read
---

# /ai-news — AI agentic coding news digest

Goal: keep me up to date on agentic coding with Claude Code — best workflows, real-world usage reports, setups, special prompts, new features, and notable community techniques.

Optional focus from the user: "$ARGUMENTS" (if non-empty, bias the research toward it).

## Phase 1 — Broad scan (parallel subagents)

Launch **three subagents in parallel** using the Agent tool with `model: "sonnet"`, each researching a different angle via web search. Today's date matters: only surface developments from roughly the last 4 weeks; always note publication dates.

Suggested angles (adapt if $ARGUMENTS narrows the scope):

1. **Official & product news** — Claude Code releases, changelog, new features (hooks, skills, subagents, MCP), Anthropic engineering blog posts.
2. **Community workflows & field reports** — how practitioners actually use Claude Code: blog posts, HN/Reddit/X discussions, setup write-ups, CLAUDE.md conventions, prompting techniques.
3. **Ecosystem & comparisons** — MCP servers, complementary tools, notable open-source agent projects, comparisons with other agentic coding tools, benchmarks.

Each subagent must return: 2–3 candidate topics, each with a one-line headline, a two-sentence gist, publication date(s), and source URLs.

## Phase 2 — Topic selection

From the subagents' findings, pick the **3 strongest topics** (recent, substantive, actionable for my own workflow — not marketing fluff). Present them with AskUserQuestion: headline as the option label, gist as the description. Let me choose one.

## Phase 3 — Deep dive

Launch **one subagent** (`model: "sonnet"`) to research the chosen topic in depth: fetch the primary sources, related discussion threads, and any linked repos/docs.

Then do a quick sanity check of the info to make sure the subagent did not hallucinate anything.

Then present a comprehensive deep dive **in the chat** (do not write files unless I ask):

- **TL;DR** — 3 bullets
- **What it is / what changed** — with dates
- **How it works / how people use it** — concrete workflows, commands, prompts, config snippets where available
- **Why it matters for my setup** — practical takeaways I can apply
- **Sources** — every claim traceable to a linked source with date

If I later say "save this", write it as a note under `src/content/docs/ai-agentic-coding/` following the note template (`src/content/docs/reference-note-template.md`) with a dated filename prefix, e.g. `2026-07-14-<slug>.md`.
