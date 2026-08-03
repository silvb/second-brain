#!/usr/bin/env node
/**
 * Deterministic checks. Anything a linter can catch must be caught here, before
 * a single model token is spent.
 *
 * Order is cheapest-and-most-fundamental first: a schema violation makes every
 * later finding noise. Exits non-zero if anything blocks, which is what gates
 * the LLM reviewers in `scripts/review.mjs` and in CI.
 *
 *   pnpm check                 all articles
 *   pnpm check <file>...       specific files
 *   pnpm check --skip-external skip network calls in the link checker
 */

import { resolve } from 'node:path';
import { articles, rel } from './markdown.mjs';

import * as frontmatter from './frontmatter.mjs';
import * as lint from './lint.mjs';
import * as links from './check-links.mjs';
import * as vale from './vale.mjs';
import * as claims from './check-claims.mjs';
import * as illustration from './check-illustration.mjs';
import * as rigour from './frontmatter-rigour.mjs';

// Order is load-bearing. Cheapest and most fundamental first — a schema
// violation makes every later finding noise — and `rigour` runs after `claims`
// because it consumes what `claims` detected rather than re-scanning.
const CHECKS = [frontmatter, lint, links, vale, claims, illustration, rigour];

const SEVERITY_ORDER = { block: 0, warn: 1, note: 2 };
const LABEL = { block: 'BLOCK', warn: ' warn', note: ' note' };

/**
 * `context` is passed to every check and carries whatever earlier checks chose
 * to publish. It exists so a check can build on another's work without either
 * re-doing the scan or importing the other's internals — `check-claims` deposits
 * its claim list, `frontmatter-rigour` reads it.
 */
export async function runChecks(files, options = {}) {
	const findings = [];
	const context = {};

	for (const check of CHECKS) {
		const result = await check.run(files, options, context);
		findings.push(...result.findings);
		if (result.publish) Object.assign(context, result.publish);
	}

	return findings;
}

function report(findings) {
	const byFile = new Map();
	for (const finding of findings) {
		if (!byFile.has(finding.file)) byFile.set(finding.file, []);
		byFile.get(finding.file).push(finding);
	}

	for (const [file, group] of [...byFile.entries()].sort()) {
		console.log(`\n${file}`);
		group
			.sort((a, b) => SEVERITY_ORDER[a.sev] - SEVERITY_ORDER[b.sev] || a.line - b.line)
			.forEach((f) => console.log(`  ${LABEL[f.sev]}  ${String(f.line).padStart(4)}  [${f.check}] ${f.message}`));
	}

	const counts = { block: 0, warn: 0, note: 0 };
	for (const finding of findings) counts[finding.sev]++;

	console.log(
		`\n${counts.block} blocking, ${counts.warn} warning, ${counts.note} note across ${byFile.size} file(s).`,
	);

	return counts;
}

async function main() {
	const args = process.argv.slice(2);
	const skipExternal = args.includes('--skip-external');
	const explicit = args.filter((a) => !a.startsWith('--')).map((a) => resolve(a));
	const files = explicit.length > 0 ? explicit : articles();

	if (files.length === 0) {
		console.error('No articles to check.');
		process.exit(1);
	}

	console.log(`Checking ${files.length} file(s):`);
	files.forEach((f) => console.log(`  ${rel(f)}`));

	const findings = await runChecks(files, { skipExternal });
	const counts = report(findings);

	console.log(`Claim work list written to ${claims.CLAIMS_PATH}.`);
	process.exit(counts.block > 0 ? 1 : 0);
}

if (import.meta.url === `file://${process.argv[1]}`) await main();
