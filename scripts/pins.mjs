/**
 * Resolving `pins` to current upstream versions.
 *
 * `pins` in an article's frontmatter records which upstream versions its claims
 * are true of. This module answers the other half: what those versions are
 * *now*. The difference is drift, and it is a diff rather than a judgement call
 * — which is the whole reason pins exist instead of asking a model whether an
 * article still holds.
 *
 * Split out from staleness.mjs so the resolvers can be tested against a stubbed
 * `fetch` without going near the article tree.
 */

import { existsSync, readFileSync } from 'node:fs';
import { parse as parseYaml } from 'yaml';

export const REGISTRY_PATH = '.pipeline/pins.yaml';

const TIMEOUT_MS = 10_000;

/** Strip a leading `v` so `v2.1.0` and `2.1.0` compare equal. */
export function normalizeVersion(value) {
	return String(value ?? '').trim().replace(/^v/i, '');
}

async function getJson(url, { token } = {}) {
	const headers = { accept: 'application/json', 'user-agent': 'second-brain-staleness' };
	if (token) headers.authorization = `Bearer ${token}`;

	const response = await fetch(url, { headers, signal: AbortSignal.timeout(TIMEOUT_MS) });
	if (!response.ok) throw new Error(`${response.status} from ${url}`);

	return response.json();
}

const STRATEGIES = {
	async npm(entry, options) {
		if (!entry.package) throw new Error('npm pin needs a `package`');
		const body = await getJson(`https://registry.npmjs.org/${entry.package}/latest`, options);
		return body.version;
	},

	async 'github-release'(entry, options) {
		if (!entry.repo) throw new Error('github-release pin needs a `repo`');
		const body = await getJson(`https://api.github.com/repos/${entry.repo}/releases/latest`, options);
		return body.tag_name;
	},

	async 'github-tag'(entry, options) {
		if (!entry.repo) throw new Error('github-tag pin needs a `repo`');
		const body = await getJson(`https://api.github.com/repos/${entry.repo}/tags?per_page=1`, options);
		if (!Array.isArray(body) || body.length === 0) throw new Error(`no tags on ${entry.repo}`);
		return body[0].name;
	},
};

export function loadRegistry(path = REGISTRY_PATH) {
	if (!existsSync(path)) return {};
	return parseYaml(readFileSync(path, 'utf8')) ?? {};
}

/**
 * Resolve one pin key to its current upstream version.
 *
 * Never throws. An unknown key, a broken strategy, or an unreachable registry
 * all come back as `{ status: 'unknown' }` — reporting a network blip as drift
 * would send you off to "fix" an article that was never wrong.
 */
export async function resolve(key, registry, options = {}) {
	const entry = registry[key];

	if (!entry) {
		return { key, status: 'unknown', reason: `no resolver for "${key}" in ${REGISTRY_PATH}` };
	}

	const strategy = STRATEGIES[entry.type];
	if (!strategy) {
		return {
			key,
			status: 'unknown',
			reason: `unknown strategy "${entry.type}" — known: ${Object.keys(STRATEGIES).join(', ')}`,
		};
	}

	try {
		const current = await strategy(entry, options);
		return { key, status: 'ok', current: normalizeVersion(current) };
	} catch (error) {
		return { key, status: 'unknown', reason: error.message };
	}
}

/** Resolve every distinct key once, however many articles pin it. */
export async function resolveAll(keys, registry, options = {}) {
	const unique = [...new Set(keys)];
	const results = await Promise.all(unique.map((key) => resolve(key, registry, options)));
	return new Map(results.map((result) => [result.key, result]));
}

/** Compare one article's declared pin against a resolved current version. */
export function compare(declared, resolved) {
	if (!resolved || resolved.status !== 'ok') {
		return { state: 'unknown', reason: resolved?.reason ?? 'unresolved' };
	}

	const from = normalizeVersion(declared);
	const to = resolved.current;

	return from === to ? { state: 'current', at: to } : { state: 'drifted', from, to };
}
