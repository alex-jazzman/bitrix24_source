/* eslint-disable */
type MarkdownFormatterOptions = {
	normalize?: boolean;
	fileTag?: 'disk' | 'file' | 'none';
	lossPolicy?: 'allow' | 'reject';
	htmlMode?: MarkdownHtmlMode;
	limits?: Partial<MarkdownLimits>;
};

type MarkdownHtmlMode = 'html' | 'markdown';

type MarkdownLimits = {
	maxSourceLength: number;
	maxNodes: number;
	maxDepth: number;
	maxOutputLength: number;
};

type MarkdownFormatOptions = {
	source: string | BX.UI.BBCode.BBCodeNode;
};

type MarkdownFormatResult = {
	dialect: 'gfm';
	lossy: boolean;
	diagnostics: readonly MarkdownFormatDiagnostic[];
} & ({
	status: 'ok';
	markdown: string;
} | {
	status: MarkdownFailureStatus;
	markdown: null;
});

type MarkdownFormatDiagnostic = {
	code: MarkdownDiagnosticCode;
	nodeIndex: number | null;
	nodeName: string | null;
	count: number;
};

type MarkdownDiagnosticCode = 'formatting-dropped' | 'metadata-dropped' | 'structure-simplified' | 'literal-fallback' | 'unsafe-url' | 'source-length' | 'node-count' | 'depth' | 'output-nodes' | 'output-length' | 'invalid-source';

type MarkdownFailureStatus = 'unsupported' | 'limit-exceeded' | 'invalid-source';

declare namespace BX.UI.BBCode.Formatter {
	class MarkdownFormatter {
		constructor(options?: MarkdownFormatterOptions);
		format(options: MarkdownFormatOptions): string;
		formatWithDiagnostics(options: MarkdownFormatOptions): MarkdownFormatResult;
	}

	class MarkdownFormatError extends Error {
		readonly code: MarkdownFailureStatus;
		readonly diagnostics: readonly MarkdownFormatDiagnostic[];
		constructor(result: MarkdownFormatResult & {
			status: MarkdownFailureStatus;
		});
	}
}
