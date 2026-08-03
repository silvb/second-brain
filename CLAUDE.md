# Second Brain

A personal knowledge base for Silvio, published as an Astro Starlight docs site.
Topic: AI agentic coding, with a focus on Claude Code.

## Structure

- Knowledge lives in `src/content/docs/<topic>/` as markdown files. The only in-scope topic is `ai-agentic-coding/`; the sidebar autogenerates from the folder (`astro.config.mjs`). Product engineering, fitness, and music were pruned in the M1 scope narrowing — they remain in git history.
- Note-writing conventions are in the path-scoped rule `.claude/rules/notes.md` (loads when editing `src/content/docs/**`) and `src/content/docs/reference-note-template.md`.
- Skills that extend the knowledge base live in `.claude/skills/<name>/SKILL.md`. Three authoring skills share one tail: `/ai-news` (research → write), `/extend-article` (add to a correct article), `/update-article` (fix a wrong or stale one). That shared tail is `.claude/pipeline/article-pipeline.md` — a reference doc, not a skill. All three dispatch the `writer` agent (`.claude/agents/writer.md`).
- A `PostToolUse` hook (`.claude/hooks/validate-note.sh`) validates note frontmatter on every edit under `src/content/docs/`.
- Diagrams are Mermaid (` ```mermaid ` fences, rendered client-side by `astro-mermaid`) — text-based, diffable, and reviewable in a PR. Raster figures stay human-authored; an agent may leave a `<!-- FIGURE: ... -->` marker describing what it would draw.

## Review pipeline

The articles are the visible output; **the verdict ledger is the product**. It is the
dataset that shows which parts of an automated docs pipeline work and which are theatre.

```
pnpm check        seven deterministic checks; exits non-zero on any blocker
pnpm review       checks, then the three reviewer subagents → .pipeline/verdicts.jsonl
pnpm adjudicate   walk open verdicts, record whether the reviewer was right
pnpm staleness    diff every article's `pins` against current upstream versions
pnpm ledger:report  agreement rate per reviewer, per check, over time
pnpm test         node:test suite for scripts/
```

Load-bearing rules, not preferences:

- **A human merges every PR.** No auto-merge, ever. The gate is the point.
- **Deterministic checks run before the LLM reviewers**, and gate them. Anything a linter
  can catch must be caught by a linter, not paid for in tokens.
- **Only `reviewer: "facts"` may block.** Style disagreement is not correctness.
  `scripts/review.mjs` enforces this and records the violation when a reviewer tries.
- **`agreed` in `verdicts.jsonl` is written by a human and only by a human.** Never
  backfill it, never let an agent set it.
- **Executable style beats prose style.** If it can be a regex or a word list it belongs
  in `.vale.ini` / `styles/SecondBrain/`. If it needs judgement it belongs in
  `styles/voice.md` and is checked by the `voice` reviewer. Nothing goes in both.
- The ledgers in `.pipeline/` are append-only. Updating a record means appending a new
  one; never rewrite a line. See `.pipeline/README.md`.
- **`pins` are what make staleness a diff instead of a judgement call.** An article that
  asserts an upstream version must pin it, or it is invisible to drift detection forever.
  `scripts/check/frontmatter-rigour.mjs` blocks on this, and `.pipeline/pins.yaml` maps
  each pin key to how its current version is resolved.
- **Nothing auto-consumes `ledger:report`.** Reviewer pruning and writer conditioning are
  manual, by choice — the writer stays uninfluenced by past verdicts. The cost is that the
  loop only closes when you go looking, so the report has to stay readable at a glance.

Vale is a Go binary, not an npm package: `brew install vale`. Missing locally the check
warns and skips; missing in CI it fails.

### The reviewers run locally, never in CI

`pnpm review` uses whatever `claude` is already logged in as. No API budget, no repo
secrets, no CI credentials to rotate. This is a deliberate position: the reviewers and the
human adjudicating them sit in the same place, so a verdict never waits on a round trip to
be judged, and the ledger only ever changes through a working copy.

`.github/workflows/checks.yml` runs the deterministic checks only. It is a backstop for a
push where `pnpm check` was skipped — it needs no secrets, never pushes, and never merges.

Do not add LLM reviewers to CI without revisiting this decision.

## Development

When starting the dev server, use background mode:

```
astro dev --background
```

Manage the background server with `astro dev stop`, `astro dev status`, and `astro dev logs`.

This project uses **pnpm** (see `packageManager` in `package.json`) and the Node version pinned in `.nvmrc` (`nvm use` to match; matches the Vercel deploy environment).

Build check: `pnpm build` (also validates content frontmatter).

## Documentation

Full documentation: https://docs.astro.build and https://starlight.astro.build

- [Adding or managing content](https://docs.astro.build/en/guides/content-collections/)
- [Starlight frontmatter reference](https://starlight.astro.build/reference/frontmatter/)
- [Starlight configuration](https://starlight.astro.build/reference/configuration/)
