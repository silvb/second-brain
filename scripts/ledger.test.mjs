import { after, before, beforeEach, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { appendFileSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { append, fold, readAll, ulid } from './ledger.mjs';

let dir;
let path;

before(() => {
	dir = mkdtempSync(join(tmpdir(), 'ledger-test-'));
});

after(() => {
	rmSync(dir, { recursive: true, force: true });
});

beforeEach(() => {
	path = join(dir, `${ulid()}.jsonl`);
});

describe('append', () => {
	it('stamps ts when absent', () => {
		const written = append(path, { id: 'a', status: 'queued' });
		assert.match(written.ts, /^\d{4}-\d{2}-\d{2}T/);
		assert.equal(readAll(path)[0].ts, written.ts);
	});

	it('preserves a caller-supplied ts', () => {
		append(path, { ts: '2026-08-02T09:00:00Z', id: 'a' });
		assert.equal(readAll(path)[0].ts, '2026-08-02T09:00:00Z');
	});

	it('creates missing parent directories', () => {
		const nested = join(dir, 'deep', 'deeper', 'x.jsonl');
		append(nested, { id: 'a' });
		assert.equal(readAll(nested).length, 1);
	});

	it('rejects non-object records', () => {
		assert.throws(() => append(path, 'nope'), TypeError);
		assert.throws(() => append(path, [{ id: 'a' }]), TypeError);
	});

	it('writes one line per record even when values contain newlines', () => {
		append(path, { id: 'a', note: 'line one\nline two' });
		append(path, { id: 'b' });
		assert.deepEqual(
			readAll(path).map((r) => r.id),
			['a', 'b'],
		);
	});
});

describe('readAll', () => {
	it('treats a missing file as an empty ledger', () => {
		assert.deepEqual(readAll(join(dir, 'does-not-exist.jsonl')), []);
	});

	it('drops a truncated final line', () => {
		append(path, { id: 'a' });
		append(path, { id: 'b' });
		appendFileSync(path, '{"id":"c","stat');

		assert.deepEqual(
			readAll(path).map((r) => r.id),
			['a', 'b'],
		);
	});

	it('throws on corruption that is not the final line', () => {
		writeFileSync(path, '{"id":"a"}\nnot json\n{"id":"c"}\n');
		assert.throws(() => readAll(path), /:2: corrupt JSONL record/);
	});
});

describe('fold', () => {
	it('merges records by key, last write wins', () => {
		append(path, { id: 'a', status: 'queued', title: 'Hooks' });
		append(path, { id: 'b', status: 'queued' });
		append(path, { id: 'a', status: 'drafted', pr: 41 });

		const state = fold(path, 'id');
		assert.equal(state.size, 2);
		assert.equal(state.get('a').status, 'drafted');
		assert.equal(state.get('a').pr, 41);
		// Fields only the earlier record set survive the merge.
		assert.equal(state.get('a').title, 'Hooks');
	});

	it('ignores records missing the fold key', () => {
		append(path, { id: 'a', status: 'queued' });
		append(path, { note: 'orphan with no id' });

		assert.deepEqual([...fold(path, 'id').keys()], ['a']);
	});

	it('lets a later record null out a field', () => {
		append(path, { vid: 'v1', agreed: null });
		append(path, { vid: 'v1', agreed: false, note: 'changelog is wrong' });

		assert.equal(fold(path, 'vid').get('v1').agreed, false);
	});

	it('returns an empty map for a missing file', () => {
		assert.equal(fold(join(dir, 'nope.jsonl'), 'id').size, 0);
	});
});

describe('ulid', () => {
	it('is 26 Crockford base32 characters', () => {
		assert.match(ulid(), /^[0-9A-HJKMNP-TV-Z]{26}$/);
	});

	it('sorts lexicographically by time', () => {
		const early = ulid(1_700_000_000_000);
		const late = ulid(1_800_000_000_000);
		assert.ok(early < late);
	});

	it('does not collide within the same millisecond', () => {
		const now = Date.now();
		const ids = new Set(Array.from({ length: 1000 }, () => ulid(now)));
		assert.equal(ids.size, 1000);
	});
});
