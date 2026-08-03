/**
 * Check 1 — frontmatter schema.
 *
 * Delegates to `astro sync`, which loads the docs collection through the real
 * `src/content.config.ts` and validates every entry against the zod schema.
 * Duplicating the schema here would let the two drift apart, and the copy that
 * does not gate the build is the one that would rot.
 */

import { spawnSync } from 'node:child_process';

export const name = 'frontmatter';

// Astro reports the offending file in a `Location:` line and each field on its
// own `**field**: ...` line. Good enough to turn one crash into per-file findings.
const LOCATION = /^\s*(\/.+\.mdx?):\d+:\d+\s*$/gm;

export function run() {
	const result = spawnSync('./node_modules/.bin/astro', ['sync'], {
		encoding: 'utf8',
		stdio: ['ignore', 'pipe', 'pipe'],
	});

	if (result.status === 0) return { ok: true, findings: [] };

	const output = `${result.stdout ?? ''}${result.stderr ?? ''}`;
	const files = [...output.matchAll(LOCATION)].map((m) => m[1]);
	const detail = output
		.split('\n')
		.filter((line) => /^\s*\S+\*\*:\s/.test(line) || /Expected type/.test(line))
		.map((line) => line.trim().replace(/\*\*/g, ''))
		.join('; ');

	if (files.length === 0) {
		return {
			ok: false,
			findings: [
				{
					check: name,
					sev: 'block',
					file: 'src/content.config.ts',
					line: 1,
					message: `astro sync failed: ${detail || output.trim().split('\n').slice(-1)[0]}`,
				},
			],
		};
	}

	return {
		ok: false,
		findings: files.map((file) => ({
			check: name,
			sev: 'block',
			file,
			line: 1,
			message: `frontmatter does not match the docs schema: ${detail}`,
		})),
	};
}
