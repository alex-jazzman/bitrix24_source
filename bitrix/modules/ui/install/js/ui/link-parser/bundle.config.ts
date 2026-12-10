import fs from 'node:fs';
import path from 'node:path';
import webToMobilePlugin from '../bbcode/.build-plugins/web-to-mobile';
import { charClassReplacements } from './build/unicode/char-class-replacements';

const extensionDirectory: string = (
	// eslint-disable-next-line @bitrix24/bitrix24-rules/no-typeof
	typeof __dirname === 'undefined'
		? path.dirname(new URL(import.meta.url).pathname)
		: __dirname
);

const readChunk = (name: string): string => {
	return fs.readFileSync(path.resolve(extensionDirectory, 'build/chunks', name), 'utf8');
};

// J2V8 and old JavaScriptCore cannot parse the lookbehind of bare-link-matcher.ts, so the mobile build calls
// build/mobile/last-scheme-start.js inlined in place of the pattern
const lastSchemeStartSource = (): string => {
	return fs.readFileSync(path.resolve(extensionDirectory, 'build/mobile/last-scheme-start.js'), 'utf8')
		.replace('export function lastSchemeStart(', 'function lastSchemeStart(')
		.trimEnd()
		.split('\n')
		.map((line: string): string => (line === '' ? line : `\t${line}`))
		.join('\n')
		.replaceAll('$', '$$$$');
};

export default {
	input: './src/index.ts',
	output: './dist/link-parser.bundle.js',
	namespace: 'BX.UI.LinkParser',
	plugins: {
		custom: [
			webToMobilePlugin({
				targetExtension: 'link-parser',
				replacements: [
					// before the header: the text of range-set.js is attached to the web header
					...charClassReplacements(),
					[readChunk('header.web.txt'), readChunk('header.mobile.txt')],
					[readChunk('footer.web.txt'), readChunk('footer.mobile.txt')],
					['\tconst LAST_SCHEME_START_PATTERN = /(?<=[.-])[^.-]+$/;', lastSchemeStartSource()],
					['host.value.search(LAST_SCHEME_START_PATTERN)', 'lastSchemeStart(host.value)'],
					[/main_core\.Type/g, 'Type'],
					[/ui_textParser\./g, ''],
				],
				banner: readChunk('attention.message.txt'),
			}),
		],
	},
};
