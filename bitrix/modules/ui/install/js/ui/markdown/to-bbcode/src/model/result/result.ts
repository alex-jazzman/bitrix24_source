import { type MarkdownParseResult, type MarkdownSourceRange } from 'ui.markdown.parser';
import { type BBCodeRootNode } from 'ui.bbcode.model';
import { type ConversionDiagnosticCode } from 'ui.bbcode.parser';

import { type ConversionBudgetName, type ConversionLimits } from '../../const/limits';

export type MarkdownToBBCodeInput = {
	readonly parsed: Extract<MarkdownParseResult, { status: 'ok' }>;
	readonly supportedTags: readonly string[];
	readonly targetTag: string;
	readonly allowBlocks: boolean;
};
export type MarkdownToBBCodeOptions = {
	readonly lossPolicy?: 'simplify' | 'reject';
	// The ceiling the limits are lowered from. 'document' is for a whole file shown read only and is measured
	// for the converter alone: a paste also writes the tree out and reads it back, seconds at that size.
	readonly budget?: ConversionBudgetName;
	readonly limits?: Partial<ConversionLimits>;
	// Where the alt of a picture goes. 'text' writes it next to the picture: an older server reads [img] without
	// alt. 'attribute' is for a caller that formats the tree itself, such as a renderer to HTML.
	readonly imageAlt?: 'text' | 'attribute';
};
export type UnsupportedReason = 'capabilities' | 'context' | 'unsafe-url' | 'lossy-content';
// Refusals specific to a tag set as the target.
export type DiagnosticCode = ConversionDiagnosticCode | 'missing-tags' | 'invalid-context';
export type MarkdownToBBCodeDiagnostic = {
	readonly code: DiagnosticCode;
	readonly range: MarkdownSourceRange | null;
	readonly nodeName: string | null;
	readonly count: number;
};
type ResultBase = { readonly lossy: boolean; readonly diagnostics: readonly MarkdownToBBCodeDiagnostic[] };
export type MarkdownToBBCodeResult = ResultBase & (
	{
		readonly status: 'converted';
		readonly root: BBCodeRootNode;
		readonly kind: 'inline' | 'block';
		readonly hasFormatting: boolean;
		readonly reason: null
	}
	| {
		readonly status: 'unsupported';
		readonly root: null;
		readonly kind: null;
		readonly hasFormatting: false;
		readonly reason: UnsupportedReason
	}
	| {
		readonly status: 'limit-exceeded' | 'invalid-source';
		readonly root: null;
		readonly kind: null;
		readonly hasFormatting: false;
		readonly reason: null
	}
);
export type MarkdownPasteConversionInput = {
	readonly source: string;
	readonly supportedTags: readonly string[];
	readonly targetTag: string;
	readonly allowBlocks: boolean;
};
// A source that carries no Markdown of its own, or none that survives as formatting: the paste is not ours.
export type PasteRefusalReason = UnsupportedReason | 'no-evidence';
// hasFormatting is also true for text spelled in Markdown: an escape, a character reference, a backslash break,
// and for a filled details the editor has no spoiler for, since its tags leave the paste.
export type MarkdownPasteConversionResult = (ResultBase & {
	readonly status: 'converted';
	readonly bbcode: string;
	readonly kind: 'inline' | 'block';
	readonly hasFormatting: boolean
})
	| { readonly status: 'unsupported';
		readonly reason: PasteRefusalReason }
	| { readonly status: 'limit-exceeded' | 'invalid-source' };
export type NodePlan = {
	readonly name: string;
	readonly value: string;
	readonly attributes: Readonly<Record<string, string>>;
	readonly children: readonly NodePlan[];
	// Code kept as text: the reader links an address in it all the same, so no link is planned inside it.
	readonly literal?: boolean;
};
