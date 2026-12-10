const fs = require('fs');
const path = require('path');
const typescript = require('typescript');

const resolveTiptapPm = {
	name: 'resolve-tiptap-pm',
	resolveId(source)
	{
		if (!source.startsWith('@tiptap/pm/') || source.startsWith('@tiptap/pm/dist/'))
		{
			return null;
		}

		const moduleName = source.slice('@tiptap/pm/'.length);

		return path.resolve(__dirname, `node_modules/@tiptap/pm/dist/${moduleName}/index.js`);
	},
};

const resolveTiptapY = {
	name: 'resolve-tiptap-y',
	resolveId(source)
	{
		if (source === '@tiptap/y-tiptap')
		{
			// The ES build is dist/index.js since 3.0.10 and dist/y-tiptap.js before; the "module" field of
			// 3.0.9 points to a file the package does not ship, so the build is looked up by name.
			const distDir = path.resolve(__dirname, 'node_modules/@tiptap/y-tiptap/dist');

			return ['index.js', 'y-tiptap.js']
				.map((name) => path.join(distDir, name))
				.find((file) => fs.existsSync(file)) ?? null;
		}

		return null;
	},
};

const resolveMarked = {
	name: 'resolve-marked',
	resolveId(source)
	{
		if (source === 'marked')
		{
			return path.resolve(__dirname, 'node_modules/marked/lib/marked.esm.js');
		}

		return null;
	},
};

// lowlight pins a nested highlight.js of its own; without this the bundle carries two cores, and the core
// the code block plugin queries does not know the languages registered through lowlight.
const resolveHighlightCore = {
	name: 'resolve-highlight-core',
	resolveId(source)
	{
		if (source === 'highlight.js/lib/core')
		{
			return path.resolve(__dirname, 'node_modules/highlight.js/es/core.js');
		}

		return null;
	},
};

// Chef's JS entry mode does not transform imported TypeScript files, so every TypeScript module the
// bundle imports is listed here with the syntax level its types are stripped to. Below ES2022 private
// class fields are rewritten into helpers that read the top-level `this` of a module; above it the
// bundle's own transpilation takes the syntax down to the supported browsers, as for the JS sources.
const typescriptSources = new Map([
	['src/services/clipboard/plain-text-serializer.ts', typescript.ScriptTarget.ES2017],
	['src/application/print-code-lines.ts', typescript.ScriptTarget.ES2022],
	['src/application/print-sheet.ts', typescript.ScriptTarget.ES2022],
	['src/application/print-table-fit.ts', typescript.ScriptTarget.ES2022],
	['src/application/print-video-frames.ts', typescript.ScriptTarget.ES2022],
	['src/components/document/document-mobile-breadcrumbs.ts', typescript.ScriptTarget.ES2022],
	['src/components/document/document-toc.ts', typescript.ScriptTarget.ES2022],
	['src/feature/document-toc-controller.ts', typescript.ScriptTarget.ES2022],
	['src/feature/mobile-toc-source.ts', typescript.ScriptTarget.ES2022],
	['src/utils/anchor-scroll-geometry.ts', typescript.ScriptTarget.ES2022],
	['src/utils/collapsed-section.ts', typescript.ScriptTarget.ES2022],
	['src/utils/document-toc-diagram.ts', typescript.ScriptTarget.ES2022],
	['src/utils/document-toc-lead.ts', typescript.ScriptTarget.ES2022],
	['src/utils/document-toc-summary.ts', typescript.ScriptTarget.ES2022],
	['src/utils/document-toc.ts', typescript.ScriptTarget.ES2022],
].map(([file, target]) => [path.resolve(__dirname, file), target]));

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
				target: typescriptSources.get(id),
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
	output: 'dist/editor.bundle.js',
	namespace: 'BX.Note.Editor',
	browserslist: true,
	plugins: {
		resolve: true,
		custom: [
			resolveTiptapPm,
			resolveTiptapY,
			resolveMarked,
			resolveHighlightCore,
			transformTypescriptSources,
		],
	},
};
