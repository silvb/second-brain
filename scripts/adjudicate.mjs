#!/usr/bin/env node
/**
 * The only human-authored write to the ledger.
 *
 * Walks every verdict whose `agreed` is still null and asks whether the reviewer
 * was right. That answer is the entire point of the pipeline: it is what turns a
 * pile of model output into a dataset about which reviewers are worth running.
 *
 * `agreed` is never set by an agent and cannot be backfilled — a verdict you
 * skip today stays open until you come back to it.
 *
 *   pnpm adjudicate            everything unadjudicated
 *   pnpm adjudicate 41         only verdicts from PR 41
 */

import { createInterface } from 'node:readline/promises';
import { stdin, stdout } from 'node:process';

import { append, fold } from './ledger.mjs';

const VERDICTS_PATH = '.pipeline/verdicts.jsonl';

const BOLD = '\x1b[1m';
const DIM = '\x1b[2m';
const RESET = '\x1b[0m';
const COLOUR = { block: '\x1b[31m', warn: '\x1b[33m', note: '\x1b[36m' };

function pending(pr) {
	return [...fold(VERDICTS_PATH, 'vid').values()]
		.filter((v) => v.agreed === null || v.agreed === undefined)
		.filter((v) => pr === null || v.pr === pr)
		.sort((a, b) => String(a.vid).localeCompare(String(b.vid)));
}

function show(verdict, index, total) {
	const colour = COLOUR[verdict.sev] ?? '';
	console.log(`\n${DIM}── ${index + 1}/${total} ─────────────────────────────────────${RESET}`);
	console.log(`${colour}${BOLD}${verdict.sev.toUpperCase()}${RESET}  ${BOLD}${verdict.reviewer}${RESET} · ${verdict.check}`);
	console.log(`${DIM}${verdict.loc}${RESET}`);
	if (verdict.claim) console.log(`\n  ${verdict.claim}`);
	if (verdict.evidence) console.log(`\n  ${DIM}evidence:${RESET} ${verdict.evidence}`);
	if (verdict.runner_violations?.length) {
		console.log(`\n  ${DIM}runner corrected:${RESET} ${verdict.runner_violations.join('; ')}`);
	}
}

async function main() {
	const arg = process.argv[2];
	const pr = arg === undefined ? null : Number(arg);

	if (arg !== undefined && Number.isNaN(pr)) {
		console.error(`"${arg}" is not a PR number. Usage: pnpm adjudicate [pr]`);
		process.exit(1);
	}

	const queue = pending(pr);

	if (queue.length === 0) {
		console.log(pr === null ? 'Nothing to adjudicate.' : `Nothing to adjudicate for PR ${pr}.`);
		return;
	}

	console.log(`${queue.length} verdict(s) awaiting judgement.`);
	console.log(`${DIM}y = the reviewer was right · n = the reviewer was wrong · s = skip · q = stop${RESET}`);

	const rl = createInterface({ input: stdin, output: stdout });
	let agreed = 0;
	let disagreed = 0;
	let skipped = 0;

	try {
		for (const [index, verdict] of queue.entries()) {
			show(verdict, index, queue.length);

			let answer = '';
			while (!['y', 'n', 's', 'q'].includes(answer)) {
				answer = (await rl.question('\n  agree? [y/n/s/q] ')).trim().toLowerCase();
			}

			if (answer === 'q') {
				console.log('\nStopped. Remaining verdicts stay open.');
				break;
			}

			if (answer === 's') {
				skipped++;
				continue;
			}

			const note = (await rl.question('  note (optional): ')).trim();
			const record = { vid: verdict.vid, agreed: answer === 'y' };
			if (note) record.note = note;

			append(VERDICTS_PATH, record);
			if (answer === 'y') agreed++;
			else disagreed++;
		}
	} finally {
		rl.close();
	}

	console.log(`\n${agreed} agreed, ${disagreed} disagreed, ${skipped} skipped.`);
	console.log('Run `pnpm ledger:report` to see the agreement rates.');
}

await main();
