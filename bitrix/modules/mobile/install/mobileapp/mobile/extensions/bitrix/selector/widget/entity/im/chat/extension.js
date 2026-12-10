/**
 * @module selector/widget/entity/im/chat
 */
jn.define('selector/widget/entity/im/chat', (require, exports, module) => {
	const { Loc } = require('loc');
	const { Type } = require('type');
	const { BaseSelectorEntity } = require('selector/widget/entity');
	const { ChatSelectorProvider, ChatTab, CHAT_ENTITY_ID } = require('selector/providers/chat');
	const {
		ResultEmitter,
		ChatSelectorResultStatus,
		toChatSelectorItem,
	} = require('selector/widget/entity/im/chat/src/result');

	const CONTEXT = 'mobile-chat';

	const BACKDROP = Object.freeze({
		mediumPositionPercent: 85,
		onlyMediumPosition: true,
		horizontalSwipeAllowed: false,
	});

	const TAB_TITLE = Object.freeze({
		[ChatTab.ALL]: 'SELECTOR_IM_CHAT_TAB_ALL',
		[ChatTab.CHANNELS]: 'SELECTOR_IM_CHAT_TAB_CHANNELS',
		[ChatTab.COLLABS]: 'SELECTOR_IM_CHAT_TAB_COLLABS',
		[ChatTab.TASKS]: 'SELECTOR_IM_CHAT_TAB_TASKS',
	});

	const EmptyStatePhrase = Object.freeze({
		RECENT: 'SELECTOR_IM_CHAT_RECENT_EMPTY',
		SEARCH: 'SELECTOR_IM_CHAT_SEARCH_EMPTY',
		LOAD_ERROR: 'SELECTOR_IM_CHAT_LOAD_ERROR',
	});

	const WRITABLE_TAB_EMPTY_PHRASE = Object.freeze({
		[ChatTab.CHANNELS]: 'SELECTOR_IM_CHAT_RECENT_EMPTY_CHANNELS',
		[ChatTab.COLLABS]: 'SELECTOR_IM_CHAT_RECENT_EMPTY_COLLABS',
		[ChatTab.TASKS]: 'SELECTOR_IM_CHAT_RECENT_EMPTY_TASKS',
	});

	class ChatSelector extends BaseSelectorEntity
	{
		/**
		 * @param {Object} options
		 * @return {EntitySelectorWidget}
		 */
		static make(options = {})
		{
			const {
				tabs,
				allowMultipleSelection = false,
				closeOnSelect = true,
				sendButtonName,
				selectedDialogIds = [],
				unselectOnRepeatTap = false,
				onlyWritable = true,
				excludeGuests = true,
				excludeChatTypes = [],
				includeOnly,
				searchAllChats = false,
				context = CONTEXT,
				events = {},
				widgetParams = {},
				searchOptions = {},
				shouldRenderHiddenItemsInList = false,
				...restOptions
			} = options;

			const multiple = allowMultipleSelection === true;
			const closesOnSelect = multiple ? false : closeOnSelect !== false;
			const preselectedDialogIds = (Type.isArray(selectedDialogIds) ? selectedDialogIds : []).map(String);
			const initSelectedIds = preselectedDialogIds.map((dialogId) => [CHAT_ENTITY_ID, dialogId]);
			const emitter = new ResultEmitter({
				multiple,
				closeOnSelect: closesOnSelect,
				unselectOnRepeatTap,
				onResult: events?.onResult,
			});

			const selectorWidget = super.make({
				...restOptions,
				entityIds: [CHAT_ENTITY_ID],
				allowMultipleSelection: multiple,
				closeOnSelect: closesOnSelect,
				initSelectedIds,
				shouldRenderHiddenItemsInList,
				widgetParams: this.prepareChatWidgetParams(widgetParams, multiple, sendButtonName),
				searchOptions: {
					...searchOptions,
					startTypingText: Loc.getMessage('SELECTOR_IM_CHAT_START_TYPING'),
					noResultsText: Loc.getMessage(EmptyStatePhrase.SEARCH),
				},
				scopes: this.getChatScopes(tabs),
				provider: {
					class: ChatSelectorProvider,
					context,
					options: {
						tabs,
						onlyWritable: onlyWritable !== false,
						excludeGuests: excludeGuests !== false,
						excludeChatTypes,
						includeOnly,
						searchAllChats: searchAllChats === true,
						allowMultipleSelection: multiple,
						useLettersForEmptyAvatar: true,
					},
				},
				events: this.composeEvents(events, emitter, () => selectorWidget, new Set(preselectedDialogIds)),
			});

			this.bindEmptyStates(selectorWidget, onlyWritable !== false);

			return selectorWidget;
		}

		static getEntityId()
		{
			return CHAT_ENTITY_ID;
		}

		static getContext()
		{
			return CONTEXT;
		}

		static getTitle()
		{
			return Loc.getMessage('SELECTOR_IM_CHAT_TITLE_SINGLE');
		}

		/**
		 * @param {string[]} [tabs]
		 * @return {Array<{id: string, title: string}>}
		 */
		static getChatScopes(tabs)
		{
			return ChatSelectorProvider.resolveTabs(tabs).map((id) => ({
				id,
				title: Loc.getMessage(TAB_TITLE[id]),
			}));
		}

		/**
		 * @param {Object} widgetParams
		 * @param {boolean} multiple
		 * @param {string} [sendButtonName]
		 * @return {Object}
		 */
		static prepareChatWidgetParams(widgetParams, multiple, sendButtonName)
		{
			const { title, titleParams, backdrop, ...restParams } = widgetParams ?? {};
			const titleCode = multiple ? 'SELECTOR_IM_CHAT_TITLE_MULTIPLE' : 'SELECTOR_IM_CHAT_TITLE_SINGLE';
			const params = {
				...restParams,
				backdrop: { ...BACKDROP, ...backdrop },
				titleParams: {
					...titleParams,
					text: Loc.getMessage(titleCode),
				},
			};

			if (multiple && Type.isStringFilled(sendButtonName))
			{
				params.sendButtonName = sendButtonName;
			}

			return params;
		}

		/**
		 * @param {Object} events
		 * @param {ResultEmitter} emitter
		 * @param {function(): EntitySelectorWidget} getWidget
		 * @param {Set<string>} preselectedDialogIds
		 * @return {Object}
		 */
		static composeEvents(events, emitter, getWidget, preselectedDialogIds)
		{
			const { onResult, ...callerEvents } = events ?? {};

			return {
				...callerEvents,
				onWidgetCreated: (...args) => {
					emitter.reset();
					callerEvents.onWidgetCreated?.(...args);
				},
				onItemSelected: (data) => {
					if (data?.item?.params?.id !== undefined && !data.item.disabled)
					{
						emitter.onItemSelected({
							item: data.item,
							selected: preselectedDialogIds.has(String(data.item.params.id)),
						});
					}
					callerEvents.onItemSelected?.(data);
				},
				onClose: (items) => {
					emitter.onClose(items);
					callerEvents.onClose?.(items);
				},
				onViewHidden: (...args) => {
					emitter.onViewHidden();
					callerEvents.onViewHidden?.(...args);
				},
				onViewRemoved: (...args) => {
					emitter.onViewHidden();
					callerEvents.onViewRemoved?.(...args);
				},
				onWidgetClosed: (...args) => {
					emitter.onViewHidden();
					callerEvents.onWidgetClosed?.(...args);
				},
				onScopeChanged: (data) => {
					getWidget()?.getProvider()?.setScope(data?.scope?.id);
					callerEvents.onScopeChanged?.(data);
				},
			};
		}

		/**
		 * @param {EntitySelectorWidget} widget
		 * @param {boolean} onlyWritable
		 */
		static bindEmptyStates(widget, onlyWritable)
		{
			const provider = widget.getProvider();
			const recentEmptyPhrase = () => (
				(onlyWritable && WRITABLE_TAB_EMPTY_PHRASE[provider.getScope()]) || EmptyStatePhrase.RECENT
			);
			const emptyStateOf = (phrase) => ({ title: Loc.getMessage(phrase) });
			const applyEmptyState = (phrase) => {
				widget.setEmptyState(emptyStateOf(provider.hasLoadError() ? EmptyStatePhrase.LOAD_ERROR : phrase));
			};

			widget.setEmptyState(emptyStateOf(EmptyStatePhrase.RECENT));

			provider.setListener({
				onRecentResult: (...args) => {
					applyEmptyState(recentEmptyPhrase());
					widget.onProviderRecentResult(...args);
				},
				onFetchResult: (...args) => {
					applyEmptyState(EmptyStatePhrase.SEARCH);
					widget.onProviderFetchResult(...args);
				},
			});
		}
	}

	module.exports = { ChatSelector, ChatSelectorResultStatus, ChatTab, toChatSelectorItem };
});
