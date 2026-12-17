export { MarkdownToBBCodeConverter } from './feature/convert/convert';
export { MarkdownPasteConversionProvider } from './markdown-to-bbcode';
export type {
	MarkdownToBBCodeInput,
	MarkdownToBBCodeOptions,
	MarkdownToBBCodeResult,
	MarkdownPasteConversionInput,
	MarkdownPasteConversionResult,
	MarkdownToBBCodeDiagnostic,
	UnsupportedReason,
	PasteRefusalReason,
	DiagnosticCode,
} from './model/result/result';
export type { ConversionLimits, ConversionBudgetName } from './const/limits';
export { readSplitContainerTags, type SplitContainerTag } from './feature/convert/container-tags';
