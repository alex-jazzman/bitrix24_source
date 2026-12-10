const path = require('path');
const typescript = require('typescript');

// Chef's JS entry mode does not transform imported TypeScript files; the TypeScript sources are stripped of their
// types at ES2022 so private class fields stay native and the bundle's transpilation takes them down.
const typescriptSources = new Set([
	path.resolve(__dirname, 'src/print-service.ts'),
	path.resolve(__dirname, 'src/import/decode-text.ts'),
	path.resolve(__dirname, 'src/import/text-to-markdown.ts'),
	path.resolve(__dirname, 'src/import/csv-to-markdown.ts'),
	path.resolve(__dirname, 'src/import/import-md-error.ts'),
	path.resolve(__dirname, 'src/import/server-convert.ts'),
	path.resolve(__dirname, 'src/import/pdf-to-markdown.ts'),
	path.resolve(__dirname, 'src/import/disk-import.ts'),
]);

const transformTypescriptSources = {
	name: 'transform-typescript-sources',
	transform(source, id)
	{
		if (!typescriptSources.has(id))
		{
			return null;
		}

		const result = typescript.transpileModule(source, {
			fileName: id,
			reportDiagnostics: true,
			compilerOptions: {
				target: typescript.ScriptTarget.ES2022,
				module: typescript.ModuleKind.ESNext,
				sourceMap: true,
				inlineSources: true,
			},
		});
		for (const diagnostic of result.diagnostics ?? [])
		{
			if (diagnostic.category === typescript.DiagnosticCategory.Error)
			{
				this.error({
					message: `TS${diagnostic.code}: ${typescript.flattenDiagnosticMessageText(diagnostic.messageText, '\n')}`,
					id,
					pos: diagnostic.start,
				});
			}
		}

		return { code: result.outputText, map: JSON.parse(result.sourceMapText) };
	},
};

module.exports = {
	input: 'src/index.js',
	output: 'dist/document-io.bundle.js',
	namespace: 'BX.Note.Editor.DocumentIo',
	browserslist: true,
	plugins: {
		custom: [
			transformTypescriptSources,
		],
	},
};
