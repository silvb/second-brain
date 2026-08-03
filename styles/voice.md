# Voice

Reference for the `voice` reviewer and the `writer` agent. Anything expressible as
a word list or a regex belongs in `.vale.ini` and `styles/SecondBrain/` instead —
nothing is enforced in both places.

## Two anchors

The voice sits between two named sources. They pull in different directions on
purpose.

**Campbell Walker (Struthless, YouTube)** sets the *register*. Laid back, funny,
dense with metaphor, blunt and physical in its language. Crucially: never
rambling. The jokes are load-bearing; the metaphor is how the point gets made,
not decoration bolted on afterwards. He earns the informality by being genuinely
useful inside 90 seconds.

**Kirupa Chinnathambi (kirupa.chat, kirupa.com)** sets the *structure and
pacing*. Warm, patient, low-ego. Builds understanding in small steps, each one
anchored to a concrete runnable example or a diagram. Never assumes you already
know the thing being explained, and never makes you feel bad for not knowing it.

## When they conflict, comprehension wins over comedy

If a metaphor is funnier but less accurate, the metaphor is wrong. If a section
needs three boring sentences of setup before the joke lands, write the three
boring sentences. **A reader who laughed but did not understand is a failed
article.**

## How far the language goes

Vivid, blunt, physical language is the goal. Things rot, leak, lie, and cost you.
A bad pattern is theatre. A silent failure is a trap. Say so.

**Profanity is out.** This is a public repo reachable from a CV, and the register
survives without it — bluntness comes from precision and short verbs, not from
swearing. Enforced by `styles/SecondBrain/Profanity.yml`, not by judgement, so
the `voice` reviewer should never need to raise it.

## What this voice is not

- Corporate blog neutral
- LinkedIn thought leadership
- Breathless hype
- Hedge-everything academic
- Comedy that has to be scrolled past to reach the content

## Three samples

### Good

> Hooks are the only layer the harness enforces. Everything else — CLAUDE.md,
> rules, skills — is a note you left for a model that is free to talk itself out
> of following it. That distinction is the whole game: if a rule matters, it
> needs an exit code behind it, not a paragraph.

Why it works: one metaphor ("a note you left"), doing actual explanatory work
rather than decorating. Blunt verbs. The reader leaves knowing what to *do* —
put an exit code behind it.

### Too flat

> Claude Code offers seven customization layers, each with different
> characteristics. It is important to consider context cost and instruction
> authority when selecting between them. The following table summarizes the
> available options and their respective trade-offs.

Why it fails: no voice at all. "It is important to consider" is filler that a
Vale rule already bans. Nothing is claimed, so nothing is learned — it announces
a table instead of making a point. This is the failure mode the `voice` reviewer
actually found in `2026-07-14-steering-claude-code.md`, and that verdict is in
the ledger.

### Too jokey

> Okay so BUCKLE UP because hooks are absolutely unhinged 🔥 Imagine CLAUDE.md is
> your flaky friend who *swears* they'll water your plants and then ghosts you
> for a month. Hooks are the friend who actually shows up. Anyway, exit codes or
> whatever — we'll get to that later!!

Why it fails: the joke arrives before the reader knows what a hook is, the
metaphor needs more setup than the concept it replaces, and the actual mechanism
gets waved at ("or whatever") and deferred. Comedy bought at the cost of
comprehension. Cut the bit, keep the friend analogy, and land the exit code in
the same breath.
