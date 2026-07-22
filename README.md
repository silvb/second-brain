# Second Brain

A personal knowledge base built with [Astro Starlight](https://starlight.astro.build), organized by topic:

- **AI agentic coding** — `src/content/docs/ai-agentic-coding/`
- **Product engineering** — `src/content/docs/product-engineering/`
- **Fitness** — `src/content/docs/fitness/`
- **Music** — `src/content/docs/music/`

Knowledge is captured as markdown notes (one note per idea) following the
[note template](src/content/docs/reference-note-template.md). The site sidebar
autogenerates from the topic folders.

## Commands

This project uses [pnpm](https://pnpm.io) and the Node version pinned in
`.nvmrc` (run `nvm use` to match it).

| Command            | Action                                     |
| :----------------- | :----------------------------------------- |
| `pnpm install`     | Install dependencies                       |
| `pnpm dev`         | Start local dev server at `localhost:4321` |
| `pnpm build`       | Build the production site to `./dist/`     |
| `pnpm preview`     | Preview the build locally                  |

## Skills

Claude Code skills that extend the knowledge base live in `.claude/skills/`:

- **`/ai-news`** — spawns research subagents to scan the latest in AI agentic
  coding (Claude Code focus), presents 3 topic headlines, then produces a
  sourced deep dive on the chosen one.

## Deployment

Deployed on Vercel — Astro is zero-config there (`vercel` to deploy a preview,
`vercel --prod` for production).
