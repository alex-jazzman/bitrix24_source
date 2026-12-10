/* eslint-disable */
type MarkdownToBBCodeOptions = {
	readonly lossPolicy?: 'simplify' | 'reject';
	readonly limits?: Partial<ConversionLimits>;
};

type ConversionLimits = {
	readonly maxSourceLength: number;
	readonly maxMarkdownNodes: number;
	readonly maxBBCodeNodes: number;
	readonly maxDepth: number;
	readonly maxBBCodeLength: number;
};

type MarkdownToBBCodeInput = {
	readonly parsed: Extract<BX.UI.Markdown.Parser.MarkdownParseResult, {
		status: 'ok';
	}>;
	readonly supportedTags: readonly string[];
	readonly targetTag: string;
	readonly allowBlocks: boolean;
};

type MarkdownToBBCodeResult = ResultBase & ({
	readonly status: 'converted';
	readonly root: BX.UI.BBCode.BBCodeRootNode;
	readonly kind: 'inline' | 'block';
	readonly hasFormatting: boolean;
	readonly reason: null;
} | {
	readonly status: 'unsupported';
	readonly root: null;
	readonly kind: null;
	readonly hasFormatting: false;
	readonly reason: UnsupportedReason;
} | {
	readonly status: 'limit-exceeded' | 'invalid-source';
	readonly root: null;
	readonly kind: null;
	readonly hasFormatting: false;
	readonly reason: null;
});

type ResultBase = {
	readonly lossy: boolean;
	readonly diagnostics: readonly MarkdownToBBCodeDiagnostic[];
};

type MarkdownToBBCodeDiagnostic = {
	readonly code: DiagnosticCode;
	readonly range: BX.UI.Markdown.Parser.MarkdownSourceRange | null;
	readonly nodeName: string | null;
	readonly count: number;
};

type DiagnosticCode = BX.UI.BBCode.ConversionDiagnosticCode | 'missing-tags' | 'invalid-context';

type UnsupportedReason = 'capabilities' | 'context' | 'unsafe-url' | 'lossy-content';

type MarkdownPasteConversionInput = {
	readonly source: string;
	readonly supportedTags: readonly string[];
	readonly targetTag: string;
	readonly allowBlocks: boolean;
};

type MarkdownPasteConversionResult = (ResultBase & {
	readonly status: 'converted';
	readonly bbcode: string;
	readonly kind: 'inline' | 'block';
	readonly hasFormatting: boolean;
}) | {
	readonly status: 'unsupported';
	readonly reason: PasteRefusalReason;
} | {
	readonly status: 'limit-exceeded' | 'invalid-source';
};

type PasteRefusalReason = UnsupportedReason | 'no-evidence';

declare namespace BX.UI.Markdown.ToBBCode {
	class MarkdownToBBCodeConverter {
		constructor(options?: MarkdownToBBCodeOptions);
		getLimits(): ConversionLimits;
		convert(input: MarkdownToBBCodeInput): MarkdownToBBCodeResult;
	}

	/**
	 * Converts pasted Markdown; the Markdown parser is a dependency of this extension only.
	 */
	class MarkdownPasteConversionProvider {
		constructor(options?: MarkdownToBBCodeOptions);
		convert(input: MarkdownPasteConversionInput): MarkdownPasteConversionResult;
	}
}
