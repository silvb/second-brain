/**
 * Check 2 — markdownlint.
 *
 * Structural markdown hygiene: heading hierarchy, list style, code fence
 * languages. Scoped to `.md`; `src/content/docs/index.mdx` contains JSX that
 * markdownlint reads as broken HTML.
 */

import { spawnSync } from 'node:child_process';
import { rel } from './markdown.mjs';

export const name = 'lint';

export function run(files) {
	const targets = files.filter((f) => f.endsWith('.md'));
	if (targets.length === 0) return { ok: true, findings: [] };

	const result = spawnSync('./node_modules/.bin/markdownlint-cli2', targets.map(rel), {
		encoding: 'utf8',
		stdio: ['ignore', 'pipe', 'pipe'],
	});

	if (result.error) {
		return {
			ok: false,
			findings: [
				{
					check: name,
					sev: 'block',
					file: 'package.json',
					line: 1,
					message: `could not run markdownlint-cli2: ${result.error.message}`,
				},
			],
		};
	}

	const output = `${result.stdout ?? ''}${result.stderr ?? ''}`;
	const findings = [];

	// markdownlint-cli2 default output: `path:line[:col] <severity> MD0xx/rule-name detail`
	for (const line of output.split('\n')) {
		const match = line.match(/^(.+?):(\d+)(?::\d+)?\s+(?:\w+\s+)?(MD\d+\/\S+)\s*(.*)$/);
		if (!match) continue;
		findings.push({
			check: name,
			sev: 'block',
			file: match[1],
			line: Number(match[2]),
			rule: match[3],
			message: `${match[3]} ${match[4]}`.trim(),
		});
	}

	if (result.status !== 0 && findings.length === 0) {
		findings.push({
			check: name,
			sev: 'block',
			file: 'package.json',
			line: 1,
			message: `markdownlint-cli2 exited ${result.status}: ${output.trim().split('\n').slice(-1)[0]}`,
		});
	}

	return { ok: findings.length === 0, findings };
}
