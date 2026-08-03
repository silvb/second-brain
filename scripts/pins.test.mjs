import { afterEach, describe, it } from 'node:test';
import assert from 'node:assert/strict';

import { compare, normalizeVersion, resolve, resolveAll } from './pins.mjs';

const realFetch = globalThis.fetch;

afterEach(() => {
	globalThis.fetch = realFetch;
});

/** Stub fetch with a url -> handler map. Records what was requested. */
function stubFetch(routes) {
	const calls = [];

	globalThis.fetch = async (url, init) => {
		calls.push({ url: String(url), headers: init?.headers ?? {} });
		const handler = routes[String(url)];

		if (!handler) return { ok: false, status: 404, json: async () => ({}) };
		if (handler instanceof Error) throw handler;

		return { ok: true, status: 200, json: async () => handler };
	};

	return calls;
}

describe('normalizeVersion', () => {
	it('strips a leading v so tag and package styles compare equal', () => {
		assert.equal(normalizeVersion('v2.1.0'), '2.1.0');
		assert.equal(normalizeVersion('2.1.0'), '2.1.0');
		assert.equal(normalizeVersion('  V3.0.1 '), '3.0.1');
	});

	it('survives null and undefined', () => {
		assert.equal(normalizeVersion(null), '');
		assert.equal(normalizeVersion(undefined), '');
	});
});

describe('resolve', () => {
	const registry = {
		'claude-code': { type: 'npm', package: '@anthropic-ai/claude-code' },
		skills: { type: 'github-release', repo: 'anthropics/skills' },
		tagged: { type: 'github-tag', repo: 'some/repo' },
	};

	it('resolves an npm package to its latest version', async () => {
		stubFetch({ 'https://registry.npmjs.org/@anthropic-ai/claude-code/latest': { version: '2.4.0' } });

		assert.deepEqual(await resolve('claude-code', registry), {
			key: 'claude-code',
			status: 'ok',
			current: '2.4.0',
		});
	});

	it('resolves a github release and strips the v prefix', async () => {
		stubFetch({ 'https://api.github.com/repos/anthropics/skills/releases/latest': { tag_name: 'v0.5' } });

		assert.equal((await resolve('skills', registry)).current, '0.5');
	});

	it('resolves a github tag', async () => {
		stubFetch({ 'https://api.github.com/repos/some/repo/tags?per_page=1': [{ name: '1.9.2' }] });

		assert.equal((await resolve('tagged', registry)).current, '1.9.2');
	});

	it('sends the token when one is supplied', async () => {
		const calls = stubFetch({ 'https://api.github.com/repos/anthropics/skills/releases/latest': { tag_name: '1' } });
		await resolve('skills', registry, { token: 'secret' });

		assert.equal(calls[0].headers.authorization, 'Bearer secret');
	});

	it('omits the authorization header when there is no token', async () => {
		const calls = stubFetch({ 'https://api.github.com/repos/anthropics/skills/releases/latest': { tag_name: '1' } });
		await resolve('skills', registry);

		assert.equal(calls[0].headers.authorization, undefined);
	});

	it('reports an unknown key rather than throwing', async () => {
		const result = await resolve('nope', registry);

		assert.equal(result.status, 'unknown');
		assert.match(result.reason, /no resolver for "nope"/);
	});

	it('reports an unknown strategy and names the known ones', async () => {
		const result = await resolve('weird', { weird: { type: 'carrier-pigeon' } });

		assert.equal(result.status, 'unknown');
		assert.match(result.reason, /unknown strategy "carrier-pigeon"/);
		assert.match(result.reason, /npm/);
	});

	it('reports a network failure as unknown, never as drift', async () => {
		stubFetch({});
		const result = await resolve('claude-code', registry);

		assert.equal(result.status, 'unknown');
		assert.match(result.reason, /404/);
	});

	it('reports a thrown fetch as unknown', async () => {
		globalThis.fetch = async () => {
			throw new Error('network unreachable');
		};

		assert.equal((await resolve('claude-code', registry)).status, 'unknown');
	});

	it('reports a misconfigured entry as unknown', async () => {
		const result = await resolve('broken', { broken: { type: 'npm' } });

		assert.equal(result.status, 'unknown');
		assert.match(result.reason, /needs a `package`/);
	});
});

describe('resolveAll', () => {
	it('fetches each distinct key once however many articles pin it', async () => {
		const calls = stubFetch({ 'https://registry.npmjs.org/astro/latest': { version: '7.1.3' } });
		const registry = { astro: { type: 'npm', package: 'astro' } };

		const results = await resolveAll(['astro', 'astro', 'astro'], registry);

		assert.equal(calls.length, 1);
		assert.equal(results.get('astro').current, '7.1.3');
	});
});

describe('compare', () => {
	it('reports drift with both versions', () => {
		assert.deepEqual(compare('1.0.30', { status: 'ok', current: '2.4.0' }), {
			state: 'drifted',
			from: '1.0.30',
			to: '2.4.0',
		});
	});

	it('treats v-prefixed and bare versions as equal', () => {
		assert.equal(compare('v2.4.0', { status: 'ok', current: '2.4.0' }).state, 'current');
	});

	it('reports unresolved rather than guessing at drift', () => {
		assert.equal(compare('1.0.0', { status: 'unknown', reason: 'rate limited' }).state, 'unknown');
		assert.equal(compare('1.0.0', undefined).state, 'unknown');
	});
});
