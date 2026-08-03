# .pipeline

Append-only JSONL ledgers. **Committed on purpose** — the verdict ledger is the
product of this repo's review pipeline, not a build artifact.

| File | Folded by | Written by |
| --- | --- | --- |
| `topics.jsonl` | `id` | the watcher and writer (M2) |
| `verdicts.jsonl` | `vid` | `pnpm review` (agents) and `pnpm adjudicate` (human) |
| `claims.json` | — | `pnpm check`; gitignored, regenerated every run |
| `review-comment.md` | — | `pnpm review`; gitignored, regenerated every run — paste it on the PR |

Everything here is written locally. The reviewers never run in CI, so there is no
artifact to pull and no bot with write access to this directory.

## Rules

- **Never rewrite a line.** Updating a record means appending a new one with the
  same key. `scripts/ledger.mjs` folds them on read, last write wins. The history
  of how a record reached its current state is the point.
- **`agreed` is written by a human and only by a human.** It is what turns model
  output into a dataset about which reviewers are worth running. It cannot be
  backfilled — a verdict skipped today stays open until someone comes back to it.
- **Only `reviewer: "facts"` may emit `sev: "block"`.** `scripts/review.mjs`
  enforces this and records the violation when a reviewer tries.

## Reading it

```bash
pnpm ledger:report          # agreement rate per reviewer, per check, over time
pnpm ledger:report --json   # same, machine-readable
```
