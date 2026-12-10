import { Type } from 'main.core';
import { MarkdownParser } from 'ui.markdown.parser';

import { MarkdownToBBCodeConverter } from './feature/convert/convert';
import { hasMarkdownEvidence, hasMarkdownMarker, hasTextSyntax } from './feature/evidence/evidence';
import { serialize } from './feature/serialize/serialize';
import { ConversionRefusal } from './feature/validate/validate';
import {
	type MarkdownToBBCodeOptions,
	type MarkdownPasteConversionInput,
	type MarkdownPasteConversionResult,
	type MarkdownToBBCodeResult,
} from './model/result/result';

// The evidence is read before the converter checks the input, so a malformed tag set counts as an empty one here.
function lowerCased(tags: unknown): ReadonlySet<string>
{
	return new Set(Type.isArray(tags) ? tags.filter((tag) => Type.isString(tag)).map((tag) => tag.toLowerCase()) : []);
}

/**
 * Converts pasted Markdown; the Markdown parser is a dependency of this extension only.
 */
export class MarkdownPasteConversionProvider
{
	#converter: MarkdownToBBCodeConverter;
	#parser: MarkdownParser;

	constructor(options: MarkdownToBBCodeOptions = {})
	{
		this.#converter = new MarkdownToBBCodeConverter(options);
		const limits = this.#converter.getLimits();
		// People indent a list under a numbered item by two spaces as under a bullet, and expect it nested.
		this.#parser = new MarkdownParser({
			limits: { maxSourceLength: limits.maxSourceLength, maxNodes: limits.maxMarkdownNodes },
			relaxedOrderedNesting: true,
		});
	}

	convert(input: MarkdownPasteConversionInput): MarkdownPasteConversionResult
	{
		const { source, supportedTags, targetTag, allowBlocks } = input;
		if (!Type.isString(source))
		{
			throw new TypeError('Invalid source');
		}

		if (!hasMarkdownMarker(source))
		{
			return { status: 'unsupported', reason: 'no-evidence' };
		}

		const parsed = this.#parser.parse(source);
		if (parsed.status !== 'ok')
		{
			return { status: 'limit-exceeded' };
		}

		if (!hasMarkdownEvidence(parsed.root, source, lowerCased(supportedTags)))
		{
			return { status: 'unsupported', reason: 'no-evidence' };
		}

		const result = this.#converter.convert({ parsed, supportedTags, targetTag, allowBlocks });
		if (result.status === 'converted')
		{
			return this.#written(result, supportedTags, result.hasFormatting || hasTextSyntax(parsed.root, source));
		}

		if (result.status === 'unsupported')
		{
			return { status: 'unsupported', reason: result.reason };
		}

		return { status: result.status };
	}

	#written(
		result: Extract<MarkdownToBBCodeResult, { status: 'converted' }>,
		supportedTags: readonly string[],
		formatted: boolean,
	): MarkdownPasteConversionResult
	{
		// A result without formatting is pasted as plain text, unless the source spells its text in Markdown.
		if (!formatted)
		{
			return { status: 'unsupported', reason: 'no-evidence' };
		}

		try
		{
			// The editor reads with linkify on when it can hold a url, so the check follows the same rule.
			const linkify = supportedTags.some((tag) => tag.toLowerCase() === 'url');

			return {
				status: 'converted',
				bbcode: serialize(result.root, this.#converter.getLimits(), linkify),
				kind: result.kind,
				hasFormatting: true,
				lossy: result.lossy,
				diagnostics: result.diagnostics,
			};
		}
		catch (error)
		{
			if (!(error instanceof ConversionRefusal))
			{
				throw error;
			}

			return error.status === 'unsupported'
				? { status: 'unsupported', reason: 'lossy-content' } : { status: 'limit-exceeded' }
			;
		}
	}
}
