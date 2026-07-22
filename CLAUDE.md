# Second Brain

A personal knowledge base for Silvio, published as an Astro Starlight docs site.
Topics: AI agentic coding, product engineering, fitness, music.

## Structure

- Knowledge lives in `src/content/docs/<topic>/` as markdown files. Topics: `ai-agentic-coding/`, `product-engineering/`, `fitness/`, `music/`; the sidebar autogenerates from the folders (`astro.config.mjs`).
- Note-writing conventions are in the path-scoped rule `.claude/rules/notes.md` (loads when editing `src/content/docs/**`) and `src/content/docs/reference-note-template.md`.
- Skills that extend the knowledge base (e.g. `/ai-news`) live in `.claude/skills/<name>/SKILL.md`.
- A `PostToolUse` hook (`.claude/hooks/validate-note.sh`) validates note frontmatter on every edit under `src/content/docs/`.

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
