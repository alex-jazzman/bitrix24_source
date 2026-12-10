import { Type } from 'main.core';
import { BBCodeParser, conversionBudget, findRawContents } from 'ui.bbcode.parser';
import {
	BBCodeNode, DefaultBBCodeScheme, type BBCodeContentNode, type BBCodeNodeOptions, type BBCodeScheme,
	type DefaultBBCodeSchemeOptions,
} from 'ui.bbcode.model';

import {
	MarkdownFormatError, type MarkdownFormatOptions, type MarkdownFormatterOptions,
	type MarkdownFormatResult, type MarkdownLimits,
} from '../../model/result/result';
import { FormatState } from './state';
import { FormatFailure } from './failure';
import { snapshot } from './snapshot';
import { serialize } from '../serialize/serialize';

// Budgets count BBCode characters read and Markdown characters written.
const defaultLimits: MarkdownLimits = {
	maxSourceLength: conversionBudget.maxCharactersRead,
	maxNodes: conversionBudget.maxTreeNodes,
	maxDepth: conversionBudget.maxNestingLevels,
	maxOutputLength: conversionBudget.maxCharactersWritten,
};
const tagPattern = /\[(\/)?((?!\d)\w+|\*)(?=]|=|\s)(.*?)]/gs;
const alignmentNames = new Set(['left', 'center', 'right', 'justify']);
const decorationNames = new Set(['background', 'color', 'size', 'font', 'span']);

// The default handler turns colors and sizes into bold; the export keeps only the text and reports the loss.
function replaceUnknown(node: BBCodeContentNode, scheme: BBCodeScheme, state: FormatState): void
{
	// The model calls the handler once more on the node it has already replaced.
	if (!node.hasParent())
	{
		return;
	}
	const name = node.getName();
	if (alignmentNames.has(name))
	{
		state.add('structure-simplified');
		const paragraph = scheme.createElement({ name: 'p' } as BBCodeNodeOptions);
		node.replace(paragraph);
		paragraph.setChildren(node.getChildren());
	}
	else if (decorationNames.has(name))
	{
		state.add('formatting-dropped');
		node.replace(...node.getChildren());
	}
	else
	{
		state.add('literal-fallback');
		BBCodeParser.defaultOnUnknownHandler(node, scheme);
	}
}

export class MarkdownFormatter
{
	#options: Required<Omit<MarkdownFormatterOptions, 'limits'>>;
	#limits: MarkdownLimits;

	constructor(options: MarkdownFormatterOptions = {})
	{
		if (!Type.isPlainObject(options))
		{
			throw new TypeError('options must be an object');
		}
		this.#options = {
			normalize: options.normalize === undefined ? true : options.normalize,
			fileTag: options.fileTag === undefined ? 'disk' : options.fileTag,
			lossPolicy: options.lossPolicy === undefined ? 'allow' : options.lossPolicy,
			htmlMode: options.htmlMode === undefined ? 'html' : options.htmlMode,
		};
		if (!Type.isBoolean(this.#options.normalize))
		{
			throw new TypeError('normalize must be boolean');
		}

		if (!Type.isString(this.#options.fileTag) || !Type.isString(this.#options.lossPolicy))
		{
			throw new TypeError('fileTag and lossPolicy must be strings');
		}

		if (!Type.isString(this.#options.htmlMode))
		{
			throw new TypeError('htmlMode must be a string');
		}

		if (options.limits !== undefined && !Type.isPlainObject(options.limits))
		{
			throw new TypeError('limits must be an object');
		}

		if (!['disk', 'file', 'none'].includes(this.#options.fileTag)
			|| !['allow', 'reject'].includes(this.#options.lossPolicy)
			|| !['html', 'markdown'].includes(this.#options.htmlMode))
		{
			throw new RangeError('Invalid formatter option');
		}
		this.#limits = { ...defaultLimits, ...options.limits };
		for (const key of Object.keys(defaultLimits) as (keyof MarkdownLimits)[])
		{
			const limit = this.#limits[key];
			// Number.isNaN keeps NaN in the numeric branch so that it is reported as an out-of-range limit.
			if (!Type.isNumber(limit) && !Number.isNaN(limit))
			{
				throw new TypeError('resource limits must be numbers');
			}

			if (!Number.isInteger(limit) || limit <= 0 || limit > defaultLimits[key])
			{
				throw new RangeError('Invalid resource limit');
			}
		}
	}

	format(options: MarkdownFormatOptions): string
	{
		const result = this.formatWithDiagnostics(options);
		if (result.status !== 'ok')
		{
			throw new MarkdownFormatError(result);
		}

		return result.markdown;
	}

	// BBCodeParser walks the tree recursively and overflows the stack on deeply nested input,
	// so its failure is reported as a result instead of escaping the public API.
	#parse(text: string, state: FormatState): BBCodeNode
	{
		try
		{
			return new BBCodeParser({
				scheme: new DefaultBBCodeScheme({ fileTag: this.#options.fileTag } as DefaultBBCodeSchemeOptions),
				normalize: this.#options.normalize,
				linkify: false,
				onUnknown: (node: BBCodeContentNode, scheme: BBCodeScheme) => replaceUnknown(node, scheme, state),
			}).parse(text);
		}
		catch
		{
			return state.fail('invalid-source');
		}
	}

	#checkSourceDepth(text: string, state: FormatState): void
	{
		const stack: string[] = [];
		// A void tag such as the file tag or [hr] closes nothing, so it opens no level either.
		const scheme = new DefaultBBCodeScheme({ fileTag: this.#options.fileTag } as DefaultBBCodeSchemeOptions);
		// The tags the tokenizer keeps raw ([code], [icode]) hold text only: a tag written inside is text, and
		// so is a closing tag that is part of the content. Each of them adds a level for itself alone.
		const rawContents: Array<{ open: number, close: number | null }> = findRawContents(text);
		let raw = 0;
		for (const match of text.matchAll(tagPattern))
		{
			const index = match.index;
			while (raw < rawContents.length && (rawContents[raw].close ?? text.length) <= index)
			{
				raw++;
			}

			const content = rawContents[raw];
			if (content !== undefined && content.open <= index)
			{
				if (content.open === index && stack.length + 1 > this.#limits.maxDepth)
				{
					state.fail('depth');
				}

				continue;
			}

			const closing = Boolean(match[1]);
			const name = match[2].toLowerCase();
			const attributes = (match[3] ?? '').trimEnd();
			if (closing)
			{
				const matchIndex = stack.lastIndexOf(name);
				if (matchIndex !== -1)
				{
					stack.splice(matchIndex);
				}
			}
			else if (scheme.getTagScheme(name)?.isVoid())
			{
				continue;
			}
			else if (name !== '*' && !attributes.endsWith('/'))
			{
				stack.push(name);
			}

			if (stack.length > this.#limits.maxDepth)
			{
				state.fail('depth');
			}
		}
	}

	formatWithDiagnostics(options: MarkdownFormatOptions): MarkdownFormatResult
	{
		if (!Type.isPlainObject(options)
			|| !(Type.isString(options.source) || options.source instanceof BBCodeNode))
		{
			throw new TypeError('source must be BBCode text or a BBCodeNode');
		}
		const state = new FormatState(this.#limits);
		try
		{
			if (Type.isString(options.source) && options.source.length > this.#limits.maxSourceLength)
			{
				state.fail('source-length');
			}

			if (Type.isString(options.source))
			{
				this.#checkSourceDepth(options.source, state);
			}
			const source = Type.isString(options.source) ? this.#parse(options.source, state) : options.source;
			const markdown = serialize(snapshot(source, state), state, this.#options.htmlMode);
			if (state.lossy && this.#options.lossPolicy === 'reject')
			{
				return {
					status: 'unsupported',
					markdown: null,
					dialect: 'gfm',
					lossy: true,
					diagnostics: state.diagnostics(),
				};
			}

			return { status: 'ok', markdown, dialect: 'gfm', lossy: state.lossy, diagnostics: state.diagnostics() };
		}
		catch (error)
		{
			if (!(error instanceof FormatFailure))
			{
				throw error;
			}

			return {
				status: error.status,
				markdown: null,
				dialect: 'gfm',
				lossy: state.lossy,
				diagnostics: state.diagnostics(),
			};
		}
	}
}
