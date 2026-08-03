#!/usr/bin/env node
/**
 * The review layer.
 *
 * Deterministic checks run first and gate everything: if lint blocks, no model
 * token is spent. Then the three reviewer subagents each look at one article and
 * return structured verdicts, which land in `.pipeline/verdicts.jsonl`.
 *
 * The runner — not the reviewer — decides what a valid verdict is. A reviewer
 * that claims authority it does not have gets its verdict downgraded and the
 * violation recorded, because "only the fact-checker can block" has to be
 * enforced somewhere that a prompt cannot talk its way past.
 *
 *   pnpm review                      every article
 *   pnpm review <file>...            specific articles
 *   pnpm review --pr 41              tag verdicts with a PR number
 *   pnpm review --only voice         one reviewer
 *   pnpm review --dry-run            run the checks, skip the model calls
 */

import { spawnSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

import { append, ulid } from './ledger.mjs';
import { runChecks } from './check/index.mjs';
import { CLAIMS_PATH } from './check/check-claims.mjs';
import { articles, rel, routeFor } from './check/markdown.mjs';

const VERDICTS_PATH = '.pipeline/verdicts.jsonl';
const COMMENT_PATH = '.pipeline/review-comment.md';

const REVIEWERS = {
	facts: {
		tools: 'Read,WebSearch,WebFetch',
		prompt: (file) =>
			`Review the article at ${file}.\n\n` +
			`Your work list is ${CLAIMS_PATH}; read it first and filter it to entries whose "file" is "${file}".\n` +
			`Verify those claims against primary sources. Output only the JSON array of verdicts.`,
	},
	structure: {
		tools: 'Read',
		prompt: (file) =>
			`Review the article at ${file} for structure.\n\n` +
			`Output only the JSON array of verdicts.`,
	},
	voice: {
		tools: 'Read',
		prompt: (file) =>
			`Review the article at ${file} for voice.\n\n` +
			`Read styles/voice.md first. Output only the JSON array of verdicts.`,
	},
};

const SEVERITIES = new Set(['block', 'warn', 'note']);

/**
 * Pull the JSON array out of a model response. Agents are told to emit bare
 * JSON, but a stray fence or a sentence of preamble should cost us a verdict,
 * not the whole run.
 */
function extractVerdicts(text) {
	const trimmed = (text ?? '').trim();
	if (trimmed === '') return [];

	const candidates = [trimmed];

	const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/);
	if (fenced) candidates.push(fenced[1].trim());

	const bare = trimmed.match(/\[[\s\S]*\]/);
	if (bare) candidates.push(bare[0]);

	for (const candidate of candidates) {
		try {
			const parsed = JSON.parse(candidate);
			if (Array.isArray(parsed)) return parsed;
		} catch {
			// try the next candidate
		}
	}

	throw new Error(`could not parse verdicts from reviewer output: ${trimmed.slice(0, 300)}`);
}

function callReviewer(reviewer, file) {
	const { tools, prompt } = REVIEWERS[reviewer];

	const result = spawnSync(
		'claude',
		['-p', prompt(file), '--agent', reviewer, '--allowed-tools', tools, '--output-format', 'json'],
		{ encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], maxBuffer: 32 * 1024 * 1024 },
	);

	if (result.error) throw new Error(`could not run claude: ${result.error.message}`);

	let envelope;
	try {
		envelope = JSON.parse(result.stdout);
	} catch {
		throw new Error(
			`claude did not return JSON (exit ${result.status}): ${(result.stderr || result.stdout || '').trim().slice(0, 300)}`,
		);
	}

	if (envelope.is_error) throw new Error(`reviewer errored: ${envelope.result}`);

	return extractVerdicts(envelope.result);
}

/**
 * Normalise one raw verdict. Returns `{ verdict, violations }` — violations are
 * the runner's own findings about the reviewer, and they get recorded rather
 * than thrown away so `ledger:report` can show which reviewer misbehaves.
 */
export function normalize(raw, context) {
	const violations = [];

	if (raw?.reviewer && raw.reviewer !== context.reviewer) {
		violations.push(`claimed reviewer "${raw.reviewer}"`);
	}

	let sev = raw?.sev;
	if (!SEVERITIES.has(sev)) {
		violations.push(`invalid sev "${sev}"`);
		sev = 'note';
	}

	// Only the fact-checker may block. Style disagreement is not correctness.
	if (sev === 'block' && context.reviewer !== 'facts') {
		violations.push('emitted block without authority — downgraded to warn');
		sev = 'warn';
	}

	// A facts verdict without a citation is not a verdict.
	if (context.reviewer === 'facts' && sev === 'block' && !/https?:\/\//.test(raw?.evidence ?? '')) {
		violations.push('block without a URL in evidence — downgraded to warn');
		sev = 'warn';
	}

	const verdict = {
		ts: new Date().toISOString(),
		vid: ulid(),
		run: context.run,
		pr: context.pr,
		slug: context.slug,
		reviewer: context.reviewer,
		check: raw?.check ?? 'unspecified',
		sev,
		loc: raw?.loc ?? context.file,
		claim: raw?.claim ?? '',
		evidence: raw?.evidence ?? '',
		agreed: null,
	};

	if (violations.length > 0) verdict.runner_violations = violations;

	return { verdict, violations };
}

function renderComment(verdicts) {
	if (verdicts.length === 0) {
		return '## Review\n\nNo verdicts. Deterministic checks passed and all three reviewers returned empty.\n';
	}

	const order = { block: 0, warn: 1, note: 2 };
	const lines = ['## Review', ''];

	const blocking = verdicts.filter((v) => v.sev === 'block').length;
	lines.push(
		blocking > 0
			? `**${blocking} blocking finding(s).** Only \`facts\` can block; resolve these before merging.`
			: 'No blocking findings.',
		'',
		`Run \`pnpm adjudicate\` before merging — every verdict needs an \`agreed\` value.`,
		'',
	);

	for (const reviewer of ['facts', 'structure', 'voice']) {
		const group = verdicts.filter((v) => v.reviewer === reviewer);
		lines.push(`### ${reviewer} — ${group.length} verdict(s)`, '');

		if (group.length === 0) {
			lines.push('_Nothing._', '');
			continue;
		}

		lines.push('| sev | check | location | claim | evidence |', '| --- | --- | --- | --- | --- |');
		for (const v of group.sort((a, b) => order[a.sev] - order[b.sev])) {
			const cell = (s) => String(s ?? '').replace(/\|/g, '\\|').replace(/\n/g, ' ');
			lines.push(`| ${v.sev} | \`${cell(v.check)}\` | \`${cell(v.loc)}\` | ${cell(v.claim)} | ${cell(v.evidence)} |`);
		}
		lines.push('');
	}

	return lines.join('\n');
}

const VALUE_FLAGS = new Set(['--pr', '--only', '--run']);
const BOOL_FLAGS = new Set(['--dry-run', '--skip-external']);

export function parseArgs(args) {
	const options = { positional: [] };

	for (let i = 0; i < args.length; i++) {
		const arg = args[i];
		if (VALUE_FLAGS.has(arg)) options[arg.slice(2)] = args[++i];
		else if (BOOL_FLAGS.has(arg)) options[arg.slice(2)] = true;
		else if (arg.startsWith('--')) throw new Error(`unknown flag ${arg}`);
		else options.positional.push(arg);
	}

	return options;
}

async function main() {
	const options = parseArgs(process.argv.slice(2));

	const dryRun = options['dry-run'] === true;
	const skipExternal = options['skip-external'] === true;
	const pr = options.pr ? Number(options.pr) : null;
	const only = options.only;
	const run = options.run ?? process.env.GITHUB_RUN_ID ?? `local-${ulid().slice(0, 10)}`;

	const files = options.positional.length > 0 ? options.positional.map((f) => resolve(f)) : articles();

	const reviewers = only ? [only] : Object.keys(REVIEWERS);
	for (const reviewer of reviewers) {
		if (!REVIEWERS[reviewer]) {
			console.error(`Unknown reviewer "${reviewer}". Known: ${Object.keys(REVIEWERS).join(', ')}`);
			process.exit(1);
		}
	}

	console.log(`Deterministic checks on ${files.length} file(s)...`);
	const findings = await runChecks(files, { skipExternal });
	const blocking = findings.filter((f) => f.sev === 'block');

	if (blocking.length > 0) {
		console.error(`\n${blocking.length} blocking check finding(s). Reviewers not run.\n`);
		blocking.forEach((f) => console.error(`  ${f.file}:${f.line} [${f.check}] ${f.message}`));
		console.error('\nFix these, then re-run. Run `pnpm check` for the full report.');
		process.exit(1);
	}

	console.log(`Checks passed (${findings.length} non-blocking finding(s)).`);

	if (dryRun) {
		console.log('--dry-run: skipping reviewers.');
		return;
	}

	const accepted = [];

	for (const file of files) {
		const path = rel(file);
		const slug = routeFor(file).replace(/^\/|\/$/g, '');

		for (const reviewer of reviewers) {
			process.stdout.write(`  ${reviewer} → ${path} ... `);

			let raw;
			try {
				raw = callReviewer(reviewer, path);
			} catch (error) {
				console.log('FAILED');
				console.error(`    ${error.message}`);
				continue;
			}

			const context = { reviewer, run, pr, slug, file: path };
			let downgraded = 0;

			for (const item of raw) {
				const { verdict, violations } = normalize(item, context);
				if (violations.length > 0) downgraded++;
				append(VERDICTS_PATH, verdict);
				accepted.push(verdict);
			}

			console.log(`${raw.length} verdict(s)${downgraded > 0 ? `, ${downgraded} corrected by runner` : ''}`);
		}
	}

	writeFileSync(COMMENT_PATH, renderComment(accepted));

	const counts = { block: 0, warn: 0, note: 0 };
	for (const v of accepted) counts[v.sev]++;

	console.log(
		`\n${accepted.length} verdict(s) appended to ${VERDICTS_PATH} ` +
			`(${counts.block} block, ${counts.warn} warn, ${counts.note} note).`,
	);
	console.log(`PR comment written to ${COMMENT_PATH}.`);
	console.log('Run `pnpm adjudicate` to record whether you agree.');
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) await main();
