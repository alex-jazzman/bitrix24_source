/**
 * @module im/messenger/controller/dialog/lib/pin/list-source
 */
jn.define('im/messenger/controller/dialog/lib/pin/list-source', (require, exports, module) => {
	const { Type } = require('type');
	const { Color } = require('tokens');
	const { createTestIdGenerator } = require('utils/test');
	const { PinListFilter } = require('im/messenger/const');
	const { PinOrder } = require('im/messenger/controller/dialog/lib/pin/order');
	const { DateHelper } = require('im/messenger/lib/helper');
	const { DateFormatter } = require('im/messenger/lib/date-formatter');
	const { parser } = require('im/messenger/lib/parser');

	const INERT_OPENING_BRACKET = `[${String.fromCodePoint(0x200B)}`;

	/** @type {WeakMap<PinOrderEntry, {files: Array, preview: string}>} */
	const previewCache = new WeakMap();

	const PinListItemAction = Object.freeze({
		goToMessage: 'goToMessage',
		deletePin: 'deletePin',
		deletePersonalPin: 'deletePersonalPin',
	});

	/**
	 * The single place the pin list reads what to draw: the merged records, the filter, the
	 * counters, the search fold and the props of a cell. The view only lays those props out.
	 *
	 * @class PinListSource
	 */
	class PinListSource
	{
		/**
		 * @param {PinOrderBlocks} blocks
		 * @return {Array<PinOrderEntry>}
		 */
		static entries(blocks)
		{
			return PinOrder.headerSequence(blocks);
		}

		/**
		 * @param {PinOrderEntry} entry
		 * @return {string}
		 */
		static key(entry)
		{
			const kind = entry.isPersonal ? PinListFilter.personal : PinListFilter.common;

			return `${entry.messageId}-${kind}`;
		}

		/**
		 * The mark belongs to the record and not to the chosen filter (AC-009): a personal record
		 * carries it under every filter and inside the search output, where the choice of the
		 * filter is not even on the screen.
		 *
		 * @param {PinOrderEntry} entry
		 * @return {boolean}
		 */
		static mark(entry)
		{
			return Boolean(entry.isPersonal);
		}

		/**
		 * Narrows the merged sequence and does not reorder what remains.
		 *
		 * @param {Array<PinOrderEntry>} entries
		 * @param {PinListFilterId} filter
		 * @return {Array<PinOrderEntry>}
		 */
		static visible(entries, filter)
		{
			if (filter === PinListFilter.personal)
			{
				return entries.filter((entry) => entry.isPersonal);
			}

			if (filter === PinListFilter.common)
			{
				return entries.filter((entry) => !entry.isPersonal);
			}

			return entries;
		}

		/**
		 * @param {Array<PinOrderEntry>} entries
		 * @return {number}
		 */
		static listCount(entries)
		{
			return entries.length;
		}

		/**
		 * @param {Array<PinOrderEntry>} entries
		 * @param {PinListFilterId} filter
		 * @return {number}
		 */
		static count(entries, filter)
		{
			return PinListSource.visible(entries, filter).length;
		}

		/**
		 * @param {Array<PersonalPinModelState>} [personalPins]
		 * @return {boolean}
		 */
		static hasPersonal(personalPins = [])
		{
			return (personalPins ?? []).length > 0;
		}

		/**
		 * @param {PinOrderBlocks} blocks
		 * @return {Array<Array<PinModelState>|Array<PersonalPinModelState>>}
		 */
		static drawnSets({ commonPins = [], personalPins = [] })
		{
			const sets = [];

			if (commonPins.length > 0)
			{
				sets.push(commonPins);
			}

			if (personalPins.length > 0)
			{
				sets.push(personalPins);
			}

			return sets;
		}

		/**
		 * Completeness of the sets that actually draw a record. An empty set is not asked: there is
		 * nothing in it to search, and while the entry of its kind is closed its flag stays raised.
		 * A missing hasNextPage is raised: unknown means incomplete.
		 *
		 * @param {PinListSourceParams} params
		 * @return {boolean}
		 */
		static isComplete({
			commonPins = [],
			personalPins = [],
			commonHasNextPage = true,
			personalHasNextPage = true,
		})
		{
			const flags = [];

			if (commonPins.length > 0)
			{
				flags.push(commonHasNextPage);
			}

			if (personalPins.length > 0)
			{
				flags.push(personalHasNextPage);
			}

			return flags.length > 0 && flags.every((hasNextPage) => !hasNextPage);
		}

		/**
		 * @param {PinListSourceParams} params
		 * @return {boolean}
		 */
		static searchable(params)
		{
			return PinListSource.isComplete(params);
		}

		/**
		 * A viewer who has no personal mark has nothing to switch between, so the row of filters is
		 * spared. A chosen kind keeps it on screen anyway: taking the last personal mark off while
		 * the personal filter stands would otherwise leave the screen on an empty state with no way
		 * back to the shared records.
		 *
		 * @param {PinListSourceParams} params
		 * @param {PinListFilterId} [filter=PinListFilter.all]
		 * @return {boolean}
		 */
		static filterable(params, filter = PinListFilter.all)
		{
			if (!PinListSource.isComplete(params))
			{
				return false;
			}

			return PinListSource.hasPersonal(params.personalPins)
				|| filter === PinListFilter.personal
				|| filter === PinListFilter.common
			;
		}

		/**
		 * The query and the searched text are folded the same way. A comparison in JS only needs
		 * the locale-aware fold; the helpers of `db/helper` spell SQL variants and cannot filter
		 * an array in memory.
		 *
		 * @param {string} text
		 * @return {string}
		 */
		static foldForSearch(text)
		{
			if (!Type.isString(text))
			{
				return '';
			}

			return text.trim().toLocaleLowerCase(env.languageId);
		}

		/**
		 * @param {string} text
		 * @param {string} searchText already folded
		 * @return {boolean}
		 */
		static matchesSearchText(text, searchText)
		{
			return Type.isStringFilled(text)
				&& PinListSource.foldForSearch(text).includes(searchText);
		}

		/**
		 * Search narrows every entry, not the slice of the selected filter (AC-012a), and does not
		 * reorder what remains. It matches the preview of the message, never the name of the author.
		 *
		 * @param {Array<PinOrderEntry>} entries
		 * @param {string} query
		 * @param {PinListCellContext} [context]
		 * @return {Array<PinOrderEntry>}
		 */
		static filterBySearch(entries, query, context = {})
		{
			const searchText = PinListSource.foldForSearch(query);

			if (searchText === '')
			{
				return entries;
			}

			return entries.filter((entry) => {
				return PinListSource.matchesSearchText(
					PinListSource.#previewOf(entry, context),
					searchText,
				);
			});
		}

		/**
		 * Neutralize `[` so a preview the sender typed cannot become a BBCode tag. A zero-width
		 * space after the bracket is the same inert form the message parser uses in a table cell.
		 *
		 * @param {string} text
		 * @return {string}
		 */
		static escapeForBbcode(text)
		{
			if (!Type.isString(text) || text === '')
			{
				return '';
			}

			return text.replaceAll('[', INERT_OPENING_BRACKET);
		}

		/**
		 * Wraps each match in `[color=...]` after the preview is defanged. When locale lowercasing
		 * changes length, the mapping from the folded string back to the preview is lost and the
		 * escaped preview is returned without a colour wrap.
		 *
		 * @param {string} preview
		 * @param {string} query
		 * @return {string}
		 */
		static highlightPreview(preview, query)
		{
			const searchText = PinListSource.foldForSearch(query);
			if (searchText === '' || !Type.isStringFilled(preview))
			{
				return '';
			}

			const foldedPreview = preview.toLocaleLowerCase(env.languageId);
			if (foldedPreview.length !== preview.length)
			{
				return PinListSource.escapeForBbcode(preview);
			}

			const colorHex = Color.accentMainPrimary.toHex();
			let result = '';
			let cursor = 0;
			let found = foldedPreview.indexOf(searchText, cursor);

			while (found !== -1)
			{
				const match = PinListSource.escapeForBbcode(
					preview.slice(found, found + searchText.length),
				);
				result += PinListSource.escapeForBbcode(preview.slice(cursor, found));
				result += `[color=${colorHex}]${match}[/color]`;
				cursor = found + searchText.length;
				found = foldedPreview.indexOf(searchText, cursor);
			}

			result += PinListSource.escapeForBbcode(preview.slice(cursor));

			return result;
		}

		/**
		 * Action ids of a row: the swipe id and the long-tap items. The kind of the mark is the
		 * id itself, not the caption and not a section code. A personal row can always be taken
		 * off; a shared row only when the viewer may pin for everyone.
		 *
		 * @param {PinOrderEntry|{isPersonal?: boolean}} entry
		 * @param {boolean} [canUnpinCommon=true]
		 * @return {PinListCellActions}
		 */
		static createCellActions(entry, canUnpinCommon = true)
		{
			const unpinActionId = PinListSource.unpinActionId(entry, canUnpinCommon);
			const menuActionIds = unpinActionId === null
				? [PinListItemAction.goToMessage]
				: [PinListItemAction.goToMessage, unpinActionId]
			;

			return {
				unpinActionId,
				menuActionIds,
			};
		}

		/**
		 * @param {PinOrderEntry|{isPersonal?: boolean}} entry
		 * @param {boolean} [canUnpinCommon=true]
		 * @return {PinListItemActionId | null}
		 */
		static unpinActionId(entry, canUnpinCommon = true)
		{
			if (Boolean(entry?.isPersonal))
			{
				return PinListItemAction.deletePersonalPin;
			}

			return canUnpinCommon ? PinListItemAction.deletePin : null;
		}

		/**
		 * @param {PinListItemActionId | string} actionId
		 * @return {boolean}
		 */
		static unpinIsPersonal(actionId)
		{
			return actionId === PinListItemAction.deletePersonalPin;
		}

		/**
		 * @param {PinOrderEntry} entry
		 * @param {PinListCellContext} [context]
		 * @param {string} [query]
		 * @param {boolean} [canUnpinCommon=true]
		 * @return {PinListCellProps}
		 */
		static createCellProps(entry, context = {}, query = '', canUnpinCommon = true)
		{
			const users = context.users ?? {};
			const message = entry.message ?? {};
			const author = users[message.authorId];
			const dateValue = DateHelper.cast(message.date, null);
			const kind = entry.isPersonal ? PinListFilter.personal : PinListFilter.common;
			const getTestId = createTestIdGenerator({
				prefix: `pin-list-item-${entry.messageId}-${kind}`,
			});
			const preview = PinListSource.#previewOf(entry, context);
			const actions = PinListSource.createCellActions(entry, canUnpinCommon);

			return {
				key: PinListSource.key(entry),
				messageId: entry.messageId,
				isPersonal: Boolean(entry.isPersonal),
				authorId: Type.isNumber(message.authorId) ? message.authorId : 0,
				authorName: author?.name ?? '',
				avatarUri: Type.isStringFilled(author?.avatar) ? author.avatar : '',
				preview,
				highlightedPreview: PinListSource.highlightPreview(preview, query),
				date: Type.isDate(dateValue) ? Math.round(dateValue.getTime() / 1000) : 0,
				displayedDate: Type.isDate(dateValue) ? DateFormatter.getRecentFormat(dateValue) : '',
				showMark: PinListSource.mark(entry),
				unpinActionId: actions.unpinActionId,
				menuActionIds: actions.menuActionIds,
				testId: {
					item: getTestId(),
					title: getTestId('title'),
					mark: getTestId('mark'),
					preview: getTestId('preview'),
					date: getTestId('date'),
					avatar: getTestId('avatar'),
				},
			};
		}

		/**
		 * Files are passed in so simplifyMessage does not read the store itself.
		 *
		 * @param {PinOrderEntry} entry
		 * @param {PinListCellContext} [context]
		 * @return {string}
		 */
		static #previewOf(entry, context = {})
		{
			const message = entry?.message;
			if (!message)
			{
				return '';
			}

			const files = context.files ?? [];
			// One record is asked for its preview twice per snapshot: by the search filter and by the
			// props of its cell. simplifyMessage is the expensive half of both. Records are built
			// anew by every merge, so the cache dies with the snapshot that made them, and the files
			// are compared by identity so that a different context never reuses a preview.
			const cached = previewCache.get(entry);
			if (cached && cached.files === files)
			{
				return cached.preview;
			}

			const simplified = parser.simplifyMessage(message, files);
			const preview = Type.isString(simplified) ? simplified : '';
			previewCache.set(entry, { files, preview });

			return preview;
		}
	}

	module.exports = { PinListSource, PinListItemAction };
});
