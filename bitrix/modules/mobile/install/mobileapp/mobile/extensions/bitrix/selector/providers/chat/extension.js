/**
 * @module selector/providers/chat
 */
jn.define('selector/providers/chat', (require, exports, module) => {
	const { Type } = require('type');
	const { BasePickerCache } = require('selector/utils/picker-cache');
	const { CommonSelectorProvider } = require('selector/providers/common');
	const {
		CHAT_ENTITY_ID,
		ChatTab,
		TAB_SECTION,
		IMPLEMENTED_TABS,
		RECENT_LIMIT,
	} = require('selector/providers/chat/src/constants');
	const { mergeSectionResults } = require('selector/providers/chat/src/merge');

	const LOAD_ACTION = 'ui.entityselector.load';
	const SINGLE_CHOICE_ROW_TYPE = 'info';

	class ChatSelectorProvider extends CommonSelectorProvider
	{
		/**
		 * @param {string[]} [tabs]
		 * @return {string[]}
		 */
		static resolveTabs(tabs)
		{
			const passedTabs = Array.isArray(tabs) ? [...new Set(tabs)] : IMPLEMENTED_TABS;

			return [ChatTab.ALL, ...passedTabs.filter((tab) => IMPLEMENTED_TABS.includes(tab))];
		}

		setOptions(options)
		{
			const {
				tabs,
				onlyWritable = true,
				excludeGuests = true,
				excludeChatTypes = [],
				includeOnly,
				allowMultipleSelection = false,
				searchAllChats = false,
			} = options || {};

			this.tabs = ChatSelectorProvider.resolveTabs(tabs);
			this.multipleSelection = allowMultipleSelection === true;
			this.searchAllChats = searchAllChats === true;
			this.filters = {
				onlyWritable: onlyWritable !== false,
				excludeGuests: excludeGuests !== false,
				excludeChatTypes: Type.isArray(excludeChatTypes) ? excludeChatTypes : [],
				includeOnly: Type.isArray(includeOnly) ? includeOnly : null,
			};
			this.scopeId = this.scopeId ?? ChatTab.ALL;
			this.loadError = false;

			super.setOptions(options);
		}

		/**
		 * @param {string} scopeId
		 * @return {string[]}
		 */
		getSectionsForScope(scopeId)
		{
			if (scopeId === ChatTab.ALL)
			{
				return this.tabs.map((tab) => TAB_SECTION[tab]);
			}

			return this.tabs.includes(scopeId) ? [TAB_SECTION[scopeId]] : [];
		}

		/**
		 * @param {string} scopeId
		 */
		setScope(scopeId)
		{
			if (!this.tabs.includes(scopeId))
			{
				return;
			}

			this.scopeId = scopeId;
			this.cache = new BasePickerCache(this.cacheId());
			this.recentLoaded = false;
			this.emptyResults = [];
			this.loadError = false;

			const query = this.queryString;
			if (Type.isStringFilled(query))
			{
				this.runSearchActionDebounced(query);

				return;
			}

			this.loadRecent();
		}

		getScope()
		{
			return this.scopeId;
		}

		hasLoadError()
		{
			return this.loadError;
		}

		/**
		 * @param {string} section
		 * @return {Object}
		 */
		getEntityForSection(section)
		{
			const { onlyWritable, excludeGuests, excludeChatTypes, includeOnly } = this.filters;
			const options = {
				searchRecentSection: section,
				fillDialogByRecent: true,
				onlyWithManageMessagesRight: onlyWritable,
				excludeGuests,
				excludeChatTypes,
			};

			if (includeOnly)
			{
				options.includeOnly = includeOnly;
			}

			return {
				id: CHAT_ENTITY_ID,
				dynamicLoad: true,
				dynamicSearch: true,
				searchable: true,
				fillRecentItems: false,
				options,
			};
		}

		getSortedEntities()
		{
			return this.getSectionsForScope(this.scopeId).map((section) => this.getEntityForSection(section));
		}

		getAjaxDialogForSection(section)
		{
			return {
				...this.getAjaxDialog(),
				entities: [this.getEntityForSection(section)],
			};
		}

		useLettersForEmptyAvatar()
		{
			return true;
		}

		loadRecent(justLoad = false)
		{
			if (justLoad !== true)
			{
				this.resetQuery();
				this.loadError = false;
			}

			super.loadRecent(justLoad);
		}

		fetchRecent(justLoad)
		{
			if (justLoad === true)
			{
				return;
			}

			const scopeId = this.scopeId;
			this.recentRequestId = (this.recentRequestId ?? 0) + 1;
			const recentRequestId = this.recentRequestId;

			this.requestSections((section) => BX.ajax.runAction(LOAD_ACTION, {
				json: { dialog: this.getAjaxDialogForSection(section) },
				getParameters: { context: this.context },
			}).then((response) => response.data.dialog))
				.then((results) => {
					if (scopeId !== this.scopeId || recentRequestId !== this.recentRequestId)
					{
						return;
					}

					this.onRecentLoaded(results);
				})
				.catch(console.error);
		}

		onRecentLoaded(results)
		{
			const pickFromResults = (key) => results.map((result) => this.mapFulfilled(
				result,
				(dialog) => this.pickDialogItems(dialog, key),
			));
			const recent = mergeSectionResults(pickFromResults('recentItems'), { limit: RECENT_LIMIT });
			const preselected = mergeSectionResults(pickFromResults('preselectedItems'));

			this.loadError = recent.failed;

			if (recent.failed)
			{
				this.listener.onRecentResult([], false);

				return;
			}

			this.recentLoaded = true;

			const recentItems = this.prepareResponseItems(recent.items);
			const preselectedItems = this.prepareResponseItems(preselected.items);

			this.cache.save(recentItems, 'recent', { saveDisk: true });
			this.addItems(preselectedItems);

			this.listener.onRecentResult(this.prepareRecentResult(preselectedItems, recentItems), false);
		}

		runSearchAction(query)
		{
			if (this.queryString !== query)
			{
				return;
			}

			const scopeId = this.scopeId;
			this.loadError = false;

			this.requestSections((section) => BX.ajax.runAction(
				this.getSearchAction(),
				this.getSearchActionConfigForSection(query, section),
			).then((response) => this.getItemsFromSearchResponse(response)))
				.then((results) => {
					if (query !== this.queryString || scopeId !== this.scopeId)
					{
						return;
					}

					const { items, failed } = mergeSectionResults(results);
					this.loadError = failed;

					const preparedItems = this.prepareItems(items);
					if (preparedItems.length > 0)
					{
						this.addItems(preparedItems);
					}
					else if (!failed)
					{
						this.emptyResults.push(query);
					}

					this.listener.onFetchResult(preparedItems);
				})
				.catch(console.error);
		}

		getSearchActionConfigForSection(query, section)
		{
			const config = this.getSearchActionConfig(query);
			config.json.dialog = this.getAjaxDialogForSection(section);

			if (this.searchAllChats && section === TAB_SECTION[ChatTab.ALL])
			{
				const [entity] = config.json.dialog.entities;
				entity.options.searchAllChats = true;
			}

			return config;
		}

		addRecentItems()
		{
			return Promise.resolve();
		}

		/**
		 * @param {function(string): Promise} request
		 * @return {Promise<Array<{status: string, value?: any, reason?: any}>>}
		 */
		requestSections(request)
		{
			const sections = this.getSectionsForScope(this.scopeId);

			return Promise.allSettled(sections.map((section) => request(section))).then((results) => {
				results
					.filter(({ status }) => status === 'rejected')
					.forEach(({ reason }) => console.error(reason));

				return results;
			});
		}

		mapFulfilled(result, mapper)
		{
			return result.status === 'fulfilled' ? { ...result, value: mapper(result.value) } : result;
		}

		pickDialogItems(dialog, key)
		{
			const items = Type.isArray(dialog?.items) ? dialog.items : [];
			const references = Type.isArray(dialog?.[key]) ? dialog[key] : [];

			return references
				.map(([entityId, id]) => items.find((item) => (
					item.entityId === entityId && String(item.id) === String(id)
				)))
				.filter(Boolean);
		}

		prepareResponseItems(items)
		{
			return this.prepareItems(items).map((item) => ({
				...item,
				params: { ...item.params, priorityPass: true },
			}));
		}

		prepareItems(items)
		{
			const availableItems = items.filter((item) => item?.hidden !== true);
			const visibleItems = this.filters.onlyWritable
				? availableItems.filter((item) => item?.customData?.chat?.textFieldEnabled !== false)
				: availableItems;

			return super.prepareItems(visibleItems);
		}

		prepareItemForDrawing(entity)
		{
			const hasRemoteAvatar = Type.isStringFilled(entity.avatar) && !entity.avatar.startsWith('data:');
			const avatar = hasRemoteAvatar ? entity.avatar : '';
			const item = super.prepareItemForDrawing({ ...entity, avatar });

			if (!this.multipleSelection)
			{
				item.type = SINGLE_CHOICE_ROW_TYPE;
			}

			if (!item.imageUrl)
			{
				item.imageUrl = null;
				item.color = entity.customData?.chat?.color ?? entity.customData?.user?.color ?? item.color;
			}

			return item;
		}

		id()
		{
			return 'chat';
		}
	}

	module.exports = { ChatSelectorProvider, ChatTab, CHAT_ENTITY_ID };
});
