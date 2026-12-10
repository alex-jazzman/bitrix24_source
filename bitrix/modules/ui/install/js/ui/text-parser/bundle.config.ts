import fs from 'node:fs';
import path from 'node:path';
import webToMobilePlugin from '../bbcode/.build-plugins/web-to-mobile';

const extensionDirectory: string = (
	// eslint-disable-next-line @bitrix24/bitrix24-rules/no-typeof
	typeof __dirname === 'undefined'
		? path.dirname(new URL(import.meta.url).pathname)
		: __dirname
);

const readChunk = (name: string): string => {
	return fs.readFileSync(path.resolve(extensionDirectory, 'build/chunks', name), 'utf8');
};

export default {
	input: 'src/index.ts',
	output: 'dist/text-parser.bundle.js',
	namespace: 'BX.UI.TextParser',
	browserslist: true,
	plugins: {
		custom: [
			webToMobilePlugin({
				targetExtension: 'text-parser',
				replacements: [
					[readChunk('header.web.txt'), readChunk('header.mobile.txt')],
					[readChunk('footer.web.txt'), readChunk('footer.mobile.txt')],
					[/main_core\.Type/g, 'Type'],
				],
				banner: readChunk('attention.message.txt'),
			}),
		],
	},
};
