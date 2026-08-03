#!/usr/bin/env node
/**
 * Drift detector.
 *
 * Diffs every article's `pins` against current upstream versions and reports
 * what moved. It opens no issues, edits no files, and schedules nothing — a
 * drift fix needs a human to decide whether an article gets updated, split, or
 * retired, so this prints a list and names the command to run.
 *
 * Also surfaces the two ways an article can be silently untracked: no pins at
 * all, or a `verified` date old enough that nobody has looked in a while.
 *
 *   pnpm staleness
 *   pnpm staleness --stale-after 60
 *   pnpm staleness --json
 */

import { basename, resolve as resolvePath } from 'node:path';
import { pathToFileURL } from 'node:url';

import { articles, readNote, rel } from './check/markdown.mjs';
import { compare, loadRegistry, resolveAll } from './pins.mjs';

const DEFAULT_STALE_AFTER_DAYS = 90;

const BOLD = '\x1b[1m';
const DIM = '\x1b[2m';
const RESET = '\x1b[0m';
const RED = '\x1b[31m';
const YELLOW = '\x1b[33m';
const GREEN = '\x1b[32m';

function daysSince(date, now) {
	if (!date) return null;
	const then = date instanceof Date ? date : new Date(date);
	if (Number.isNaN(then.getTime())) return null;
	return Math.floor((now - then) / 86_400_000);
}

/** Slug the article is reachable at, for the /update-article hint. */
function slugOf(file) {
	return basename(file).replace(/\.mdx?$/, '');
}

export async function survey(files, { registry, staleAfter, now = new Date(), token } = {}) {
	const notes = files
		.filter((file) => basename(file) !== 'index.md' && basename(file) !== 'index.mdx')
		.map((file) => ({ file, note: readNote(file) }));

	const keys = notes.flatMap(({ note }) => Object.keys(note.data?.pins ?? {}));
	const resolved = await resolveAll(keys, registry, { token });

	return notes.map(({ file, note }) => {
		const pins = note.data?.pins ?? {};
		const age = daysSince(note.data?.verified, now);

		const comparisons = Object.entries(pins).map(([key, declared]) => ({
			key,
			declared,
			...compare(declared, resolved.get(key)),
		}));

		return {
			file: rel(file),
			slug: slugOf(file),
			verified: note.data?.verified ?? null,
			ageDays: age,
			untracked: Object.keys(pins).length === 0,
			overdue: age !== null && age > staleAfter,
			pins: comparisons,
			drifted: comparisons.filter((c) => c.state === 'drifted'),
			unknown: comparisons.filter((c) => c.state === 'unknown'),
		};
	});
}

function report(rows, staleAfter) {
	const drifted = rows.filter((row) => row.drifted.length > 0);
	const untracked = rows.filter((row) => row.untracked);
	// Counted independently of drift. An article can be both, and reporting it
	// only under "drifted" makes the overdue count read as zero when it isn't.
	const overdue = rows.filter((row) => row.overdue);

	console.log(`${BOLD}Staleness${RESET}  ${DIM}${rows.length} article(s)${RESET}\n`);

	for (const row of rows) {
		const marks = [];
		if (row.drifted.length > 0) marks.push(`${RED}drifted${RESET}`);
		if (row.untracked) marks.push(`${YELLOW}no pins${RESET}`);
		if (row.overdue) marks.push(`${YELLOW}verified ${row.ageDays}d ago${RESET}`);
		if (marks.length === 0) marks.push(`${GREEN}ok${RESET}`);

		console.log(`${row.file}  ${marks.join(' · ')}`);

		if (row.verified) console.log(`  ${DIM}verified ${String(row.verified).slice(0, 10)}${RESET}`);

		for (const pin of row.pins) {
			if (pin.state === 'drifted') console.log(`  ${RED}${pin.key}${RESET}  ${pin.from} → ${pin.to}`);
			else if (pin.state === 'current') console.log(`  ${DIM}${pin.key}  ${pin.at} (current)${RESET}`);
			else console.log(`  ${YELLOW}${pin.key}${RESET}  unresolved — ${pin.reason}`);
		}

		if (row.untracked) {
			console.log(`  ${DIM}no pins declared — drift cannot be detected for this article${RESET}`);
		}

		console.log();
	}

	console.log(
		`${drifted.length} drifted · ${overdue.length} unverified for over ${staleAfter}d · ${untracked.length} untracked`,
	);

	if (drifted.length > 0) {
		console.log(`\n${BOLD}Worth updating${RESET}`);
		for (const row of drifted) console.log(`  /update-article ${row.slug}`);
	}

	return drifted.length;
}

async function main() {
	const args = process.argv.slice(2);
	const json = args.includes('--json');
	const staleAfterArg = args.indexOf('--stale-after');
	const staleAfter = staleAfterArg === -1 ? DEFAULT_STALE_AFTER_DAYS : Number(args[staleAfterArg + 1]);

	if (!Number.isFinite(staleAfter)) {
		console.error('--stale-after needs a number of days');
		process.exit(1);
	}

	const explicit = args.filter((a, i) => !a.startsWith('--') && args[i - 1] !== '--stale-after');
	const files = explicit.length > 0 ? explicit.map((f) => resolvePath(f)) : articles();

	const registry = loadRegistry();
	const rows = await survey(files, {
		registry,
		staleAfter,
		token: process.env.GITHUB_TOKEN,
	});

	if (json) {
		console.log(JSON.stringify({ staleAfter, rows }, null, '\t'));
		return;
	}

	if (Object.keys(registry).length === 0) {
		console.log(
			`${YELLOW}No resolvers in .pipeline/pins.yaml${RESET} — every pin will report as unresolved.\n`,
		);
	}

	report(rows, staleAfter);
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) await main();
