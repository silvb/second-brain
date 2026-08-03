---
paths:
  - "src/content/docs/**"
---

Conventions for knowledge notes (see also `src/content/docs/reference-note-template.md`):

- One note per idea; kebab-case filenames. News digests and other time-anchored notes get a date prefix: `2026-07-14-<slug>.md`.
- Frontmatter must have `title` and `description` (one-line summary for search/link previews).
- Synthesize, don't paste — capture what was learned; link raw material in a **Sources** section with access dates (`— accessed YYYY-MM-DD`).
- Fast-moving topics (AI tooling) must date their claims — prefer "as of YYYY-MM" phrasing.
- Topic `index.md` overview pages keep `sidebar.order: 0` and `sidebar.label: Overview`.
- Scope is `ai-agentic-coding/` only. New topics are out of scope — the pipeline's checks and reviewers are built around this one folder.
