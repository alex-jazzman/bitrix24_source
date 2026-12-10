/**
 * @module im/messenger/lib/element/dialog/message/block/markdown
 */
jn.define('im/messenger/lib/element/dialog/message/block/markdown', (require, exports, module) => {
	const { Type } = require('type');
	const { BlockElementType } = require('im/messenger/const');
	const { parser } = require('im/messenger/lib/parser');
	const { getLoggerWithContext } = require('im/messenger/lib/logger');

	const logger = getLoggerWithContext('dialog-element--custom-message', 'BlockMarkdown');

	// A text block is split around the structures the bubble draws as views of their own. The first
	// fragment keeps the id of the block, the next ones get `<id>#md<k>`, so a native tap on any
	// fragment can be traced back to the block of the model.
	const FRAGMENT_ID_SEPARATOR = '#md';
	const FRAGMENT_ID_SUFFIX = new RegExp(`${FRAGMENT_ID_SEPARATOR}\\d+$`);

	const BuilderPartType = Object.freeze({
		text: 'text',
		code: 'code',
		quote: 'quote-inactive',
		table: 'gfmTable',
	});

	// `footer` is the server shape of the footer, `buttons` and `chips` are the shape native reads
	const FOOTER_FIELDS = ['footer', 'buttons', 'chips'];

	/**
	 * @class BlockMarkdown
	 */
	class BlockMarkdown
	{
		/**
		 * Converts the Markdown of the builder text fields into canonical BBCode and splits a text block
		 * around a table, a code block and a quote. Reads no feature flags: the caller decides whether
		 * builder Markdown is on. An element that fails to convert is passed as it came.
		 *
		 * @param {Array<BaseBlockElementType>} elements
		 * @return {Array<BaseBlockElementType>}
		 */
		static convert(elements)
		{
			if (!Type.isArrayFilled(elements))
			{
				return elements;
			}

			const usedIds = new Set(elements.map((element) => String(element?.id)));
			const result = [];

			for (const element of elements)
			{
				try
				{
					result.push(...BlockMarkdown.#convertElement(element, usedIds));
				}
				catch (error)
				{
					logger.error('convert: element is passed as is', element?.id, error);
					result.push(element);
				}
			}

			return result;
		}

		/**
		 * Native reports the id of the fragment it draws; the model knows only the source block.
		 * An exact match comes first: a real id may itself end with `#md<k>`.
		 *
		 * @param {string} elementId
		 * @param {Array<{id: string}>} elements
		 * @return {string}
		 */
		static resolveElementId(elementId, elements)
		{
			const id = String(elementId);
			if (!Type.isArray(elements) || elements.some((element) => String(element?.id) === id))
			{
				return id;
			}

			return id.replace(FRAGMENT_ID_SUFFIX, '');
		}

		/**
		 * @param {BaseBlockElementType} element
		 * @param {Set<string>} usedIds
		 * @return {Array<BaseBlockElementType>}
		 */
		static #convertElement(element, usedIds)
		{
			switch (element?.type)
			{
				case BlockElementType.text:
					return Type.isNil(element.fold)
						? BlockMarkdown.#splitText(element, usedIds)
						: [BlockMarkdown.#convertRichText(element)];

				case BlockElementType.card:
					return [BlockMarkdown.#convertRichText(element)];

				case BlockElementType.orderedList:
				case BlockElementType.unorderedList:
					return [BlockMarkdown.#convertListItems(element)];

				case BlockElementType.table:
					return [BlockMarkdown.#convertTableCells(element)];

				default:
					return [element];
			}
		}

		/**
		 * @param {BaseTextBlockElementType} element
		 * @param {Set<string>} usedIds
		 * @return {Array<BaseBlockElementType>}
		 */
		static #splitText(element, usedIds)
		{
			if (!Type.isStringFilled(element.text))
			{
				return [element];
			}

			const parts = parser.decodeBuilderText(element.text);
			if (!Type.isArrayFilled(parts))
			{
				return [element];
			}

			const fields = { ...element };
			for (const field of FOOTER_FIELDS)
			{
				delete fields[field];
			}

			// Native draws a fragment by a string id only, so a numeric id of the block is cast.
			const sourceId = String(element.id);
			const nextFragmentId = BlockMarkdown.#createFragmentIdGenerator(sourceId, usedIds);
			const fragments = parts.map((part, index) => {
				const id = index === 0 ? sourceId : nextFragmentId();

				return BlockMarkdown.#createFragment(part, id, fields);
			});

			const lastFragment = fragments[fragments.length - 1];
			for (const field of FOOTER_FIELDS)
			{
				if (Object.prototype.hasOwnProperty.call(element, field))
				{
					lastFragment[field] = element[field];
				}
			}

			return fragments;
		}

		/**
		 * @param {{type: string, text?: string, header?: Array, rows?: Array}} part
		 * @param {string} id
		 * @param {BaseTextBlockElementType} fields - the text block without its footer
		 * @return {BaseBlockElementType}
		 */
		static #createFragment(part, id, fields)
		{
			switch (part.type)
			{
				case BuilderPartType.table:
					return BlockMarkdown.#withSources(
						{ id, type: BlockElementType.markdownTable, header: part.header, rows: part.rows },
						fields,
					);

				case BuilderPartType.code:
					return BlockMarkdown.#withSources(
						{ id, type: BlockElementType.markdownCode, text: part.text },
						fields,
					);

				case BuilderPartType.quote:
					return BlockMarkdown.#withSources(
						{ id, type: BlockElementType.markdownQuote, text: part.text },
						fields,
					);

				default:
					return { ...fields, id, text: part.text };
			}
		}

		/**
		 * The sources button is built from the elements of the model, so a block made of a table, code or
		 * a quote alone must not lose it. Native never gets the field: it is stripped before the payload.
		 *
		 * @param {BaseBlockElementType} fragment
		 * @param {BaseTextBlockElementType} fields
		 * @return {BaseBlockElementType}
		 */
		static #withSources(fragment, fields)
		{
			if (Object.prototype.hasOwnProperty.call(fields, 'sources'))
			{
				fragment.sources = fields.sources;
			}

			return fragment;
		}

		/**
		 * The fragment ids are checked against every id of the message: the sender sets the ids, so
		 * `<id>#md<k>` may already belong to another block.
		 *
		 * @param {string} id
		 * @param {Set<string>} usedIds
		 * @return {function(): string}
		 */
		static #createFragmentIdGenerator(id, usedIds)
		{
			let index = 1;

			return () => {
				let fragmentId = `${id}${FRAGMENT_ID_SEPARATOR}${index}`;
				while (usedIds.has(fragmentId))
				{
					index++;
					fragmentId = `${id}${FRAGMENT_ID_SEPARATOR}${index}`;
				}

				index++;
				usedIds.add(fragmentId);

				return fragmentId;
			};
		}

		/**
		 * A field drawn as one text view: the structures stay as typed.
		 *
		 * @param {BaseTextBlockElementType|CardBlockElementType} element
		 * @return {BaseTextBlockElementType|CardBlockElementType}
		 */
		static #convertRichText(element)
		{
			if (!Type.isStringFilled(element.text))
			{
				return element;
			}

			return { ...element, text: parser.decodeBuilderRichText(element.text) };
		}

		/**
		 * @param {OrderedListBlockElementType|UnorderedListBlockElementType} element
		 * @return {OrderedListBlockElementType|UnorderedListBlockElementType}
		 */
		static #convertListItems(element)
		{
			if (!Type.isArrayFilled(element.elements))
			{
				return element;
			}

			return {
				...element,
				elements: element.elements.map((item) => BlockMarkdown.#convertInlineText(item)),
			};
		}

		/**
		 * @param {TableBlockElementType} element
		 * @return {TableBlockElementType}
		 */
		static #convertTableCells(element)
		{
			if (!Type.isArrayFilled(element.rows))
			{
				return element;
			}

			return {
				...element,
				rows: element.rows.map((row) => {
					return Type.isArray(row) ? row.map((cell) => BlockMarkdown.#convertInlineText(cell)) : row;
				}),
			};
		}

		/**
		 * @param {{text?: string}} item
		 * @return {{text?: string}}
		 */
		static #convertInlineText(item)
		{
			if (!Type.isStringFilled(item?.text))
			{
				return item;
			}

			return { ...item, text: parser.decodeBuilderInlineText(item.text) };
		}
	}

	module.exports = {
		BlockMarkdown,
		FRAGMENT_ID_SEPARATOR,
	};
});
