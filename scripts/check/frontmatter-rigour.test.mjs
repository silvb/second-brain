import { after, before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { run } from './frontmatter-rigour.mjs';
import { rel } from './markdown.mjs';

let dir;

before(() => {
	dir = mkdtempSync(join(tmpdir(), 'rigour-test-'));
});

after(() => {
	rmSync(dir, { recursive: true, force: true });
});

function fixture(name, frontmatter) {
	const path = join(dir, name);
	writeFileSync(path, `---\n${frontmatter}\n---\n\nBody.\n`);
	return path;
}

const SOURCED = 'title: T\ndescription: D\nsources:\n  - url: https://example.com\n    accessed: 2026-08-01';

describe('sources', () => {
	it('blocks an article with no sources', () => {
		const { ok, findings } = run([fixture('none.md', 'title: T\ndescription: D')]);

		assert.equal(ok, false);
		assert.equal(findings[0].sev, 'block');
		assert.match(findings[0].message, /no `sources`/);
	});

	it('blocks an article with an empty sources list', () => {
		const { findings } = run([fixture('empty.md', 'title: T\ndescription: D\nsources: []')]);
		assert.match(findings[0].message, /no `sources`/);
	});

	it('passes an article that declares sources', () => {
		const { ok, findings } = run([fixture('ok.md', SOURCED)]);

		assert.equal(ok, true);
		assert.deepEqual(findings, []);
	});

	it('exempts section overview pages', () => {
		const { findings } = run([fixture('index.md', 'title: T\ndescription: D')]);
		assert.deepEqual(findings, []);
	});
});

describe('pins', () => {
	it('blocks when a version claim exists and no pins are declared', () => {
		const file = fixture('versioned.md', SOURCED);
		const context = {
			claims: [
				{ file: rel(file), line: 12, kinds: ['version'], sentence: 'hooks landed in 2.1.220' },
				{ file: rel(file), line: 30, kinds: ['version', 'date'], sentence: 'as of 0.3' },
			],
		};

		const { ok, findings } = run([file], {}, context);

		assert.equal(ok, false);
		assert.equal(findings[0].sev, 'block');
		assert.equal(findings[0].line, 12, 'anchors to the first offending claim');
		assert.match(findings[0].message, /2 version claim\(s\)/);
		assert.match(findings[0].message, /line 12, line 30/);
	});

	it('passes when pins are declared alongside version claims', () => {
		const file = fixture('pinned.md', `${SOURCED}\npins:\n  claude-code: "2.1.220"`);
		const context = { claims: [{ file: rel(file), line: 12, kinds: ['version'], sentence: 'x' }] };

		assert.deepEqual(run([file], {}, context).findings, []);
	});

	it('never asks for pins on an article with no version claims', () => {
		const file = fixture('conceptual.md', SOURCED);
		const context = {
			claims: [{ file: rel(file), line: 9, kinds: ['superlative', 'date'], sentence: 'the best approach' }],
		};

		assert.deepEqual(run([file], {}, context).findings, []);
	});

	it('ignores version claims belonging to a different file', () => {
		const file = fixture('mine.md', SOURCED);
		const context = { claims: [{ file: 'some/other.md', line: 4, kinds: ['version'], sentence: 'x' }] };

		assert.deepEqual(run([file], {}, context).findings, []);
	});

	it('truncates the location list past three claims', () => {
		const file = fixture('many.md', SOURCED);
		const context = {
			claims: [10, 20, 30, 40, 50].map((line) => ({ file: rel(file), line, kinds: ['version'], sentence: 'x' })),
		};

		assert.match(run([file], {}, context).findings[0].message, /line 10, line 20, line 30 \(\+2 more\)/);
	});

	it('treats a missing context as no claims rather than throwing', () => {
		assert.deepEqual(run([fixture('nocontext.md', SOURCED)]).findings, []);
	});
});
