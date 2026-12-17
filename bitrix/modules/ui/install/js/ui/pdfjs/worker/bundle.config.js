const fs = require('fs');
const path = require('path');

function patchWorker(libCode)
{
	const original = '      if (ch === PERCENT) {\n        do {';
	const replacement = `      if (ch === PERCENT) {
        // Recover incremental objects appended directly after an EOF marker.
        if (bufferStr.startsWith("%%EOF", position) &&
            /^\\d+\\s+\\d+\\s+obj\\b/.test(bufferStr.slice(position + 5, position + 64))) {
          position += 5;
          continue;
        }
        do {`;

	if (libCode.split(original).length !== 2)
	{
		throw new Error('pdf.js recovery patch no longer matches; review it before updating pdfjs-dist.');
	}

	return libCode.replace(original, replacement);
}

module.exports = {
	input: 'src/worker.js',
	output: '../dist/pdfjs.worker.bundle.js',
	browserslist: true,
	plugins: {
		custom: [
			{
				name: 'copy-lib',
				renderChunk() {
					const libraryRoot = path.join(__dirname, '..', 'node_modules', 'pdfjs-dist');
					const version = JSON.parse(fs.readFileSync(path.join(libraryRoot, 'package.json'), 'utf8')).version;
					if (version !== '4.10.38')
					{
						throw new Error('The pdf.js recovery patch requires pdfjs-dist 4.10.38.');
					}

					const libCode = fs.readFileSync(
						path.join(__dirname, '..', 'node_modules', 'pdfjs-dist', 'legacy', 'build', 'pdf.worker.mjs'),
						'utf8',
					);

					return {
						code: patchWorker(libCode),
					};
				},
			},
		],
	},
};
