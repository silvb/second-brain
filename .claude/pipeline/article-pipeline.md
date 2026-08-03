# Shared article pipeline

The tail every authoring skill runs after its own opening phase. `/ai-news`,
`/extend-article` and `/update-article` all end here, so it lives in one file
rather than being copied three times and drifting apart.

Not a skill — do not invoke it. The skills read it and follow it.

## Inputs

The calling skill arrives with:

| | |
|---|---|
| `FILE` | path to the article the `writer` agent produced or edited |
| `TOPIC_ID` | the `topics.jsonl` id, if the run started from a topic |
| `MODE` | `new`, `extend`, or `update` |

## 1. Deterministic checks

```bash
pnpm check <FILE>
```

Blockers must be fixed before anything else happens. Reviewers cost model tokens;
lint does not, so nothing downstream runs behind a failing check.

Fix them yourself where they are mechanical — a missing fence language, a Vale
casing hit, a broken internal link. Send it back to the `writer` agent when the
fix is editorial: a missing `sources` entry, an absent `pin`, no code block in
the whole article. Re-run until clean.

Warnings do not block. Read them anyway — an unsourced-claim warning is a
prediction of what `facts` is about to say.

## 2. Branch, commit, draft PR

```bash
git checkout -b article/<slug>
git add <FILE> .pipeline/topics.jsonl
git commit
gh pr create --draft --title "<article title>" --body "<one paragraph on what it covers and why now>"
```

Draft, deliberately. The article is not ready for a merge decision until it has
been reviewed and the verdicts adjudicated.

Commit only the article and the ledgers. Never commit `.pipeline/claims.json` or
`.pipeline/review-comment.md` — both are gitignored and regenerated per run.

## 3. Review

```bash
pnpm review --pr <n> <FILE>
```

Appends verdicts to `.pipeline/verdicts.jsonl` and writes
`.pipeline/review-comment.md`.

The runner enforces the authority rules, not the reviewers: only `facts` may
block, and a `block` without a URL in `evidence` is downgraded. If the run
reports "corrected by runner", a reviewer overreached — that is worth mentioning
to the human, because it is a defect in the reviewer, not in the article.

## 4. One revision, if `facts` blocked

If and only if there are `sev: block` verdicts:

1. Hand the blocking verdicts and their cited evidence back to the `writer` agent
   in `update` mode. Fix exactly what was blocked.
2. Re-run **`facts` only** — `structure` and `voice` already passed on prose that
   did not change:

   ```bash
   pnpm review --only facts --pr <n> <FILE>
   ```

3. **Stop there.** A block that survives one revision goes to the human. Do not
   loop: a reviewer that is itself wrong can otherwise drive several rewrites of
   correct prose before anyone sees it.

Each `pnpm review` mints a fresh `run` id, so the pre-fix and post-fix verdicts
stay distinguishable in the ledger by run ordering.

## 5. Post the review comment

```bash
gh pr comment <n> --body-file .pipeline/review-comment.md
```

## 6. Hand back to the human

Stop here and report. State: the PR number and URL, how many verdicts each
reviewer raised, whether anything blocked and whether the revision cleared it,
and anything the `writer` could not verify.

Then tell them what is left, which only they can do:

```bash
pnpm adjudicate <n>   # record whether each reviewer was right
gh pr ready <n>
gh pr merge <n>
```

**Never merge. Never mark ready. Never write `agreed`.** A human merges every PR
— that gate is the point of the whole design, and `agreed` is the one field an
agent must never touch, because it is the label that makes the ledger a dataset
instead of a pile of model output.

## 7. After the merge

Once the human confirms the merge, append the closing record:

```jsonc
// .pipeline/topics.jsonl
{"id": "<TOPIC_ID>", "status": "merged", "slug": "ai-agentic-coding/<slug>", "pr": <n>}
```
