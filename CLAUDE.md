# Second Brain

A personal knowledge base for Silvio, published as an Astro Starlight docs site.
Topics: AI agentic coding, product engineering, fitness, music.

## Structure

- Knowledge lives in `src/content/docs/<topic>/` as markdown files, one note per idea, kebab-case filenames.
- Topics: `ai-agentic-coding/`, `product-engineering/`, `fitness/`, `music/`. Each has an `index.md` overview (`sidebar.order: 0`); the sidebar autogenerates from the folders (`astro.config.mjs`).
- New notes follow `src/content/docs/reference-note-template.md`: frontmatter with `title` + `description`, a one-paragraph summary, key points, and a dated **Sources** section.
- Adding a new topic = new folder + `index.md` + a sidebar entry in `astro.config.mjs`.

## Knowledge conventions

- Synthesize, don't paste. Notes capture what was learned; sources are linked with access dates.
- Fast-moving topics (AI tooling) must date their claims — prefer "as of YYYY-MM" phrasing.
- Skills that extend the knowledge base (e.g. `/ai-news`) live in `.claude/commands/`.

## Development

When starting the dev server, use background mode:

```
astro dev --background
```

Manage the background server with `astro dev stop`, `astro dev status`, and `astro dev logs`.

Build check: `npm run build` (also validates content frontmatter).

## Documentation

Full documentation: https://docs.astro.build and https://starlight.astro.build

- [Adding or managing content](https://docs.astro.build/en/guides/content-collections/)
- [Starlight frontmatter reference](https://starlight.astro.build/reference/frontmatter/)
- [Starlight configuration](https://starlight.astro.build/reference/configuration/)
