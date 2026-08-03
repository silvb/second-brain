/**
 * Check 5 — claims.
 *
 * Flags sentences that assert something checkable: a version number, a date, a
 * benchmark figure, or a superlative. Its job is not to gate the build — it
 * writes `.pipeline/claims.json`, the work list the `facts` reviewer reads so it
 * can verify specific sentences instead of re-scanning whole articles.
 *
 * Severity is therefore `warn` at most. `facts` does the blocking.
 */

import { writeFileSync, mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { claimUnits, readNote, rel, stripInlineCode, tokenize } from './markdown.mjs';

export const name = 'check-claims';
export const CLAIMS_PATH = '.pipeline/claims.json';

/**
 * Kept deliberately tight. An over-eager pattern floods the work list, and a
 * fact-checker handed 200 "claims" verifies none of them properly — the check
 * has to earn the reviewer's attention.
 *
 * Bare `all`, `every`, `most` and `often` were tried and cut: they fire on
 * ordinary prose ("most setups", "always know") far more than on real claims.
 * What survives is a superlative attached to an article, or an explicit
 * universal.
 */
const PATTERNS = {
	version: /\bv?\d+\.\d+(?:\.\d+)?\b/,
	date: /\b(?:20\d{2}-\d{2}(?:-\d{2})?|(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*\s+20\d{2})\b/,
	figure: /\b\d[\d,.]*\s*(?:%|x\b|ms\b|GB\b|MB\b|tokens?\b|stars?\b|times faster|times slower)/i,
	superlative:
		/\b(?:best|worst|fastest|slowest|cheapest|priciest|largest|smallest|biggest|greatest|highest|lowest|strongest|weakest|newest|oldest|easiest|hardest|simplest|safest|the most|the least|the first|the only|only way|never|always|no other|unmatched|uniquely)\b/i,
};

const LINK = /\[[^\]]*\]\(\s*<?(?:https?:)\/\//;

/**
 * Split on sentence-ending punctuation followed by whitespace and a capital.
 * Version numbers and abbreviations make a perfect split impossible; erring
 * toward over-long fragments is fine because the fact-checker reads them whole.
 */
function sentences(text) {
	const flat = text.replace(/\n/g, ' ');
	const out = [];
	let start = 0;

	for (let i = 0; i < flat.length; i++) {
		if (!'.!?'.includes(flat[i])) continue;
		const next = flat.slice(i + 1);
		if (!/^\s+["'(]?[A-Z*_`[]/.test(next)) continue;
		// A digit on both sides is a version number, not a full stop.
		if (flat[i] === '.' && /\d/.test(flat[i - 1] ?? '') && /\d/.test(flat[i + 1] ?? '')) continue;
		out.push(flat.slice(start, i + 1).trim());
		start = i + 1;
	}

	const tail = flat.slice(start).trim();
	if (tail) out.push(tail);

	return out.filter(Boolean);
}

/** Which line inside a unit a sentence starts on, for a usable `loc`. */
function lineOf(unit, sentence) {
	const probe = sentence.slice(0, 30);
	const hit = unit.lines.find((token) => token.text.includes(probe));
	return hit?.line ?? unit.line;
}

export function run(files) {
	const findings = [];
	const claims = [];

	for (const file of files) {
		const note = readNote(file);
		const hasSourcesFrontmatter = Array.isArray(note.data?.sources) && note.data.sources.length > 0;

		for (const unit of claimUnits(tokenize(note.body, note.bodyLine))) {
			const blockHasLink = LINK.test(unit.text);

			for (const sentence of sentences(stripInlineCode(unit.text))) {
				const kinds = Object.entries(PATTERNS)
					.filter(([, pattern]) => pattern.test(sentence))
					.map(([kind]) => kind);

				if (kinds.length === 0) continue;

				const line = lineOf(unit, sentence);
				const hasLocalLink = LINK.test(sentence);

				claims.push({
					file: rel(file),
					line,
					unit: unit.kind,
					sentence: sentence.replace(/\s+/g, ' ').trim(),
					kinds,
					hasLocalLink,
					blockHasLink,
					hasSourcesFrontmatter,
				});

				// Sourced somewhere is enough to stay off the findings list — the
				// claim still lands in the work list either way.
				if (hasLocalLink || blockHasLink || hasSourcesFrontmatter) continue;

				findings.push({
					check: name,
					sev: 'warn',
					file: rel(file),
					line,
					message: `unsourced ${kinds.join('/')} claim: "${sentence.slice(0, 120)}"`,
				});
			}
		}
	}

	mkdirSync(dirname(CLAIMS_PATH), { recursive: true });
	writeFileSync(CLAIMS_PATH, `${JSON.stringify(claims, null, '\t')}\n`);

	// `publish` hands the claim list to later checks via the shared context, so
	// frontmatter-rigour can ask "does this article assert a version?" without
	// re-scanning every file.
	return { ok: true, findings, claims, publish: { claims } };
}
