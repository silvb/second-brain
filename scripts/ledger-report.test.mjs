import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import { topicSelection } from './ledger-report.mjs';

/** Build the folded Map that `fold(TOPICS_PATH, 'id')` would produce. */
function topics(...records) {
	return new Map(records.map((r) => [r.id, r]));
}

describe('topicSelection', () => {
	it('counts how often the top-ranked candidate was picked', () => {
		const result = topicSelection(
			topics(
				{ id: 'a', run: 'r1', rank: 1, status: 'picked' },
				{ id: 'b', run: 'r1', rank: 2, status: 'passed' },
				{ id: 'c', run: 'r1', rank: 3, status: 'passed' },
				{ id: 'd', run: 'r2', rank: 1, status: 'passed' },
				{ id: 'e', run: 'r2', rank: 2, status: 'picked' },
			),
		);

		assert.equal(result.runs, 2);
		assert.equal(result.tookTopRanked, 1);
		assert.deepEqual(result.byRank, { 1: 1, 2: 1 });
	});

	it('ignores a run where nothing was picked yet', () => {
		const result = topicSelection(
			topics(
				{ id: 'a', run: 'r1', rank: 1, status: 'passed' },
				{ id: 'b', run: 'r1', rank: 2, status: 'passed' },
			),
		);

		assert.equal(result.runs, 0);
		assert.equal(result.tookTopRanked, 0);
	});

	it('ignores records with no rank, such as later status updates', () => {
		const result = topicSelection(
			topics(
				{ id: 'a', run: 'r1', rank: 1, status: 'picked' },
				// A folded record that has since gained `merged` keeps its rank, so
				// it still counts; one that never had a rank does not.
				{ id: 'z', status: 'drafted' },
			),
		);

		assert.equal(result.runs, 1);
	});

	it('counts merged topics across all runs', () => {
		const result = topicSelection(
			topics(
				{ id: 'a', run: 'r1', rank: 1, status: 'merged' },
				{ id: 'b', run: 'r1', rank: 2, status: 'passed' },
				{ id: 'c', run: 'r2', rank: 1, status: 'picked' },
			),
		);

		assert.equal(result.merged, 1);
	});

	it('returns zeroes for an empty ledger rather than dividing by zero', () => {
		assert.deepEqual(topicSelection(new Map()), {
			runs: 0,
			tookTopRanked: 0,
			byRank: {},
			merged: 0,
		});
	});
});
