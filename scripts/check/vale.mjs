/**
 * Check 4 — Vale.
 *
 * Everything about the voice that can be expressed as a word list or a regex
 * lives here rather than in prose the writer is asked to remember. Judgement
 * calls belong to the `voice` reviewer; nothing goes in both places.
 *
 * Vale is a Go binary, not an npm package. Missing locally, we warn and skip so
 * a fresh clone still runs the rest of the pipeline; missing in CI, we fail,
 * because a silently skipped style gate is worse than no gate.
 */

import { spawnSync } from 'node:child_process';
import { rel } from './markdown.mjs';

export const name = 'vale';

const SEVERITY = { error: 'block', warning: 'warn', suggestion: 'note' };

export function run(files) {
	const targets = files.filter((f) => f.endsWith('.md'));
	if (targets.length === 0) return { ok: true, findings: [] };

	const result = spawnSync('vale', ['--output=JSON', '--no-exit', ...targets.map(rel)], {
		encoding: 'utf8',
		stdio: ['ignore', 'pipe', 'pipe'],
	});

	if (result.error?.code === 'ENOENT') {
		const missing = {
			check: name,
			file: 'package.json',
			line: 1,
			message: 'vale is not installed — `brew install vale` (https://vale.sh/docs/install)',
		};

		return process.env.CI
			? { ok: false, findings: [{ ...missing, sev: 'block' }] }
			: { ok: true, findings: [{ ...missing, sev: 'warn' }] };
	}

	let report;
	try {
		report = JSON.parse(result.stdout || '{}');
	} catch {
		return {
			ok: false,
			findings: [
				{
					check: name,
					sev: 'block',
					file: 'package.json',
					line: 1,
					message: `vale produced unparseable output: ${(result.stderr || result.stdout || '').trim().slice(0, 200)}`,
				},
			],
		};
	}

	// A config or style error comes back as a single alert object rather than the
	// usual `{ path: [alerts] }` map. Left unhandled this reads as "no findings",
	// which is how a broken style gate stays broken for weeks.
	if (report.Code && report.Text) {
		return {
			ok: false,
			findings: [
				{
					check: name,
					sev: 'block',
					file: '.vale.ini',
					line: report.Line || 1,
					message: `vale ${report.Code}: ${report.Text.split('\n').filter(Boolean).slice(1).join(' ')}`,
				},
			],
		};
	}

	const findings = [];
	for (const [file, alerts] of Object.entries(report)) {
		for (const alert of alerts) {
			findings.push({
				check: name,
				sev: SEVERITY[alert.Severity] ?? 'note',
				file,
				line: alert.Line,
				rule: alert.Check,
				message: `${alert.Check}: ${alert.Message}`,
			});
		}
	}

	return { ok: !findings.some((f) => f.sev === 'block'), findings };
}
