import { type MarkdownToBBCodeDiagnostic } from 'ui.markdown.to-bbcode';

import { type MarkdownToHtmlDiagnostic } from '../../model/result/result';

/**
 * Copies the records of to-bbcode, already one per code, so the caller holds none of its objects.
 */
export function copyDiagnostics(list: readonly MarkdownToBBCodeDiagnostic[]): MarkdownToHtmlDiagnostic[]
{
	return list.map((entry) => {
		const { code, range, nodeName, count } = entry;
		// The facade passes a fixed target and the whole tag set, so these codes mean the chain itself is broken.
		if (code === 'missing-tags' || code === 'invalid-context')
		{
			throw new Error(`Markdown to HTML integration defect: ${code}`);
		}

		return {
			code,
			range: range === null ? null : { start: range.start, end: range.end },
			// to-bbcode types it as a string, but it only ever names a Markdown node type or 'definition'.
			nodeName: nodeName as MarkdownToHtmlDiagnostic['nodeName'],
			count,
		};
	});
}
