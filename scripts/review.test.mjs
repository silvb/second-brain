import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import { normalize, parseArgs } from './review.mjs';

const context = { reviewer: 'voice', run: 'gha-1', pr: 41, slug: 'ai-agentic-coding/x', file: 'x.md' };
const factsContext = { ...context, reviewer: 'facts' };

describe('normalize', () => {
	it('keeps a well-formed verdict intact', () => {
		const { verdict, violations } = normalize(
			{ check: 'forced-joke', sev: 'note', loc: 'x.md:12', claim: 'c', evidence: 'e' },
			context,
		);

		assert.deepEqual(violations, []);
		assert.equal(verdict.sev, 'note');
		assert.equal(verdict.reviewer, 'voice');
		assert.equal(verdict.agreed, null);
		assert.equal(verdict.runner_violations, undefined);
	});

	it('stamps run, pr, slug and a fresh vid from context, not from the reviewer', () => {
		const { verdict } = normalize({ sev: 'note', run: 'attacker', pr: 999, vid: 'spoofed' }, context);

		assert.equal(verdict.run, 'gha-1');
		assert.equal(verdict.pr, 41);
		assert.equal(verdict.slug, 'ai-agentic-coding/x');
		assert.notEqual(verdict.vid, 'spoofed');
	});

	it('downgrades a block from a reviewer that has no block authority', () => {
		const { verdict, violations } = normalize({ sev: 'block', evidence: 'https://example.com' }, context);

		assert.equal(verdict.sev, 'warn');
		assert.match(violations.join(' '), /without authority/);
		assert.match(verdict.runner_violations.join(' '), /without authority/);
	});

	it('lets facts block when it cites a URL', () => {
		const { verdict, violations } = normalize(
			{ sev: 'block', check: 'version-claim', evidence: 'changelog says 1.0.27 — https://example.com/c' },
			factsContext,
		);

		assert.equal(verdict.sev, 'block');
		assert.deepEqual(violations, []);
	});

	it('downgrades a facts block with no URL in evidence', () => {
		const { verdict, violations } = normalize({ sev: 'block', evidence: 'I am confident about this' }, factsContext);

		assert.equal(verdict.sev, 'warn');
		assert.match(violations.join(' '), /without a URL/);
	});

	it('records a reviewer claiming to be someone else', () => {
		const { violations } = normalize({ reviewer: 'facts', sev: 'note' }, context);
		assert.match(violations.join(' '), /claimed reviewer "facts"/);
	});

	it('falls back to note on an unknown severity', () => {
		const { verdict, violations } = normalize({ sev: 'critical' }, context);

		assert.equal(verdict.sev, 'note');
		assert.match(violations.join(' '), /invalid sev "critical"/);
	});

	it('survives a malformed verdict without throwing', () => {
		const { verdict } = normalize(null, context);

		assert.equal(verdict.sev, 'note');
		assert.equal(verdict.check, 'unspecified');
		assert.equal(verdict.loc, 'x.md');
	});
});

describe('parseArgs', () => {
	it('separates value flags, boolean flags, and files', () => {
		const options = parseArgs(['--pr', '41', '--dry-run', 'a.md', '--only', 'voice', 'b.md']);

		assert.equal(options.pr, '41');
		assert.equal(options['dry-run'], true);
		assert.equal(options.only, 'voice');
		assert.deepEqual(options.positional, ['a.md', 'b.md']);
	});

	it('does not swallow a file that follows a boolean flag', () => {
		assert.deepEqual(parseArgs(['--dry-run', 'a.md']).positional, ['a.md']);
	});

	it('rejects an unknown flag rather than treating it as a file', () => {
		assert.throws(() => parseArgs(['--nope']), /unknown flag --nope/);
	});
});
