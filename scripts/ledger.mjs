/**
 * Append-only JSONL ledgers.
 *
 * Records are never rewritten. Updating a record means appending a new one with
 * the same key; `fold` merges them in file order, last write wins. The history
 * of how a record got to its current state is the point, not a side effect.
 */

import { closeSync, existsSync, mkdirSync, openSync, readFileSync, writeSync } from 'node:fs';
import { randomBytes } from 'node:crypto';
import { dirname } from 'node:path';

const CROCKFORD = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';

/**
 * Sortable 26-char identifier: 48 bits of millisecond timestamp followed by 80
 * bits of randomness, Crockford base32. Same shape as a ULID, no dependency.
 */
export function ulid(now = Date.now()) {
	let time = '';
	let t = now;
	for (let i = 0; i < 10; i++) {
		time = CROCKFORD[t % 32] + time;
		t = Math.floor(t / 32);
	}

	const bytes = randomBytes(16);
	let random = '';
	for (let i = 0; i < 16; i++) random += CROCKFORD[bytes[i] % 32];

	return time + random;
}

/**
 * Append one record as a single line. `ts` is stamped if absent. One `writeSync`
 * of a short line to an append handle is atomic enough for our single-writer
 * usage; a crash mid-write leaves a truncated final line, which `readAll` drops.
 */
export function append(path, record) {
	if (record === null || typeof record !== 'object' || Array.isArray(record)) {
		throw new TypeError('ledger.append expects a plain object record');
	}

	const withTs = 'ts' in record ? record : { ts: new Date().toISOString(), ...record };
	const line = JSON.stringify(withTs) + '\n';

	mkdirSync(dirname(path), { recursive: true });
	const fd = openSync(path, 'a');
	try {
		writeSync(fd, line);
	} finally {
		closeSync(fd);
	}

	return withTs;
}

/**
 * Read every record. A missing file is an empty ledger. A parse failure on the
 * *final* line is dropped silently — that is a crash mid-append. A parse failure
 * anywhere else is real corruption and throws, because silently skipping it
 * would quietly change the folded state.
 */
export function readAll(path) {
	if (!existsSync(path)) return [];

	const lines = readFileSync(path, 'utf8').split('\n');
	// A well-formed file ends in a newline, so the last element is the empty
	// string. Anything else there is a partial write.
	const trailing = lines.pop();

	const records = lines.map((line, index) => {
		try {
			return JSON.parse(line);
		} catch (cause) {
			throw new Error(`${path}:${index + 1}: corrupt JSONL record`, { cause });
		}
	});

	if (trailing !== '') {
		try {
			records.push(JSON.parse(trailing));
		} catch {
			// Truncated final line from an interrupted append. Drop it.
		}
	}

	return records;
}

/**
 * Fold the ledger into current state: a Map of key value -> merged record.
 * Records without the key are ignored — they cannot be addressed or updated.
 */
export function fold(path, key) {
	const state = new Map();

	for (const record of readAll(path)) {
		const id = record?.[key];
		if (id === undefined || id === null) continue;
		state.set(id, Object.assign(state.get(id) ?? {}, record));
	}

	return state;
}
