/**
 * Check 6 — concreteness.
 *
 * Every article needs at least one code block or Mermaid diagram, and no more
 * than ~400 words of unbroken prose without an example, snippet, diagram, or
 * table. An abstract paragraph that could have been a five-line code block is a
 * defect.
 *
 * Warns rather than blocks: a genuine essay-shaped article is allowed to fail
 * this with `prose_ok: true` in frontmatter. Every use of that opt-out emits a
 * `note` so `ledger:report` can count how often the escape hatch gets pulled —
 * that number is itself a finding.
 */

import { basename } from 'node:path';
import { readNote, rel, tokenize } from './markdown.mjs';

export const name = 'check-illustration';

const MAX_PROSE_WORDS = 400;

const ILLUSTRATIVE = new Set(['fence', 'table', 'image']);

/**
 * Section overviews are navigation, not articles. Exempting them structurally
 * rather than telling them to set `prose_ok` keeps the opt-out counter
 * measuring what it is supposed to measure: real articles ducking the rule.
 */
function isOverview(file) {
	return basename(file) === 'index.md' || basename(file) === 'index.mdx';
}

function wordCount(text) {
	return text.trim() === '' ? 0 : text.trim().split(/\s+/).length;
}

export function run(files) {
	const findings = [];

	for (const file of files) {
		if (isOverview(file)) continue;

		const note = readNote(file);
		const tokens = tokenize(note.body, note.bodyLine);
		const optedOut = note.data?.prose_ok === true;

		if (optedOut) {
			findings.push({
				check: name,
				sev: 'note',
				file: rel(file),
				line: 1,
				message: 'prose_ok: true — concreteness requirement waived',
			});
			continue;
		}

		const illustrations = tokens.filter((t) => ILLUSTRATIVE.has(t.kind));
		const codeOrDiagram = tokens.filter((t) => t.kind === 'fence');

		if (codeOrDiagram.length === 0) {
			findings.push({
				check: name,
				sev: 'warn',
				file: rel(file),
				line: 1,
				message: 'article has no code block or Mermaid diagram',
			});
		}

		// A run of prose ends at anything a reader can look at instead of read.
		let run = 0;
		let runStart = note.bodyLine;

		for (const token of tokens) {
			if (ILLUSTRATIVE.has(token.kind)) {
				run = 0;
				continue;
			}
			if (token.kind === 'comment' || token.kind === 'blank') continue;

			if (run === 0) runStart = token.line;
			run += wordCount(token.text);

			if (run > MAX_PROSE_WORDS) {
				findings.push({
					check: name,
					sev: 'warn',
					file: rel(file),
					line: runStart,
					message: `${run} words of prose with no example, snippet, diagram, or table (limit ${MAX_PROSE_WORDS})`,
				});
				run = 0;
			}
		}

		if (illustrations.length === 0 && codeOrDiagram.length > 0) {
			// Unreachable in practice, but keeps the two counts honest if the
			// illustrative set ever changes.
			findings.push({
				check: name,
				sev: 'note',
				file: rel(file),
				line: 1,
				message: 'illustration set and fence set disagree — check ILLUSTRATIVE',
			});
		}
	}

	return { ok: true, findings };
}
