const path = require('path');
const typescript = require('typescript');

// Chef's JS entry mode does not transform imported TypeScript files: the ones below carry types, so
// their types are stripped here. ES2022 keeps private class fields as they are, and the bundle's own
// transpilation takes the syntax down to the supported browsers, as for the JS sources.
const typescriptSources = new Set([
	'src/app/print-scope.ts',
	'src/app/print-mode.ts',
].map((file) => path.resolve(__dirname, file)));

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
	output: 'dist/app.bundle.js',
	namespace: 'BX.Note.App',
	browserslist: true,
	plugins: {
		custom: [
			transformTypescriptSources,
		],
	},
};
