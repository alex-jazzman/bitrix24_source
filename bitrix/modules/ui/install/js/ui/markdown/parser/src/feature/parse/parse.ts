import { Type } from 'main.core';

import {
	type MarkdownParserOptions,
	type MarkdownParseResult,
	type MarkdownRootNode,
	type MarkdownVisitor,
} from '../../model/document/types';
import { LimitExceeded, readLimits, type Limits } from '../../lib/limits/limits';
import { NodeFactory } from '../create-node/create-node';
import { parseBlocks } from '../block/block';
import { parseInline } from '../inline/inline';
import { visit } from '../visit/visit';
import { type ParseContext } from './context';

export class MarkdownParser
{
	#limits: Limits;
	#relaxedOrderedNesting: boolean;

	constructor(options: MarkdownParserOptions = {})
	{
		if (!Type.isPlainObject(options))
		{
			throw new TypeError('options must be an object');
		}

		if (Object.hasOwn(options, 'dialect'))
		{
			throw new RangeError('dialect option is no longer supported');
		}
		this.#limits = readLimits(options.limits);
		const relaxed = Type.isUndefined(options.relaxedOrderedNesting) ? false : options.relaxedOrderedNesting;
		if (!Type.isBoolean(relaxed))
		{
			throw new TypeError('relaxedOrderedNesting must be a boolean');
		}
		this.#relaxedOrderedNesting = relaxed;
	}

	parse(source: string): MarkdownParseResult
	{
		if (!Type.isString(source))
		{
			throw new TypeError('source must be a string');
		}
		const base = { source, dialect: 'gfm' as const, schemaVersion: 1 as const };
		try
		{
			if (source.length > this.#limits.maxSourceLength)
			{
				throw new LimitExceeded('source-length', this.#limits.maxSourceLength, source.length);
			}
			const context: ParseContext = {
				factory: new NodeFactory(this.#limits),
				definitions: [],
				references: new Map(),
				pending: [],
				relaxedOrderedNesting: this.#relaxedOrderedNesting,
			};
			const root = context.factory.create({
				type: 'root' as const,
				range: { start: 0, end: source.length },
				children: [] as MarkdownRootNode['children'],
				definitions: context.definitions,
			}, 0);
			root.children = parseBlocks(source, context);
			for (const pending of context.pending)
			{
				pending.target.children = parseInline(pending.source, context, pending.depth);
			}

			return { ...base, status: 'ok', root, diagnostics: [] };
		}
		catch (error)
		{
			if (!(error instanceof LimitExceeded))
			{
				throw error;
			}

			return {
				...base,
				status: 'limit-exceeded',
				root: null,
				diagnostics: [{ code: error.code, limit: error.limit, actual: error.actual }],
			};
		}
	}

	visit(root: MarkdownRootNode, visitor: MarkdownVisitor): void
	{
		visit(root, visitor);
	}
}
