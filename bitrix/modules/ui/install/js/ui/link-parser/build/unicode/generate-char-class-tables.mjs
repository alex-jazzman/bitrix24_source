/**
 * Generates the code point tables of the mobile build of ui.link-parser.
 *
 * J2V8 and old JavaScriptCore have no ICU data for Unicode property escapes, so the mobile build tests code points
 * against these tables instead of the `u` regular expressions of `src/scanner/char-class.ts`. Every table is the set
 * of code points that its regular expression matches in Node, packed by `packRanges` and read by `range-set.js`.
 *
 * Run from anywhere: `node ui/install/js/ui/link-parser/build/unicode/generate-char-class-tables.mjs`.
 * The output depends only on `char-class.ts` and the Unicode data of Node.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const BUILD_DIR = dirname(fileURLToPath(import.meta.url));
const SOURCE_PATH = join(BUILD_DIR, '..', '..', 'src', 'scanner', 'char-class.ts');
const TABLES_PATH = join(BUILD_DIR, 'char-class-tables.json');

const MAX_CODE_POINT = 0x10FFFF;
const UNICODE_LITERALS = 11;

// A regular expression literal after `(`, `=` or `,`: its body is escapes, classes or anything but `/` and `*`.
const ESCAPE_OR_CLASS = String.raw`\\.|\[(?:\\.|[^\]\\\n])*\]`;
const REGEXP_LITERAL = new RegExp(
	String.raw`[(=,]\s*(\/(?:${ESCAPE_OR_CLASS}|[^/\\[\n*])(?:${ESCAPE_OR_CLASS}|[^/\\[\n])*\/[a-z]*)`,
	'g',
);

function unicodeLiterals(source)
{
	return [...source.matchAll(REGEXP_LITERAL)]
		.map((match) => match[1])
		.filter((literal) => /\/[a-z]*u[a-z]*$/.test(literal));
}

function toRegExp(literal)
{
	const end = literal.lastIndexOf('/');

	return new RegExp(literal.slice(1, end), literal.slice(end + 1));
}

/**
 * Inclusive ranges `[first, last]` of the code points a pattern matches. Lone surrogates are tested as one unit,
 * astral code points as a whole surrogate pair.
 */
function collectRanges(pattern)
{
	const ranges = [];
	let first = -1;
	for (let codePoint = 0; codePoint <= MAX_CODE_POINT + 1; codePoint++)
	{
		const matches = codePoint <= MAX_CODE_POINT && pattern.test(String.fromCodePoint(codePoint));
		if (matches && first < 0)
		{
			first = codePoint;
		}
		else if (!matches && first >= 0)
		{
			ranges.push([first, codePoint - 1]);
			first = -1;
		}
	}

	return ranges;
}

/**
 * Comma separated base36 numbers, two per range: the gap since the end of the previous range
 * and the length of the range minus one.
 */
function packRanges(ranges)
{
	let previousLast = -1;

	return ranges.map(([first, last]) => {
		const gap = first - previousLast - 1;
		previousLast = last;

		return `${gap.toString(36)},${(last - first).toString(36)}`;
	}).join(',');
}

function countAssigned()
{
	const assigned = /\P{Cn}/u;
	let count = 0;
	for (let codePoint = 0; codePoint <= MAX_CODE_POINT; codePoint++)
	{
		if (assigned.test(String.fromCodePoint(codePoint)))
		{
			count++;
		}
	}

	return count;
}

const literals = unicodeLiterals(readFileSync(SOURCE_PATH, 'utf8'));
if (literals.length !== UNICODE_LITERALS || new Set(literals).size !== literals.length)
{
	throw new Error(`Expected ${UNICODE_LITERALS} distinct unicode literals in ${SOURCE_PATH}:\n${literals.join('\n')}`);
}

const classes = {};
literals.forEach((literal) => {
	const ranges = collectRanges(toRegExp(literal));
	classes[literal] = {
		size: ranges.reduce((size, [first, last]) => size + last - first + 1, 0),
		packed: packRanges(ranges),
	};
});

const tables = {
	unicodeVersion: process.versions.unicode,
	assignedCount: countAssigned(),
	classes,
};

writeFileSync(TABLES_PATH, `${JSON.stringify(tables, null, '\t')}\n`);
