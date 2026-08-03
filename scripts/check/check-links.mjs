/**
 * Check 3 — links.
 *
 * Internal links are resolved against the real route table and block on a miss:
 * a broken internal link is always our bug. External links block on 404/410 and
 * only warn on 5xx, timeouts, and network errors — an upstream outage must not
 * be able to fail our build.
 */

import { dirname, join, resolve } from 'node:path';
import { CONTENT_ROOT, allNotes, readNote, rel, routeFor, stripInlineCode, tokenize } from './markdown.mjs';

export const name = 'check-links';

const TIMEOUT_MS = 10_000;
const CONCURRENCY = 8;

const INLINE_LINK = /\[[^\]]*\]\(\s*<?([^)\s>]+)>?(?:\s+["'(][^)]*)?\s*\)/g;
const REFERENCE_DEF = /^\s{0,3}\[[^\]]+\]:\s*<?(\S+)>?/;
const AUTOLINK = /<((?:https?:)\/\/[^>\s]+)>/g;

function extract(note) {
	const found = [];

	for (const token of tokenize(note.body, note.bodyLine)) {
		if (token.kind === 'fence' || token.kind === 'comment') continue;

		const text = stripInlineCode(token.text);

		for (const match of text.matchAll(INLINE_LINK)) found.push({ line: token.line, url: match[1] });
		for (const match of text.matchAll(AUTOLINK)) found.push({ line: token.line, url: match[1] });

		const reference = text.match(REFERENCE_DEF);
		if (reference) found.push({ line: token.line, url: reference[1] });
	}

	return found;
}

function routeTable() {
	return new Set(allNotes().map(routeFor));
}

function normalizeRoute(url) {
	const withoutHash = url.split('#')[0].split('?')[0];
	if (withoutHash === '') return null; // pure anchor, nothing to resolve
	return withoutHash.endsWith('/') ? withoutHash : `${withoutHash}/`;
}

function resolveRelative(file, url) {
	const target = resolve(dirname(file), url.split('#')[0].split('?')[0]);
	const withExtension = /\.mdx?$/.test(target) ? target : join(target, 'index.md');
	return routeFor(withExtension);
}

async function probe(url) {
	const attempt = async (method) =>
		fetch(url, {
			method,
			redirect: 'follow',
			signal: AbortSignal.timeout(TIMEOUT_MS),
			headers: { 'user-agent': 'second-brain-link-check' },
		});

	try {
		let response = await attempt('HEAD');
		// Plenty of hosts reject HEAD outright; retry those with a GET before
		// believing the status.
		if (response.status === 405 || response.status === 403 || response.status === 501) {
			response = await attempt('GET');
		}
		return { status: response.status };
	} catch (error) {
		return { status: null, error: error.message };
	}
}

async function inBatches(items, worker) {
	const results = [];
	for (let i = 0; i < items.length; i += CONCURRENCY) {
		results.push(...(await Promise.all(items.slice(i, i + CONCURRENCY).map(worker))));
	}
	return results;
}

export async function run(files, options = {}) {
	const skipExternal = options.skipExternal ?? process.env.SKIP_EXTERNAL === '1';
	const routes = routeTable();
	const findings = [];
	const external = new Map(); // url -> [{ file, line }]

	for (const file of files) {
		const note = readNote(file);

		for (const { line, url } of extract(note)) {
			if (/^(https?:)?\/\//.test(url)) {
				if (!url.startsWith('http')) continue; // protocol-relative, not ours to verify
				if (!external.has(url)) external.set(url, []);
				external.get(url).push({ file: rel(file), line });
				continue;
			}

			if (/^(mailto:|tel:)/.test(url) || url.startsWith('#')) continue;

			const route = url.startsWith('/')
				? normalizeRoute(url)
				: resolveRelative(file, url).replace(/\/$/, '/');

			if (route === null) continue;

			if (!routes.has(route)) {
				findings.push({
					check: name,
					sev: 'block',
					file: rel(file),
					line,
					message: `internal link has no page: ${url} (resolved to ${route})`,
				});
			}
		}
	}

	if (skipExternal) {
		if (external.size > 0) {
			findings.push({
				check: name,
				sev: 'note',
				file: rel(files[0] ?? CONTENT_ROOT),
				line: 1,
				message: `skipped ${external.size} external link(s) (SKIP_EXTERNAL)`,
			});
		}
		return { ok: !findings.some((f) => f.sev === 'block'), findings };
	}

	const urls = [...external.keys()];
	const results = await inBatches(urls, async (url) => ({ url, ...(await probe(url)) }));

	for (const { url, status, error } of results) {
		for (const site of external.get(url)) {
			if (status === 404 || status === 410) {
				findings.push({ check: name, sev: 'block', ...site, message: `external link is dead (${status}): ${url}` });
			} else if (status === null) {
				findings.push({ check: name, sev: 'warn', ...site, message: `external link unreachable (${error}): ${url}` });
			} else if (status >= 500) {
				findings.push({ check: name, sev: 'warn', ...site, message: `external link returned ${status}: ${url}` });
			} else if (status >= 400) {
				findings.push({ check: name, sev: 'warn', ...site, message: `external link returned ${status}: ${url}` });
			}
		}
	}

	return { ok: !findings.some((f) => f.sev === 'block'), findings };
}
