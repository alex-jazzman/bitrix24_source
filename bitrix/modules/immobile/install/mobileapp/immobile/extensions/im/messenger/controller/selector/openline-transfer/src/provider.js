/**
 * @module im/messenger/controller/selector/openline-transfer/src/provider
 */
jn.define('im/messenger/controller/selector/openline-transfer/src/provider', (require, exports, module) => {
	const { Type } = require('type');
	const { DialogSelectorProvider } = require('im/messenger/controller/selector/dialog/provider');

	const OpenlineTransferScope = Object.freeze({
		users: 'users',
		lines: 'lines',
	});

	const LINE_AVATAR_COLOR = '#16938b';

	/**
	 * @desc Employees come from the messenger search, the queues of the active lines are listed locally.
	 */
	class OpenlineTransferProvider extends DialogSelectorProvider
	{
		/**
		 * @param {string} context
		 * @param {DialogSelectorProviderOptions} options
		 */
		constructor(context, options = {})
		{
			super(context, {
				...options,
				onlyUsers: true,
				withCurrentUser: false,
				excludeGuests: true,
				onlyEmployees: true,
			});

			/** @type {Array<{ id: number, name: string }>} */
			this.queues = [];
			this.scope = OpenlineTransferScope.users;
		}

		/**
		 * @param {Array<{ id: number, name: string }>} lines
		 * @return {void}
		 */
		setQueues(lines)
		{
			this.queues = Type.isArray(lines) ? lines : [];
		}

		/**
		 * @desc The text left in the search field is searched in the new scope, an empty field lists the scope.
		 * @param {'users'|'lines'} scope
		 * @param {string} [text='']
		 * @return {void}
		 */
		setScope(scope, text = '')
		{
			this.scope = scope === OpenlineTransferScope.lines ? OpenlineTransferScope.lines : OpenlineTransferScope.users;
			this.searchProvider.cancelDelayedSearch();
			this.processedQuery = '';

			const query = String(text ?? '').trim();
			if (query !== '')
			{
				this.doSearch(query);

				return;
			}

			this.queryString = '';
			this.loadRecent();
		}

		/**
		 * @desc An employee search answered after the switch to the lines or after a newer query is dropped.
		 * @protected
		 * @param {string} [query]
		 * @return {boolean}
		 */
		isSearchResultActual(query)
		{
			if (this.scope !== OpenlineTransferScope.users)
			{
				return false;
			}

			return query === undefined || query === this.processedQuery;
		}

		loadRecent()
		{
			if (this.scope !== OpenlineTransferScope.lines)
			{
				super.loadRecent();

				return;
			}

			this.items = this.getQueueItems(this.queues);
			this.listener.onRecentResult(this.items, true);
		}

		/**
		 * @param {string} query
		 * @return {void}
		 */
		doSearch(query)
		{
			if (this.scope !== OpenlineTransferScope.lines)
			{
				super.doSearch(query);

				return;
			}

			// The widget takes the result only while the query of the provider is the trimmed text of its field.
			this.queryString = String(query ?? '').trim();
			const currentQuery = this.queryString.toLocaleLowerCase(env.languageId);
			const lines = currentQuery === ''
				? this.queues
				: this.queues.filter((line) => line.name.toLocaleLowerCase(env.languageId).includes(currentQuery))
			;

			this.listener.onFetchResult(this.getQueueItems(lines), true);
		}

		/**
		 * @desc The row of a line repeats the legacy transfer selector: a letter avatar and the line name only.
		 * @private
		 * @param {Array<{ id: number, name: string }>} lines
		 * @return {Array<object>}
		 */
		getQueueItems(lines)
		{
			return lines.map(({ id, name }) => ({
				id: `queue${id}`,
				title: name,
				shortTitle: name,
				useLetterImage: true,
				imageUrl: '',
				color: LINE_AVATAR_COLOR,
				sectionCode: 'common',
				// Without the info type the single choice list draws a checkbox and never reports the selection.
				type: 'info',
				params: {
					id: `queue${id}`,
					type: 'queue',
				},
			}));
		}
	}

	module.exports = { OpenlineTransferProvider, OpenlineTransferScope };
});
