#!/usr/bin/env node
/**
 * Pull verdicts produced by a CI run into the local ledger.
 *
 * CI is deliberately read-only: it uploads `verdicts.jsonl` as a workflow
 * artifact instead of pushing a bot commit to the PR branch. So the flow is
 * pull, adjudicate, commit once — no bot commits, no re-triggered workflows, and
 * the ledger only ever changes through a human's hands.
 *
 * Deduped by `vid`, so running it twice is harmless.
 *
 *   pnpm ledger:pull 41
 */

import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { append, readAll } from './ledger.mjs';

const VERDICTS_PATH = '.pipeline/verdicts.jsonl';
const ARTIFACT = 'verdicts';

function gh(args, { allowFailure = false } = {}) {
	const result = spawnSync('gh', args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });

	if (result.error?.code === 'ENOENT') {
		console.error('gh is not installed — https://cli.github.com');
		process.exit(1);
	}

	if (result.status !== 0 && !allowFailure) {
		console.error(`gh ${args.join(' ')} failed:\n${(result.stderr || result.stdout).trim()}`);
		process.exit(1);
	}

	return result;
}

function latestRunId(pr) {
	const head = JSON.parse(gh(['pr', 'view', String(pr), '--json', 'headRefName']).stdout).headRefName;

	const runs = JSON.parse(
		gh(['run', 'list', '--branch', head, '--workflow', 'review.yml', '--limit', '10', '--json', 'databaseId,status,conclusion'])
			.stdout,
	);

	const finished = runs.find((r) => r.status === 'completed');
	if (!finished) {
		console.error(`No completed review.yml run for PR ${pr} (branch ${head}).`);
		process.exit(1);
	}

	return finished.databaseId;
}

function main() {
	const pr = Number(process.argv[2]);

	if (!Number.isInteger(pr)) {
		console.error('Usage: pnpm ledger:pull <pr>');
		process.exit(1);
	}

	const runId = latestRunId(pr);
	const dir = mkdtempSync(join(tmpdir(), 'ledger-pull-'));

	try {
		gh(['run', 'download', String(runId), '--name', ARTIFACT, '--dir', dir]);

		const downloaded = join(dir, 'verdicts.jsonl');
		if (!existsSync(downloaded)) {
			console.error(`Artifact "${ARTIFACT}" did not contain verdicts.jsonl.`);
			process.exit(1);
		}

		const known = new Set(readAll(VERDICTS_PATH).map((r) => r.vid));
		const incoming = readFileSync(downloaded, 'utf8')
			.split('\n')
			.filter(Boolean)
			.map((line) => JSON.parse(line));

		let added = 0;
		for (const verdict of incoming) {
			if (known.has(verdict.vid)) continue;
			append(VERDICTS_PATH, verdict);
			known.add(verdict.vid);
			added++;
		}

		console.log(
			`Run ${runId}: ${incoming.length} verdict(s) in artifact, ${added} new, ${incoming.length - added} already present.`,
		);
		if (added > 0) console.log('Run `pnpm adjudicate ' + pr + '` next.');
	} finally {
		rmSync(dir, { recursive: true, force: true });
	}
}

main();
