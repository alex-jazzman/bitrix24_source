import { Type } from 'main.core';
import { type MarkdownParser, type MarkdownParseResult } from 'ui.markdown.parser';

import { type MarkdownToHtmlDiagnosticCode, type MarkdownToHtmlResult } from '../../model/result/result';

export type SourceCheck = { readonly kind: 'parsed'; readonly parsed: Extract<MarkdownParseResult, { status: 'ok' }> }
	| { readonly kind: 'empty' }
	| { readonly kind: 'refused'; readonly result: Exclude<MarkdownToHtmlResult, { status: 'rendered' }> };

const parserLimitCodes: ReadonlySet<unknown> = new Set(['source-length', 'node-count', 'depth']);

function refused(
	status: 'limit-exceeded' | 'invalid-source',
	code: MarkdownToHtmlDiagnosticCode,
): SourceCheck
{
	return {
		kind: 'refused',
		result: {
			status,
			fragment: null,
			lossy: false,
			diagnostics: [{ code, range: null, nodeName: null, count: 1 }],
		},
	};
}

function limitCode(diagnostics: unknown): MarkdownToHtmlDiagnosticCode | null
{
	const code = Type.isArray(diagnostics) && Type.isPlainObject(diagnostics[0]) ? diagnostics[0].code : null;

	return parserLimitCodes.has(code) ? code as MarkdownToHtmlDiagnosticCode : null;
}

/**
 * Turns what render() received into a parse result, or into the refusal the caller gets instead of an exception.
 */
export function readSource(source: unknown, parser: MarkdownParser): SourceCheck
{
	// The chain renders an empty text as a paragraph with a line break, so an empty source never reaches it.
	if (source === '' || (Type.isPlainObject(source) && source.status === 'ok' && source.source === ''))
	{
		return { kind: 'empty' };
	}

	const parsed: unknown = Type.isString(source) ? parser.parse(source) : source;
	if (!Type.isPlainObject(parsed) || !Type.isString(parsed.source))
	{
		return refused('invalid-source', 'invalid-source');
	}

	if (parsed.status === 'ok')
	{
		return { kind: 'parsed', parsed: parsed as Extract<MarkdownParseResult, { status: 'ok' }> };
	}

	const code = parsed.status === 'limit-exceeded' ? limitCode(parsed.diagnostics) : null;

	return code === null ? refused('invalid-source', 'invalid-source') : refused('limit-exceeded', code);
}
