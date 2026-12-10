/**
 * Replacements of the web-to-mobile build of ui.link-parser that take the Unicode property escapes out.
 *
 * J2V8 and old JavaScriptCore have no ICU data for `\p{…}` and fail on the `u` flag, so every `u` regular
 * expression literal of `src/scanner/char-class.ts` becomes `createRangeSet('…')` with its table from
 * `char-class-tables.json`, and the text of `range-set.js` goes right after the header. The literals are plain
 * strings: when the web source changes a pattern, the plugin fails the build instead of leaving it in the generate.
 *
 * The plugin checks every string pattern against the web bundle, so `range-set.js` is attached to the web header,
 * and these replacements go before the one that turns the web header into the mobile one.
 */
const fs = require('fs');
const path = require('path');

const UNICODE_LITERALS = 11;
const RANGE_SET_EXPORT = 'export function createRangeSet(';

const unicodeDirectory = __dirname;
const chunksDirectory = path.resolve(unicodeDirectory, '..', 'chunks');

function readFile(filePath)
{
	return fs.readFileSync(filePath, 'utf8');
}

/**
 * `String.prototype.replace` reads `$` sequences of a string replacement as patterns.
 */
function literalReplacement(text)
{
	return text.replaceAll('$', '$$$$');
}

/**
 * The text of `range-set.js` as a local function of the `jn.define` body.
 */
function rangeSetSource()
{
	const source = readFile(path.join(unicodeDirectory, 'range-set.js'));
	if (source.split(RANGE_SET_EXPORT).length !== 2)
	{
		throw new Error(`char-class-replacements: range-set.js must have one "${RANGE_SET_EXPORT}"`);
	}

	return source
		.replace(RANGE_SET_EXPORT, 'function createRangeSet(')
		.trimEnd()
		.split('\n')
		.map((line) => (line === '' ? line : `\t${line}`))
		.join('\n');
}

/**
 * @return {Array<[string, string]>}
 */
function charClassReplacements()
{
	const tables = JSON.parse(readFile(path.join(unicodeDirectory, 'char-class-tables.json')));
	const classes = Object.entries(tables.classes);
	if (classes.length !== UNICODE_LITERALS)
	{
		throw new Error(
			`char-class-replacements: char-class-tables.json has ${classes.length} classes,`
			+ ` ${UNICODE_LITERALS} expected`,
		);
	}

	const headerWeb = readFile(path.join(chunksDirectory, 'header.web.txt'));

	return [
		[headerWeb, literalReplacement(`${headerWeb}\n${rangeSetSource()}\n`)],
		...classes.map(([literal, { packed }]) => [literal, literalReplacement(`createRangeSet('${packed}')`)]),
	];
}

module.exports = { charClassReplacements };
