#!/usr/bin/env node
/**
 * The product.
 *
 * Agreement rate per reviewer, per check, and over time — which parts of the
 * review layer a human actually agrees with, and which are theatre.
 *
 * A low agreement rate is a finding about the reviewer, not about the human. A
 * reviewer that fires constantly and is right a third of the time is costing
 * more attention than it saves.
 *
 *   pnpm ledger:report
 *   pnpm ledger:report --json
 */

import { fold, readAll } from './ledger.mjs';
import { articles, readNote, rel } from './check/markdown.mjs';

const VERDICTS_PATH = '.pipeline/verdicts.jsonl';
const TOPICS_PATH = '.pipeline/topics.jsonl';

const DIM = '\x1b[2m';
const BOLD = '\x1b[1m';
const RESET = '\x1b[0m';

function rate(group) {
	const judged = group.filter((v) => v.agreed === true || v.agreed === false);
	const agreed = judged.filter((v) => v.agreed === true).length;

	return {
		total: group.length,
		judged: judged.length,
		open: group.length - judged.length,
		agreed,
		rate: judged.length === 0 ? null : agreed / judged.length,
	};
}

function groupBy(verdicts, key) {
	const groups = new Map();
	for (const verdict of verdicts) {
		const value = typeof key === 'function' ? key(verdict) : verdict[key];
		if (!groups.has(value)) groups.set(value, []);
		groups.get(value).push(verdict);
	}
	return groups;
}

function table(title, groups) {
	const rows = [...groups.entries()]
		.map(([label, group]) => ({ label: String(label), ...rate(group) }))
		.sort((a, b) => b.total - a.total);

	console.log(`\n${BOLD}${title}${RESET}`);

	if (rows.length === 0) {
		console.log(`  ${DIM}no data${RESET}`);
		return;
	}

	const width = Math.max(...rows.map((r) => r.label.length), 8);
	console.log(`  ${'name'.padEnd(width)}  total  judged  open  agreed  rate`);

	for (const row of rows) {
		const pct = row.rate === null ? '   —' : `${(row.rate * 100).toFixed(0).padStart(3)}%`;
		console.log(
			`  ${row.label.padEnd(width)}  ${String(row.total).padStart(5)}  ${String(row.judged).padStart(6)}  ` +
				`${String(row.open).padStart(4)}  ${String(row.agreed).padStart(6)}  ${pct}`,
		);
	}
}

function main() {
	const json = process.argv.includes('--json');
	const verdicts = [...fold(VERDICTS_PATH, 'vid').values()];

	// The concreteness opt-out never enters the ledger — it lives in frontmatter,
	// so it is counted from the articles themselves. How often the escape hatch
	// gets pulled is a signal about the rule, not about any reviewer.
	const proseOptOuts = articles().filter((file) => readNote(file).data?.prose_ok === true);
	const topics = fold(TOPICS_PATH, 'id');

	if (verdicts.length === 0) {
		console.log('No verdicts yet. Run `pnpm review`.');
		return;
	}

	const overall = rate(verdicts);

	if (json) {
		console.log(
			JSON.stringify(
				{
					overall,
					byReviewer: Object.fromEntries([...groupBy(verdicts, 'reviewer')].map(([k, v]) => [k, rate(v)])),
					byCheck: Object.fromEntries([...groupBy(verdicts, 'check')].map(([k, v]) => [k, rate(v)])),
					bySeverity: Object.fromEntries([...groupBy(verdicts, 'sev')].map(([k, v]) => [k, rate(v)])),
					byMonth: Object.fromEntries(
						[...groupBy(verdicts, (v) => String(v.ts).slice(0, 7))].map(([k, v]) => [k, rate(v)]),
					),
					runnerViolations: verdicts.filter((v) => v.runner_violations?.length).length,
					proseOptOuts: proseOptOuts.map(rel),
					topics: topics.size,
					records: readAll(VERDICTS_PATH).length,
				},
				null,
				'\t',
			),
		);
		return;
	}

	console.log(`${BOLD}Verdict ledger${RESET}  ${DIM}${VERDICTS_PATH}${RESET}`);
	console.log(
		`\n${verdicts.length} verdict(s) from ${readAll(VERDICTS_PATH).length} record(s) · ` +
			`${overall.judged} judged, ${overall.open} open` +
			(overall.rate === null ? '' : ` · ${(overall.rate * 100).toFixed(0)}% agreement overall`),
	);

	table('By reviewer', groupBy(verdicts, 'reviewer'));
	table('By check', groupBy(verdicts, 'check'));
	table('By severity', groupBy(verdicts, 'sev'));
	table('By month', groupBy(verdicts, (v) => String(v.ts).slice(0, 7)));

	const reasons = new Map();
	for (const verdict of verdicts) {
		for (const reason of verdict.runner_violations ?? []) {
			reasons.set(reason, (reasons.get(reason) ?? 0) + 1);
		}
	}

	if (reasons.size > 0) {
		console.log(`\n${BOLD}Runner corrections${RESET}  ${DIM}reviewers overreaching their authority${RESET}`);
		for (const [reason, count] of [...reasons].sort((a, b) => b[1] - a[1])) {
			console.log(`  ${String(count).padStart(3)}  ${reason}`);
		}
	}

	console.log(
		`\n${BOLD}Concreteness opt-outs${RESET}  ${proseOptOuts.length} article(s) with \`prose_ok: true\`` +
			(proseOptOuts.length === 0 ? '' : `\n${proseOptOuts.map((f) => `  ${rel(f)}`).join('\n')}`),
	);

	if (overall.open > 0) {
		console.log(`\n${DIM}${overall.open} verdict(s) still open — run \`pnpm adjudicate\`.${RESET}`);
	}
}

main();
