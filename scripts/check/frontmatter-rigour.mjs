/**
 * Check 7 — sourcing and staleness trackability.
 *
 * Two obligations the writer is told about and this check actually enforces,
 * because an obligation nothing verifies is a suggestion:
 *
 *   1. Every article declares `sources`. An article that cites nothing cannot be
 *      fact-checked and cannot be re-verified later.
 *   2. An article that asserts an upstream version declares `pins` for it.
 *      `pnpm staleness` diffs pins against upstream; an article that asserts
 *      "hooks landed in 2.1.220" without pinning `claude-code` is invisible to
 *      drift detection forever, and nothing will ever tell you it went stale.
 *
 * The second rule reuses what `check-claims` already found rather than
 * re-scanning — it reads `context.claims`, which `check-claims` publishes.
 * Conceptual articles that assert no versions are never asked for pins.
 */

import { basename } from 'node:path';
import { readNote, rel } from './markdown.mjs';

export const name = 'frontmatter-rigour';

/** Section overviews are navigation, not articles — same carve-out as check-illustration. */
function isOverview(file) {
	return basename(file) === 'index.md' || basename(file) === 'index.mdx';
}

export function run(files, _options = {}, context = {}) {
	const findings = [];
	const claims = context.claims ?? [];

	for (const file of files) {
		if (isOverview(file)) continue;

		const path = rel(file);
		const note = readNote(file);
		const data = note.data ?? {};

		const sources = Array.isArray(data.sources) ? data.sources : [];
		if (sources.length === 0) {
			findings.push({
				check: name,
				sev: 'block',
				file: path,
				line: 1,
				message: 'no `sources` in frontmatter — an article that cites nothing cannot be re-verified',
			});
		}

		const pins = data.pins ?? {};
		const hasPins = typeof pins === 'object' && pins !== null && Object.keys(pins).length > 0;
		if (hasPins) continue;

		const versionClaims = claims.filter((claim) => claim.file === path && claim.kinds.includes('version'));
		if (versionClaims.length === 0) continue;

		const where = versionClaims
			.slice(0, 3)
			.map((claim) => `line ${claim.line}`)
			.join(', ');
		const more = versionClaims.length > 3 ? ` (+${versionClaims.length - 3} more)` : '';

		findings.push({
			check: name,
			sev: 'block',
			file: path,
			line: versionClaims[0].line,
			message:
				`${versionClaims.length} version claim(s) but no \`pins\` declared — ${where}${more}. ` +
				'`pnpm staleness` cannot track this article',
		});
	}

	return { ok: !findings.some((f) => f.sev === 'block'), findings };
}
