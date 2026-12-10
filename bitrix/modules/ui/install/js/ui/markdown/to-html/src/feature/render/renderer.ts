import { Type } from 'main.core';
import { MarkdownParser } from 'ui.markdown.parser';
import { MarkdownToBBCodeConverter } from 'ui.markdown.to-bbcode';
import { HtmlFormatter } from 'ui.bbcode.formatter.html-formatter';

import {
	type MarkdownToHtmlOptions,
	type MarkdownToHtmlRenderOptions,
	type MarkdownToHtmlResult,
	type MarkdownToHtmlSource,
} from '../../model/result/result';
import { renderTags } from '../../const/tags';
import { settings, parserOptions, converterOptions } from '../validate/validate';
import { readSource } from '../source/source';
import { copyDiagnostics } from '../diagnostics/diagnostics';
import { trackDiagrams, type DiagramSlot } from '../diagram/collect';
import { renderDiagrams } from '../diagram/diagrams';

/**
 * Renders Markdown (GFM) into a DOM fragment through to-bbcode and html-formatter.
 */
export class MarkdownToHtmlRenderer
{
	#parser: MarkdownParser;
	#converter: MarkdownToBBCodeConverter;
	#formatter: HtmlFormatter;
	#takeDiagrams: () => DiagramSlot[];

	constructor(options: MarkdownToHtmlOptions = {})
	{
		const configured = settings(options);
		this.#parser = new MarkdownParser(parserOptions(configured.limits));
		this.#converter = new MarkdownToBBCodeConverter(converterOptions(configured));
		// Only rel is set, the rest stays global; the Flow options type reads every optional field as required.
		const formatterOptions = { linkSettings: { attributes: { rel: 'noopener noreferrer' } } };
		type FormatterOptions = ConstructorParameters<typeof HtmlFormatter>[0];
		this.#formatter = new HtmlFormatter(formatterOptions as unknown as FormatterOptions);
		this.#takeDiagrams = configured.diagrams ? trackDiagrams(this.#formatter) : (): DiagramSlot[] => [];
	}

	render(source: MarkdownToHtmlSource, options: MarkdownToHtmlRenderOptions = {}): MarkdownToHtmlResult
	{
		const signal = renderSignal(options);
		const checked = readSource(source, this.#parser);
		if (checked.kind === 'empty')
		{
			return {
				status: 'rendered',
				fragment: document.createDocumentFragment(),
				lossy: false,
				diagnostics: [],
				diagramsReady: Promise.resolve(),
			};
		}

		if (checked.kind === 'refused')
		{
			return checked.result;
		}

		const converted = this.#converter.convert({
			parsed: checked.parsed,
			supportedTags: renderTags,
			targetTag: '#root',
			allowBlocks: true,
		});
		const diagnostics = copyDiagnostics(converted.diagnostics);
		if (converted.status === 'converted')
		{
			// Drops what an interrupted format() may have left behind.
			this.#takeDiagrams();
			// Without a container mode the root formatter returns a fragment.
			const fragment = this.#formatter.format({ source: converted.root }) as DocumentFragment;
			// Diagrams are drawn asynchronously, so the caller has the fragment in place first.
			const diagramsReady = renderDiagrams(this.#takeDiagrams(), signal);

			return { status: 'rendered', fragment, lossy: converted.lossy, diagnostics, diagramsReady };
		}

		return { status: converted.status, fragment: null, lossy: converted.lossy, diagnostics };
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
