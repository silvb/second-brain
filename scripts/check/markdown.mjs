/**
 * Shared markdown reading for the deterministic checks.
 *
 * Deliberately small: a line-oriented tokenizer that knows about fences, tables,
 * headings and images, which is everything the checks in this directory need.
 * The checks must agree on what counts as prose, so they all come through here.
 */

import { readFileSync } from 'node:fs';
import { readdirSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';
import { parse as parseYaml } from 'yaml';

export const CONTENT_ROOT = resolve('src/content/docs');
export const ARTICLE_DIR = join(CONTENT_ROOT, 'ai-agentic-coding');

const FRONTMATTER = /^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/;

/** Read a note into frontmatter data plus its body, with line numbers preserved. */
export function readNote(file) {
	const raw = readFileSync(file, 'utf8');
	const match = raw.match(FRONTMATTER);

	if (!match) {
		return { file, raw, data: {}, body: raw, bodyLine: 1, hasFrontmatter: false };
	}

	const data = parseYaml(match[1]) ?? {};
	const body = raw.slice(match[0].length);
	const bodyLine = match[0].split('\n').length;

	return { file, raw, data, body, bodyLine, hasFrontmatter: true };
}

/**
 * Split a body into line tokens. `line` is absolute in the file when `startLine`
 * is the line the body begins on.
 *
 * Fenced blocks collapse into a single `fence` token carrying their info string,
 * so nothing downstream has to re-implement fence tracking and accidentally
 * read a code sample as prose.
 */
export function tokenize(body, startLine = 1) {
	const tokens = [];
	const lines = body.split('\n');

	let fence = null; // { marker, lang, line, content: [] }

	for (let i = 0; i < lines.length; i++) {
		const text = lines[i];
		const line = startLine + i;
		const fenceMatch = text.match(/^\s*(```+|~~~+)\s*(\S*)/);

		if (fence) {
			if (fenceMatch && fenceMatch[1][0] === fence.marker[0] && fenceMatch[1].length >= fence.marker.length) {
				tokens.push({ kind: 'fence', line: fence.line, lang: fence.lang, text: fence.content.join('\n') });
				fence = null;
			} else {
				fence.content.push(text);
			}
			continue;
		}

		if (fenceMatch) {
			fence = { marker: fenceMatch[1], lang: fenceMatch[2].toLowerCase(), line, content: [] };
			continue;
		}

		if (text.trim() === '') tokens.push({ kind: 'blank', line, text });
		else if (/^\s{0,3}#{1,6}\s/.test(text)) tokens.push({ kind: 'heading', line, text });
		else if (/^\s*\|.*\|\s*$/.test(text)) tokens.push({ kind: 'table', line, text });
		else if (/^\s*!\[[^\]]*\]\(/.test(text)) tokens.push({ kind: 'image', line, text });
		else if (/^\s*<!--/.test(text)) tokens.push({ kind: 'comment', line, text });
		else if (/^\s*(?:[-*+]|\d+\.)\s/.test(text)) tokens.push({ kind: 'list', line, text });
		else tokens.push({ kind: 'text', line, text });
	}

	// Unterminated fence: keep what we have rather than silently dropping it.
	if (fence) tokens.push({ kind: 'fence', line: fence.line, lang: fence.lang, text: fence.content.join('\n') });

	return tokens;
}

/** Remove inline code spans so a URL inside backticks is not read as a link. */
export function stripInlineCode(text) {
	return text.replace(/`[^`]*`/g, (span) => ' '.repeat(span.length));
}

/**
 * Group tokens into the smallest units a claim can be checked against: one
 * paragraph, one list item (with its continuation lines), or one table row.
 *
 * The granularity matters. Gluing a whole section into one unit produces
 * unreadable findings and lets a link anywhere in the section vouch for a claim
 * three paragraphs away.
 *
 * Headings are excluded — a heading is a label, not an assertion to verify.
 */
export function claimUnits(tokens) {
	const units = [];
	let current = null;

	const close = () => {
		current = null;
	};

	for (const token of tokens) {
		if (token.kind === 'table') {
			close();
			// Skip the `|---|---|` separator; it carries no claim.
			if (/^\s*\|[\s|:-]+\|\s*$/.test(token.text)) continue;
			units.push({ kind: 'table-row', line: token.line, lines: [token], text: token.text });
			continue;
		}

		if (token.kind === 'list') {
			close();
			current = { kind: 'list-item', line: token.line, lines: [token] };
			units.push(current);
			continue;
		}

		if (token.kind === 'text') {
			if (!current) {
				current = { kind: 'paragraph', line: token.line, lines: [] };
				units.push(current);
			}
			current.lines.push(token);
			continue;
		}

		close();
	}

	for (const unit of units) unit.text = unit.lines.map((t) => t.text).join('\n');

	return units;
}

/** Every markdown/MDX note under the content root. */
export function allNotes(dir = CONTENT_ROOT) {
	const out = [];
	for (const entry of readdirSync(dir, { withFileTypes: true })) {
		const path = join(dir, entry.name);
		if (entry.isDirectory()) out.push(...allNotes(path));
		else if (/\.mdx?$/.test(entry.name) && !entry.name.startsWith('_')) out.push(path);
	}
	return out.sort();
}

/** The articles the pipeline is responsible for. */
export function articles() {
	return allNotes(ARTICLE_DIR).filter((f) => f.endsWith('.md'));
}

/** Repo-relative path, for findings and ledger `loc` fields. */
export function rel(file) {
	return relative(resolve('.'), file);
}

/** The route Starlight will serve a note at, e.g. `/ai-agentic-coding/hooks-v2/`. */
export function routeFor(file) {
	const slug = relative(CONTENT_ROOT, file)
		.replace(/\\/g, '/')
		.replace(/\.mdx?$/, '')
		.replace(/(^|\/)index$/, '');

	return slug === '' ? '/' : `/${slug}/`;
}
