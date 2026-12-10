import { type MarkdownNode, type MarkdownParseResult, type MarkdownSourceRange } from 'ui.markdown.parser';
import { type ConversionDiagnosticCode } from 'ui.bbcode.parser';

import {
	type MarkdownToHtmlDiagnosticCode,
	type MarkdownToHtmlNodeName,
	type MarkdownToHtmlSource,
	type MarkdownToHtmlSourceRange,
} from './result';

// Compile-time checks only, nothing imports this file: the public types copy the chain's types,
// so typecheck fails here once ui.markdown.parser or ui.bbcode.parser changes them.
type Same<A, B> = [A] extends [B] ? ([B] extends [A] ? true : false) : false;
type Holds<T extends true> = T;

export type ParseResultIsSource = Holds<[MarkdownParseResult] extends [MarkdownToHtmlSource] ? true : false>;
export type SourceRangeMatches = Holds<Same<MarkdownSourceRange, MarkdownToHtmlSourceRange>>;
export type NodeNameMatches = Holds<Same<MarkdownNode['type'], MarkdownToHtmlNodeName>>;
export type DiagnosticCodeMatches = Holds<Same<ConversionDiagnosticCode, MarkdownToHtmlDiagnosticCode>>;
