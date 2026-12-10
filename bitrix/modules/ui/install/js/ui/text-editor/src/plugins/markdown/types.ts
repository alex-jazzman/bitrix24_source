export type MarkdownConversionInput = {
	readonly source: string;
	readonly supportedTags: readonly string[];
	readonly targetTag: string;
	readonly allowBlocks: boolean;
};

export type MarkdownConversionDiagnostic = {
	readonly code: string;
	readonly range: { readonly start: number; readonly end: number } | null;
	readonly nodeName: string | null;
	readonly count: number;
};

export type MarkdownConversionResult = (
	| {
		readonly status: 'converted';
		readonly bbcode: string;
		readonly kind: 'inline' | 'block';
		readonly hasFormatting: boolean;
		/**
		 * Whether the source lost anything on its way to BBCode, and what: the host decides per paste
		 * whether a loss is acceptable. A provider that does not track losses leaves both out.
		 */
		readonly lossy?: boolean;
		readonly diagnostics?: readonly MarkdownConversionDiagnostic[];
	}
	| {
		readonly status: 'unsupported';
		readonly reason: 'capabilities' | 'context' | 'unsafe-url' | 'lossy-content' | 'no-evidence';
	}
	| { readonly status: 'limit-exceeded' | 'invalid-source' }
);

export interface MarkdownConversionProvider
{
	/**
	 * Answers what the pasted text becomes, without touching the editor: the call happens inside
	 * the update of the paste, so a write of its own would land in the same commit, tagged as an
	 * action of the user, and a change of the selection cancels the paste outright.
	 *
	 * The whole Markdown side is behind this call -- parsing the source included -- so the editor
	 * carries no parser of its own and a page that never turns Markdown on loads none. 'no-evidence'
	 * is the answer for a source that is not Markdown at all or keeps no formatting in the target,
	 * and the paste stays native.
	 */
	convert(input: MarkdownConversionInput): MarkdownConversionResult;
}

export type MarkdownOptions = {
	enabled?: boolean;
	/**
	 * The longest paste the plugin passes on, 100 000 characters by default. The default is a ceiling
	 * as well: a host may lower the limit, and a value above it disables Markdown paste for this
	 * editor rather than raising the budget of the converter.
	 */
	maxSourceLength?: number;
	converter?: MarkdownConversionProvider;
};
