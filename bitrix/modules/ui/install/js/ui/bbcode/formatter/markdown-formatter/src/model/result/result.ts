import { type BBCodeNode } from 'ui.bbcode.model';
import { type ConversionDiagnosticCode } from 'ui.bbcode.parser';

export type MarkdownFormatOptions = { source: string | BBCodeNode };
export type MarkdownHtmlMode = 'html' | 'markdown';
// Budgets count BBCode characters and nodes read and Markdown characters written.
export type MarkdownLimits = {
	maxSourceLength: number;
	maxNodes: number;
	maxDepth: number;
	maxOutputLength: number;
};
export type MarkdownFormatterOptions = {
	normalize?: boolean;
	fileTag?: 'disk' | 'file' | 'none';
	lossPolicy?: 'allow' | 'reject';
	htmlMode?: MarkdownHtmlMode;
	limits?: Partial<MarkdownLimits>;
};
// Spelled out for the published declarations; CodesInSync breaks the build if it drifts from the shared codes.
export type MarkdownDiagnosticCode = 'formatting-dropped' | 'metadata-dropped' | 'structure-simplified'
	| 'literal-fallback' | 'unsafe-url' | 'source-length' | 'node-count' | 'depth' | 'output-nodes'
	| 'output-length' | 'invalid-source';
type Within<Narrow extends Wide, Wide> = Narrow;
type CodesInSync = [
	Within<MarkdownDiagnosticCode, ConversionDiagnosticCode>,
	Within<ConversionDiagnosticCode, MarkdownDiagnosticCode>
];
export type MarkdownFormatDiagnostic = {
	code: MarkdownDiagnosticCode;
	nodeIndex: number | null;
	nodeName: string | null;
	count: number;
};
export type MarkdownFailureStatus = 'unsupported' | 'limit-exceeded' | 'invalid-source';
export type MarkdownFormatResult = {
	dialect: 'gfm';
	lossy: boolean;
	diagnostics: readonly MarkdownFormatDiagnostic[];
} & ({ status: 'ok'; markdown: string } | { status: MarkdownFailureStatus; markdown: null });

export class MarkdownFormatError extends Error
{
	readonly code: MarkdownFailureStatus;
	readonly diagnostics: readonly MarkdownFormatDiagnostic[];

	constructor(result: MarkdownFormatResult & { status: MarkdownFailureStatus })
	{
		super(result.status);
		this.name = 'MarkdownFormatError';
		this.code = result.status;
		this.diagnostics = result.diagnostics;
	}
}
