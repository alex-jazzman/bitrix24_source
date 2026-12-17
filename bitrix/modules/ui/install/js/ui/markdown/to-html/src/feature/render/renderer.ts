import { Type } from 'main.core';
import { MarkdownParser, type MarkdownParseResult } from 'ui.markdown.parser';
import { MarkdownToBBCodeConverter } from 'ui.markdown.to-bbcode';
import { HtmlFormatter } from 'ui.bbcode.formatter.html-formatter';

import {
	type MarkdownToHtmlBudget,
	type MarkdownToHtmlDocumentOptions,
	type MarkdownToHtmlOptions,
	type MarkdownToHtmlRenderOptions,
	type MarkdownToHtmlResult,
	type MarkdownToHtmlSource,
} from '../../model/result/result';
import { renderTags } from '../../const/tags';
import { chunkTargetLength, maxDocumentLength, maxHighlightedCodeLength } from '../../const/limits';
import { settings, parserOptions, converterOptions } from '../validate/validate';
import { readSource, type SourceCheck } from '../source/source';
import { copyDiagnostics } from '../diagnostics/diagnostics';
import { trackDiagrams, type DiagramSlot } from '../diagram/collect';
import { renderDiagrams } from '../diagram/diagrams';
import { leaveSmileysAsText } from '../smiley/plain-text';
import { limitHighlighting } from '../highlight/budget';
import { splitDocument, type DocumentChunk } from '../document/split';
import {
	addDefinitions,
	definitionPrefix,
	hasDefinitionLines,
	type DocumentDefinition,
} from '../document/definitions';
import { DocumentAssembly, type Rendition } from '../document/assembly';
import { nextTask } from '../schedule/next-task';

/**
 * Renders Markdown (GFM) into a DOM fragment through to-bbcode and html-formatter.
 */
export class MarkdownToHtmlRenderer
{
	#parser: MarkdownParser;
	#converter: MarkdownToBBCodeConverter;
	#formatter: HtmlFormatter;
	#takeDiagrams: () => DiagramSlot[];
	#resetHighlighting: () => void;
	#budget: MarkdownToHtmlBudget;

	constructor(options: MarkdownToHtmlOptions = {})
	{
		const configured = settings(options);
		this.#budget = configured.budget;
		this.#parser = new MarkdownParser(parserOptions(configured.limits));
		this.#converter = new MarkdownToBBCodeConverter(converterOptions(configured));
		// Only rel is set, the rest stays global; the Flow options type reads every optional field as required.
		// Markdown has no items without a marker, unlike the item BBCode nests a list by.
		const formatterOptions = {
			linkSettings: { attributes: { rel: 'noopener noreferrer' } },
			markEveryListItem: true,
		};
		type FormatterOptions = ConstructorParameters<typeof HtmlFormatter>[0];
		this.#formatter = new HtmlFormatter(formatterOptions as unknown as FormatterOptions);
		this.#resetHighlighting = limitHighlighting(this.#formatter, maxHighlightedCodeLength);
		this.#takeDiagrams = configured.diagrams ? trackDiagrams(this.#formatter) : (): DiagramSlot[] => [];
		if (!configured.smileys)
		{
			leaveSmileysAsText(this.#formatter);
		}
	}

	render(source: MarkdownToHtmlSource, options: MarkdownToHtmlRenderOptions = {}): MarkdownToHtmlResult
	{
		const signal = renderSignal(options);
		this.#startDocument();
		const checked = readSource(source, this.#parser);
		if (checked.kind === 'empty')
		{
			return { ...emptyRendition(), diagramsReady: Promise.resolve(true) };
		}

		if (checked.kind === 'refused')
		{
			return checked.result;
		}

		const rendition = this.#renderParsed(checked.parsed);
		if (rendition.status !== 'rendered')
		{
			return rendition;
		}

		// Diagrams are drawn asynchronously, so the caller has the fragment in place first.
		return { ...rendition, diagramsReady: renderDiagrams(this.#takeDiagrams(), signal) };
	}

	/**
	 * Renders a document of up to maxDocumentLength characters chunk by chunk, giving the page a task between
	 * chunks. Each chunk is held to the limits of the renderer; a chunk past them is shown by renderRefused.
	 * One renderer must not run render() or renderDocument() while its renderDocument() is still running:
	 * they share the highlight budget and the diagrams of the document. Use a renderer per document.
	 */
	async renderDocument(source: string, options: MarkdownToHtmlDocumentOptions = {}): Promise<MarkdownToHtmlResult>
	{
		const { signal, renderRefused, imageReferrerPolicy } = documentOptions(options);
		if (this.#budget !== 'document')
		{
			throw new RangeError('Expected a renderer with the document budget');
		}

		if (!Type.isString(source))
		{
			throw new TypeError('Expected a Markdown string');
		}

		throwIfAborted(signal);
		if (source === '')
		{
			return this.render(source);
		}

		if (source.length > maxDocumentLength)
		{
			return {
				status: 'limit-exceeded',
				fragment: null,
				lossy: false,
				diagnostics: [{ code: 'source-length', range: null, nodeName: null, count: 1 }],
			};
		}

		const chunks = splitDocument(source, chunkTargetLength);
		const definitions = new Map<string, DocumentDefinition>();
		const parses = await this.#collectDefinitions(chunks, definitions, signal);

		// One highlight budget for the whole document.
		this.#startDocument();
		const assembly = new DocumentAssembly();
		for (const [index, chunk] of chunks.entries())
		{
			if (index > 0)
			{
				// eslint-disable-next-line no-await-in-loop
				await pause(signal);
			}

			const prefix = definitionPrefix(chunk, definitions);
			// Without a prefix the chunk is the text parsed for its definitions.
			const parsed = prefix === '' ? parses.get(chunk) : undefined;
			parses.delete(chunk);
			const rendition = this.#renderChunk(parsed ?? prefix + chunk.text);
			if (imageReferrerPolicy !== null && rendition.status === 'rendered')
			{
				for (const image of rendition.fragment.querySelectorAll('img'))
				{
					image.referrerPolicy = imageReferrerPolicy;
				}
			}

			const unsupported = assembly.add(chunk, prefix.length, rendition, this.#takeDiagrams(), renderRefused);
			if (unsupported !== null)
			{
				return unsupported;
			}
		}

		return assembly.finish(signal);
	}

	// Drops what an interrupted format() may have left behind and gives the highlighting its whole budget.
	#startDocument(): void
	{
		this.#takeDiagrams();
		this.#resetHighlighting();
	}

	#renderChunk(source: string | MarkdownParseResult): Rendition
	{
		const checked = readSource(source, this.#parser);
		if (checked.kind === 'refused')
		{
			return checked.result;
		}

		// A chunk of link definitions alone holds no block. to-bbcode refuses a text it would leave empty,
		// while in the whole document such definitions only resolve the links of the other chunks.
		if (checked.kind === 'empty' || checked.parsed.root.children.length === 0)
		{
			return emptyRendition();
		}

		return this.#renderParsed(checked.parsed);
	}

	#renderParsed(parsed: Extract<SourceCheck, { kind: 'parsed' }>['parsed']): Rendition
	{
		const converted = this.#converter.convert({
			parsed,
			supportedTags: renderTags,
			targetTag: '#root',
			allowBlocks: true,
		});
		const diagnostics = copyDiagnostics(converted.diagnostics);
		if (converted.status !== 'converted')
		{
			return { status: converted.status, fragment: null, lossy: converted.lossy, diagnostics };
		}

		// Without a container mode the root formatter returns a fragment.
		const fragment = this.#formatter.format({ source: converted.root }) as DocumentFragment;

		return { status: 'rendered', fragment, lossy: converted.lossy, diagnostics };
	}

	// Only a chunk with a line that may start a definition is parsed for it. Returns the parse of each such chunk.
	async #collectDefinitions(
		chunks: readonly DocumentChunk[],
		definitions: Map<string, DocumentDefinition>,
		signal: AbortSignal | null,
	): Promise<Map<DocumentChunk, MarkdownParseResult>>
	{
		const parses = new Map<DocumentChunk, MarkdownParseResult>();
		for (const chunk of chunks)
		{
			if (hasDefinitionLines(chunk.text))
			{
				if (parses.size > 0)
				{
					// eslint-disable-next-line no-await-in-loop
					await pause(signal);
				}

				const parsed = this.#parser.parse(chunk.text);
				addDefinitions(chunk, parsed, definitions);
				parses.set(chunk, parsed);
			}
		}

		if (parses.size > 0)
		{
			await pause(signal);
		}

		return parses;
	}
}

function renderSignal(options: unknown): AbortSignal | null
{
	if (!Type.isPlainObject(options))
	{
		throw new TypeError('Expected render call options');
	}

	if (Type.isUndefined(options.signal))
	{
		return null;
	}

	// Not instanceof: a signal made in another window, a frame or a slider, has its own AbortSignal class.
	if (Object.prototype.toString.call(options.signal) !== '[object AbortSignal]')
	{
		throw new TypeError('Expected an AbortSignal');
	}

	return options.signal as AbortSignal;
}

type DocumentOptions = {
	signal: AbortSignal | null;
	renderRefused: (source: string) => Node;
	imageReferrerPolicy: ReferrerPolicy | null;
};

const referrerPolicies: ReadonlySet<unknown> = new Set<ReferrerPolicy>([
	'', 'no-referrer', 'no-referrer-when-downgrade', 'origin', 'origin-when-cross-origin', 'same-origin',
	'strict-origin', 'strict-origin-when-cross-origin', 'unsafe-url',
]);

function documentOptions(options: unknown): DocumentOptions
{
	const signal = renderSignal(options);
	const { renderRefused, imageReferrerPolicy } = options as {
		renderRefused?: unknown;
		imageReferrerPolicy?: unknown;
	};
	if (!Type.isUndefined(renderRefused) && !Type.isFunction(renderRefused))
	{
		throw new TypeError('Expected a renderRefused function');
	}

	if (!Type.isUndefined(imageReferrerPolicy) && !referrerPolicies.has(imageReferrerPolicy))
	{
		throw new TypeError('Expected an imageReferrerPolicy of the referrer policies');
	}

	return {
		signal,
		renderRefused: Type.isUndefined(renderRefused) ? sourceBlock : renderRefused as (source: string) => Node,
		imageReferrerPolicy: Type.isUndefined(imageReferrerPolicy) ? null : imageReferrerPolicy as ReferrerPolicy,
	};
}

function sourceBlock(source: string): Node
{
	const block = document.createElement('pre');
	block.textContent = source;

	return block;
}

function emptyRendition(): Extract<Rendition, { status: 'rendered' }>
{
	return { status: 'rendered', fragment: document.createDocumentFragment(), lossy: false, diagnostics: [] };
}

function throwIfAborted(signal: AbortSignal | null): void
{
	if (signal?.aborted)
	{
		throw Type.isUndefined(signal.reason) ? new DOMException('Aborted', 'AbortError') : signal.reason;
	}
}

async function pause(signal: AbortSignal | null): Promise<void>
{
	await nextTask();
	throwIfAborted(signal);
}
