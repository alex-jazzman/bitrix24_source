import {
	type MarkdownToHtmlDiagnostic,
	type MarkdownToHtmlDiagnosticCode,
	type MarkdownToHtmlResult,
} from '../../model/result/result';
import { type DiagramSlot } from '../diagram/collect';
import { renderDiagrams } from '../diagram/diagrams';
import { type DocumentChunk } from './split';

// What one text renders to, before its diagrams are drawn.
export type Rendition = Omit<Extract<MarkdownToHtmlResult, { status: 'rendered' }>, 'diagramsReady'>
	| Exclude<MarkdownToHtmlResult, { status: 'rendered' }>;

type RefusalStatus = 'limit-exceeded' | 'invalid-source';

const refusalCodes: ReadonlySet<MarkdownToHtmlDiagnosticCode> = new Set([
	'source-length', 'node-count', 'depth', 'output-nodes', 'output-length', 'invalid-source',
]);

/**
 * Gathers the renditions of the chunks of a document, in order, into one result in the coordinates of the document.
 */
export class DocumentAssembly
{
	#parts: Node[] = [];
	#slots: DiagramSlot[] = [];
	#diagnostics: MarkdownToHtmlDiagnostic[] = [];
	#rendered: boolean = false;
	#lossy: boolean = false;
	#refusal: RefusalStatus | null = null;
	#refusedLossy: boolean = false;

	/**
	 * Adds a chunk rendered with prefixLength characters of definitions before it.
	 * Returns the result of the whole document once a chunk is unsupported, null otherwise.
	 */
	add(
		chunk: DocumentChunk,
		prefixLength: number,
		rendition: Rendition,
		slots: DiagramSlot[],
		renderRefused: (source: string) => Node,
	): MarkdownToHtmlResult | null
	{
		if (rendition.status === 'unsupported')
		{
			this.#report(shiftDiagnostics(rendition.diagnostics, chunk, prefixLength));

			return {
				status: 'unsupported',
				fragment: null,
				lossy: this.#lossy || rendition.lossy,
				diagnostics: this.#diagnostics,
			};
		}

		if (rendition.status === 'rendered')
		{
			this.#report(shiftDiagnostics(rendition.diagnostics, chunk, prefixLength));
			this.#lossy ||= rendition.lossy;
			this.#rendered = true;
			this.#parts.push(rendition.fragment);
			this.#slots.push(...slots);

			return null;
		}

		this.#refusal ??= rendition.status;
		this.#refusedLossy ||= rendition.lossy;
		this.#lossy = true;
		this.#parts.push(renderRefused(chunk.text));
		this.#report([{
			code: refusalCode(rendition.diagnostics),
			range: { start: chunk.start, end: chunk.start + chunk.text.length },
			nodeName: null,
			count: 1,
		}]);

		return null;
	}

	finish(signal: AbortSignal | null): MarkdownToHtmlResult
	{
		if (!this.#rendered && this.#refusal !== null)
		{
			// As render() refuses a text past the limits: a document of refused chunks alone has nothing to show.
			return { status: this.#refusal, fragment: null, lossy: this.#refusedLossy, diagnostics: this.#diagnostics };
		}

		// Before the chunks are joined: renderDiagrams() marks the elements above each block up to its fragment.
		const diagramsReady = renderDiagrams(this.#slots, signal);
		const fragment = document.createDocumentFragment();
		fragment.append(...this.#parts);

		return { status: 'rendered', fragment, lossy: this.#lossy, diagnostics: this.#diagnostics, diagramsReady };
	}

	// One record per code, as render() reports: the range and node name come from the first record that knew them.
	#report(list: readonly MarkdownToHtmlDiagnostic[]): void
	{
		for (const diagnostic of list)
		{
			const index = this.#diagnostics.findIndex(({ code }) => code === diagnostic.code);
			if (index === -1)
			{
				this.#diagnostics.push(diagnostic);

				continue;
			}

			const reported = this.#diagnostics[index];
			this.#diagnostics[index] = {
				...reported,
				range: reported.range ?? diagnostic.range,
				nodeName: reported.nodeName ?? diagnostic.nodeName,
				count: reported.count + diagnostic.count,
			};
		}
	}
}

// Ranges in the definitions put before the chunk have no place in the document.
function shiftDiagnostics(
	list: readonly MarkdownToHtmlDiagnostic[],
	chunk: DocumentChunk,
	prefixLength: number,
): MarkdownToHtmlDiagnostic[]
{
	const shift = chunk.start - prefixLength;

	return list.map((diagnostic) => {
		const { range } = diagnostic;

		return {
			...diagnostic,
			range: range === null || range.start < prefixLength
				? null
				: { start: range.start + shift, end: range.end + shift },
		};
	});
}

// The parser and to-bbcode both report the limit a refusal comes from.
function refusalCode(diagnostics: readonly MarkdownToHtmlDiagnostic[]): MarkdownToHtmlDiagnosticCode
{
	const codes = diagnostics.map(({ code }) => code).filter((code) => refusalCodes.has(code));

	return codes.length > 0 ? codes[codes.length - 1] : 'invalid-source';
}
