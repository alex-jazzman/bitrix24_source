/* eslint-disable */
this.BX = this.BX || {};
this.BX.Messenger = this.BX.Messenger || {};
this.BX.Messenger.v2 = this.BX.Messenger.v2 || {};
(function (exports, main_core, im_v2_application_core, im_v2_const, im_v2_lib_copilot, im_v2_lib_layout, im_v2_lib_logger, im_v2_provider_service_message, im_v2_lib_recent, im_v2_lib_utils, im_v2_lib_chat, im_v2_lib_feature, im_v2_lib_rest, im_v2_lib_user) {
	'use strict';

	// The cursor of a list and the conditions it holds under. The cursor is measured in activity dates - the scale
	// the server sorts and cuts its pages by, and a row is measured by the date it stands in the list by.
	class ActivityCursor {
		#date;
		#hasMorePages;
		#pinnedIds;
		constructor(params) {
			const {
				date,
				hasMorePages,
				pinnedIds
			} = params;
			this.#date = im_v2_lib_utils.Utils.date.cast(date, null);
			this.#hasMorePages = hasMorePages;
			this.#pinnedIds = pinnedIds;
		}
		getVisibleCollection(collection) {
			return collection.filter(row => !this.cuts(row));
		}
		cuts(row) {
			if (!this.#isActive()) {
				return false;
			}

			// Nothing but a fake date sorts a row below its activity date, and a row with one is kept anyway.
			if (row.lastActivityDate >= this.#date) {
				return false;
			}
			if (!this.#isSortedByActivity(row)) {
				return false;
			}
			return im_v2_lib_recent.RecentManager.getSortDate(row.dialogId) < this.#date;
		}

		// Before the first page there is no depth yet, and after the last one the whole list is delivered.
		#isActive() {
			return this.#date !== null && this.#hasMorePages;
		}

		// Pinned rows stand apart from the order by date, and a draft or a birthday greeting raises a row on the
		// client only - the cursor says nothing about such rows.
		#isSortedByActivity(row) {
			if (!row.lastActivityDate) {
				return false;
			}
			if (this.#pinnedIds.has(row.dialogId)) {
				return false;
			}
			return !im_v2_lib_recent.RecentManager.hasFakeActivityDate(row.dialogId);
		}
	}

	class UnreadFilter {
		#cursor;
		constructor(cursor) {
			this.#cursor = cursor;
		}
		getVisibleCollection(collection) {
			return collection.filter(row => this.#shows(row));
		}
		#shows(row) {
			const {
				dialogId
			} = row;

			// The row of the chat the user stands in stays whatever its date says. The rule answers whether
			// the row may go right now, so the depth must not take it back either: a chat reached from below
			// the loaded rows is read the moment it opens, and its row would leave under the open chat.
			if (this.#isChatOpen(dialogId)) {
				return true;
			}
			if (!this.#isUnread(dialogId)) {
				return false;
			}
			if (this.#isShownAtAnyDepth(dialogId)) {
				return true;
			}
			return !this.#cursor.cuts(row);
		}

		// A row stands in the list by its last message. A mark by hand and unread in child chats
		// do not move that date, so the depth of the list says nothing about such a row.
		#isShownAtAnyDepth(dialogId) {
			return this.#isMarkedAsUnread(dialogId) || this.#hasUnreadOnlyInChildren(dialogId);
		}
		#isUnread(dialogId) {
			return im_v2_application_core.Core.getStore().getters['recent/isUnread'](dialogId);
		}
		#isChatOpen(dialogId) {
			return im_v2_application_core.Core.getStore().getters['application/isChatOpen'](dialogId);
		}
		#isMarkedAsUnread(dialogId) {
			return im_v2_application_core.Core.getStore().getters['recent/isMarkedAsUnread'](dialogId);
		}
		#hasUnreadOnlyInChildren(dialogId) {
			const chat = im_v2_application_core.Core.getStore().getters['chats/get'](dialogId);
			if (!chat) {
				return false;
			}
			const {
				chatId
			} = chat;
			return im_v2_application_core.Core.getStore().getters['counters/getCounterByChatId'](chatId) === 0 && im_v2_application_core.Core.getStore().getters['counters/getParentsWithUnreadChildren'].has(chatId);
		}
	}

	// Dates in atom format sort lexically, so the smaller one is the deeper one.
	function getDeeperCursorDate(first, second) {
		if (!first) {
			return second;
		}
		if (!second) {
			return first;
		}
		return first < second ? first : second;
	}

	class RecentDataExtractor {
		#restResult;
		#withBirthdays;
		#users = {};
		#chats = {};
		#messages = {};
		#files = {};
		#recentItems = {};
		#stickerMessages = {};
		constructor(params) {
			const {
				rawData,
				withBirthdays = true
			} = params;
			this.#withBirthdays = withBirthdays;
			this.#restResult = rawData;
		}
		getItems() {
			const {
				items = [],
				copilot,
				messagesAutoDeleteConfigs
			} = this.#restResult;
			items.forEach(item => {
				this.#extractUser(item);
				this.#extractChat(item);
				this.#extractNestedChat(item);
				this.#extractMessage(item);
				this.#extractRecentItem(item);
				this.#extractOwnMessage(item);
				this.#extractStickerMessage(item);
			});
			this.#extractBirthdayItems();
			return {
				users: Object.values(this.#users),
				chats: Object.values(this.#chats),
				messages: Object.values(this.#messages),
				files: Object.values(this.#files),
				recentItems: Object.values(this.#recentItems),
				copilot,
				messagesAutoDeleteConfigs,
				stickerMessages: Object.values(this.#stickerMessages)
			};
		}
		#extractUser(item) {
			if (item.user?.id && !this.#users[item.user.id]) {
				this.#users[item.user.id] = item.user;
			}
		}
		#extractChat(item) {
			if (item.type === im_v2_const.ChatType.chat) {
				this.#chats[item.id] = this.#prepareGroupChat(item);
				if (item.user.id && !this.#chats[item.user.id]) {
					this.#chats[item.user.id] = this.#prepareChatForAdditionalUser(item.user);
				}
			} else if (item.type === im_v2_const.ChatType.user) {
				const existingRecentItem = im_v2_application_core.Core.getStore().getters['recent/get'](item.user.id);
				// we should not update real chat with "default" chat data
				if (!existingRecentItem || !item.options.default_user_record) {
					this.#chats[item.user.id] = this.#prepareChatForUser(item);
				}
			}
		}
		#extractMessage(item) {
			const message = item.message;
			if (!message) {
				return;
			}
			if (message.id === 0) {
				message.id = `${im_v2_const.FakeMessagePrefix}-${item.id}`;
			}
			let viewedByOthers = false;
			if (message.status === im_v2_const.MessageStatus.delivered) {
				viewedByOthers = true;
			}
			const existingMessage = im_v2_application_core.Core.getStore().getters['messages/getById'](message.id);
			// recent has shortened attach format, we should not rewrite attach if model has it
			if (main_core.Type.isArrayFilled(existingMessage?.attach)) {
				delete message.attach;
			}
			if (main_core.Type.isPlainObject(message.file)) {
				const file = message.file;
				if (existingMessage) {
					// recent doesn't know about several files in one message,
					// we should not rewrite message files, so we merge it.
					message.files = this.#mergeFileIds(existingMessage, file.id);
				} else {
					message.files = [file.id];
				}
				const existingFile = im_v2_application_core.Core.getStore().getters['files/get'](file.id);
				// recent has shortened file format, we should not rewrite file if model has it
				if (!existingFile) {
					this.#files[file.id] = file;
				}
			}
			this.#messages[message.id] = {
				...message,
				viewedByOthers
			};
		}
		#extractRecentItem(item) {
			const messageId = item.message?.id ?? 0;
			this.#recentItems[item.id] = {
				...item,
				messageId
			};
		}
		#extractBirthdayItems() {
			if (!this.#withBirthdays) {
				return;
			}
			const {
				birthdayList = []
			} = this.#restResult;
			birthdayList.forEach(item => {
				if (im_v2_application_core.Core.getUserId() === item.id) {
					return;
				}
				if (!this.#users[item.id]) {
					this.#users[item.id] = item;
				}
				if (!this.#chats[item.id]) {
					this.#chats[item.id] = this.#prepareChatForAdditionalUser(item);
				}
				if (!this.#recentItems[item.id]) {
					const messageId = `${im_v2_const.FakeMessagePrefix}-${item.id}`;
					this.#recentItems[item.id] = {
						...this.#getBirthdayPlaceholder(item),
						messageId
					};
					this.#messages[messageId] = {
						id: messageId
					};
				}
			});
		}
		#extractStickerMessage(item) {
			const messageId = item.message?.id;
			if (!messageId || !item.message.sticker) {
				return;
			}
			this.#stickerMessages[messageId] = {
				...item.message.sticker,
				messageId
			};
		}
		#extractNestedChat(item) {
			const nestedChat = item.nestedChat;
			if (nestedChat?.id && !this.#chats[nestedChat.id]) {
				this.#chats[nestedChat.id] = {
					...nestedChat
				};
			}
		}
		#extractOwnMessage(item) {
			const ownMessageId = item.ownMessageId;
			if (!main_core.Type.isNumber(ownMessageId) || ownMessageId <= 0) {
				return;
			}
			const ownMessage = item.ownMessage;
			if (main_core.Type.isPlainObject(ownMessage) && ownMessage.id && !this.#messages[ownMessage.id]) {
				this.#messages[ownMessage.id] = {
					...ownMessage
				};
			}
			const recentItem = this.#recentItems[item.id];
			if (recentItem) {
				recentItem.ownMessageId = ownMessageId;
			}
		}
		#prepareGroupChat(item) {
			return {
				...item.chat,
				dialogId: item.id
			};
		}
		#prepareChatForUser(item) {
			return {
				chatId: item.chat_id,
				avatar: item.user.avatar,
				color: item.user.color,
				dialogId: item.id,
				name: item.user.name,
				type: im_v2_const.ChatType.user,
				role: im_v2_const.UserRole.member,
				backgroundId: item.chat.background_id,
				textFieldEnabled: item.chat.text_field_enabled,
				muteList: item.chat.mute_list
			};
		}
		#prepareChatForAdditionalUser(user) {
			return {
				dialogId: user.id,
				avatar: user.avatar,
				color: user.color,
				name: user.name,
				type: im_v2_const.ChatType.user,
				role: im_v2_const.UserRole.member
			};
		}
		#getBirthdayPlaceholder(item) {
			return {
				id: item.id,
				isBirthdayPlaceholder: true
			};
		}
		#mergeFileIds(existingMessage, fileId) {
			const existingMessageFilesIds = existingMessage.files.map(id => {
				return Number.parseInt(id, 10);
			});
			const setOfFileIds = new Set([...existingMessageFilesIds, fileId]);
			return [...setOfFileIds];
		}
	}

	class LegacyRecentService {
		static instance = null;
		dataIsPreloaded = false;
		itemsPerPage = 50;
		isLoading = false;
		pagesLoaded = 0;
		hasMoreItems = true;
		#cursorDate = '';
		static getInstance() {
			if (!this.instance) {
				this.instance = new this();
			}
			return this.instance;
		}

		// region public
		loadFirstPage({
			ignorePreloadedItems = false
		} = {}) {
			if (this.dataIsPreloaded && !ignorePreloadedItems) {
				im_v2_lib_logger.Logger.warn('Im.RecentList: first page was preloaded');
				return Promise.resolve();
			}
			this.isLoading = true;
			return this.requestItems({
				firstPage: true
			});
		}
		loadNextPage() {
			if (this.isLoading || !this.hasMoreItems) {
				return Promise.resolve();
			}
			this.isLoading = true;
			return this.requestItems();
		}
		hasMoreItemsToLoad() {
			return this.hasMoreItems;
		}
		getLastMessageDate() {
			return this.#cursorDate;
		}

		// The singleton outlives its list: a list entered again starts from its first page, not from the old depth.
		resetCursor() {
			this.#cursorDate = '';
		}
		getUnreadMode() {
			return false;
		}
		getCollection() {
			// the filter is a slice of the same general list, and its pages are seeded there too
			const collection = im_v2_application_core.Core.getStore().getters['recent/getSortedCollection']({
				type: im_v2_const.RecentType.default
			});

			// built on every call: the cursor date is not reactive, so each recount has to read it afresh
			const cursor = new ActivityCursor({
				date: this.getLastMessageDate(),
				hasMorePages: this.hasMoreItemsToLoad(),
				pinnedIds: im_v2_lib_recent.RecentManager.getPinnedIds(collection)
			});
			if (this.getUnreadMode()) {
				return new UnreadFilter(cursor).getVisibleCollection(collection);
			}
			return cursor.getVisibleCollection(collection);
		}
		setPreloadedData(params) {
			im_v2_lib_logger.Logger.warn('Im.RecentList: setting preloaded data', params);
			const {
				hasMore
			} = params;
			this.#handlePaginationField(params);
			if (!hasMore) {
				this.hasMoreItems = false;
			}
			this.dataIsPreloaded = true;
			void this.updateModels(params);
		}
		hideChat(dialogId) {
			im_v2_lib_logger.Logger.warn('Im.RecentList: hide chat', dialogId);
			const recentItem = im_v2_application_core.Core.getStore().getters['recent/get'](dialogId);
			if (!recentItem) {
				return;
			}
			void im_v2_application_core.Core.getStore().dispatch('recent/hide', {
				dialogId
			});
			im_v2_lib_layout.LayoutManager.getInstance().clearCurrentChat(dialogId);
			im_v2_application_core.Core.getRestClient().callMethod(im_v2_const.RestMethod.imRecentHide, {
				DIALOG_ID: dialogId
			}).catch(result => {
				console.error('Im.RecentList: hide chat error', result.error());
			});
		}
		// endregion public

		async requestItems({
			firstPage = false
		} = {}) {
			const store = im_v2_application_core.Core.getStore();
			let loadToken = null;
			try {
				loadToken = await store.dispatch('messages/beginRecentGenerationLoad');
				const queryParams = this.getQueryParams(firstPage);
				const result = await im_v2_application_core.Core.getRestClient().callMethod(im_v2_const.RestMethod.imRecentList, queryParams).catch(errorResult => {
					console.error('Im.RecentList: page request error', errorResult.error());
					throw errorResult;
				});
				this.pagesLoaded++;
				im_v2_lib_logger.Logger.warn(`Im.RecentList: ${firstPage ? 'First' : this.pagesLoaded} page request result`, result.data());
				const {
					hasMore
				} = result.data();
				this.#handlePaginationField(result.data());
				this.hasMoreItems = hasMore;
				return await this.updateModels(result.data(), loadToken);
			} finally {
				this.isLoading = false;
				await store.dispatch('messages/endRecentGenerationLoad', loadToken);
			}
		}
		getQueryParams(firstPage) {
			return {
				SKIP_OPENLINES: 'Y',
				LIMIT: this.itemsPerPage,
				LAST_MESSAGE_DATE: firstPage ? null : this.getLastMessageDate(),
				GET_ORIGINAL_TEXT: 'Y',
				PARSE_TEXT: 'Y',
				WITH_COUNTERS: 'N'
			};
		}
		saveRecentItems(recentItems) {
			return im_v2_application_core.Core.getStore().dispatch('recent/setCollection', {
				type: im_v2_const.RecentType.default,
				items: recentItems
			});
		}
		async updateModels(rawData, loadToken) {
			const extractor = new RecentDataExtractor({
				rawData,
				...this.getExtractorOptions()
			});
			const extractedItems = extractor.getItems();
			const {
				users,
				chats,
				messages,
				files,
				recentItems,
				copilot,
				messagesAutoDeleteConfigs,
				stickerMessages
			} = extractedItems;
			im_v2_lib_logger.Logger.warn('LegacyRecentService: prepared data for models', extractedItems);
			const usersPromise = im_v2_application_core.Core.getStore().dispatch('users/set', users);
			const dialoguesPromise = im_v2_application_core.Core.getStore().dispatch('chats/set', chats);
			const autoDeletePromise = im_v2_application_core.Core.getStore().dispatch('chats/autoDelete/set', messagesAutoDeleteConfigs);
			const messagesPromise = Promise.all(messages.map(message => {
				const current = im_v2_application_core.Core.getStore().getters['messages/getById'](message.id);
				const preservePreload = !loadToken && current && (current.componentParams?.aiAssistantRecentState || current.componentParams?.copilotProcess || current.copilotSimpleReasoningPlan);
				if (preservePreload) {
					return Promise.resolve();
				}
				return im_v2_application_core.Core.getStore().dispatch('messages/applyRecentGenerationSnapshot', {
					message,
					block: message.block,
					source: 'rest',
					loadToken,
					addToChatCollection: false
				});
			}));
			const filesPromise = im_v2_application_core.Core.getStore().dispatch('files/set', files);
			const recentPromise = messagesPromise.then(async () => {
				const items = await im_v2_application_core.Core.getStore().dispatch('recent/mergeGenerationLoadSnapshot', {
					items: recentItems,
					loadToken
				});
				return this.saveRecentItems(items);
			});
			const stickersPromise = im_v2_application_core.Core.getStore().dispatch('stickers/messages/set', stickerMessages);
			const copilotManager = new im_v2_lib_copilot.CopilotManager();
			const copilotPromise = copilotManager.handleRecentListResponse(copilot);
			await Promise.all([usersPromise, dialoguesPromise, messagesPromise, filesPromise, recentPromise, copilotPromise, autoDeletePromise, stickersPromise]);
			void im_v2_provider_service_message.MessageService.getPreviewLoader().ensure(messages.map(message => message.id));
		}

		// Every page and the preloaded one pass here. The depth the list has been given only grows: the first page
		// is read again on each opening of the messenger slider, at midnight and on a wake of the desktop, and
		// taking its bound would cut the list back to one page.
		#handlePaginationField(restResult) {
			this.#cursorDate = getDeeperCursorDate(this.#cursorDate, this.#getPageCursorDate(restResult.items));
		}

		// The server cuts the page by DATE_LAST_ACTIVITY whatever the REST filter is named, as for BaseRecentService:
		// the cursor of a page is its oldest activity date.
		#getPageCursorDate(items) {
			const activityDates = items.filter(item => !this.#isPinnedItem(item)).map(item => this.#getDateLastActivity(item)).filter(dateLastActivity => main_core.Type.isStringFilled(dateLastActivity));

			// dates in atom format sort lexically, so the first one is the oldest
			return activityDates.sort()[0] ?? '';
		}

		// Rows of im.recent.list and of the preloaded list come with their keys in lower case.
		#getDateLastActivity(item) {
			return item.date_last_activity;
		}
		#isPinnedItem(item) {
			return item.pinned === true;
		}
		getExtractorOptions() {
			return {};
		}
	}

	class UnreadRecentService extends LegacyRecentService {
		static instance = null;
		static getInstance() {
			if (!this.instance) {
				this.instance = new this();
			}
			return this.instance;
		}
		getQueryParams(firstPage) {
			return {
				...super.getQueryParams(firstPage),
				UNREAD_ONLY: 'Y'
			};
		}
		getUnreadMode() {
			return true;
		}
	}

	class BaseRecentService {
		#unreadMode = false;
		#parentChatId = 0;
		#folderId = null;
		#itemsPerPage = 50;
		#isLoading = false;
		#pagesLoaded = 0;
		#hasMoreItemsToLoad = true;
		#cursorDate = '';
		constructor(params = {}) {
			const {
				unreadMode = false,
				parentChatId = im_v2_const.ParentChatScope.topLevel,
				folderId = null
			} = params;
			this.#unreadMode = unreadMode;
			this.#parentChatId = parentChatId;
			this.#folderId = folderId;
		}
		loadFirstPage() {
			this.#isLoading = true;
			return this.#requestItems({
				firstPage: true
			});
		}
		loadNextPage() {
			if (this.#isLoading || !this.#hasMoreItemsToLoad) {
				return Promise.resolve();
			}
			this.#isLoading = true;
			return this.#requestItems();
		}
		hasMoreItemsToLoad() {
			return this.#hasMoreItemsToLoad;
		}
		getItemsPerPage() {
			return this.#itemsPerPage;
		}
		getRestMethodName(firstPage) {
			if (firstPage) {
				return im_v2_const.RestMethod.imV2RecentLoad;
			}
			return im_v2_const.RestMethod.imV2RecentTail;
		}
		getRecentType() {
			return im_v2_const.RecentType.default;
		}
		getUnreadMode() {
			return this.#unreadMode;
		}
		getParentChatId() {
			return this.#parentChatId;
		}

		// A service loading a folder tells its folder here: pins of a folder are kept per folder, so the
		// whole pin write rule below is decided by this answer and never by a subclass check.
		getFolderId() {
			return this.#folderId;
		}

		// The pinned flag of a row is the pin state of the general lists. A folder has a pin set of its
		// own, so its tail must leave that flag to the server; the composite "All" folder is the one
		// exception and declares itself by overriding this.
		// The fork holds only while the portal keeps pins per folder. Without that mode the server fans a
		// copy of the pin out to every eligible folder, no reader asks a folder set at all, and the flag of
		// the row is the single fact that holds true in a live session - a row first seen through a folder
		// tab would otherwise reach the model unpinned.
		writesGlobalPinnedFlag() {
			if (!im_v2_lib_feature.FeatureManager.isFeatureAvailable(im_v2_lib_feature.Feature.isFolderScopedPinsAvailable)) {
				return true;
			}
			return this.getFolderId() === null;
		}

		// The filter is a slice of the same general list, so its pages are seeded there too.
		saveRecentItems(restResult) {
			const {
				recentItems
			} = restResult;
			return im_v2_application_core.Core.getStore().dispatch('recent/setCollection', {
				type: this.getRecentType(),
				items: recentItems,
				parentChatId: this.#getCollectionParentChatId()
			});
		}
		getCollection() {
			const collection = this.getSectionCollection();
			// built on every call: the cursor date is not reactive, so each recount has to read it afresh
			const cursor = new ActivityCursor({
				date: this.getLastMessageDate(),
				hasMorePages: this.hasMoreItemsToLoad(),
				pinnedIds: im_v2_lib_recent.RecentManager.getPinnedIds(collection, this.getFolderId())
			});
			if (this.getUnreadMode()) {
				return new UnreadFilter(cursor).getVisibleCollection(collection);
			}
			return cursor.getVisibleCollection(collection);
		}

		// The rows of the section before the depth of the list cuts them.
		getSectionCollection() {
			return im_v2_application_core.Core.getStore().getters['recent/getSortedCollection']({
				type: this.getRecentType(),
				parentChatId: this.#getCollectionParentChatId()
			});
		}
		getQueryParams(firstPage = false) {
			return {
				limit: this.getItemsPerPage(),
				filter: this.getRequestFilter(firstPage)
			};
		}
		getRequestFilter(firstPage = false) {
			return {
				lastMessageDate: firstPage ? null : this.getLastMessageDate(),
				recentSection: this.getRecentType(),
				parentId: this.getParentChatId(),
				unread: this.getUnreadMode()
			};
		}
		getLastMessageDate() {
			return this.#cursorDate;
		}

		// The depth the list has been given only grows: a first page read again must not cut the list back to one page.
		handlePaginationField(result) {
			this.#cursorDate = getDeeperCursorDate(this.#cursorDate, this.#getPageCursorDate(result));
		}
		onAfterRequest(firstPage) {
			// The base class does nothing here
		}
		async #requestItems({
			firstPage = false
		} = {}) {
			const store = im_v2_application_core.Core.getStore();
			const copilotChats = store.state?.copilot?.chats.collection;
			const titleSnapshots = new Map();
			let unsubscribe = () => {};
			if (copilotChats) {
				Object.entries(copilotChats).forEach(([dialogId, chat]) => {
					titleSnapshots.set(dialogId, {
						title: store.getters['chats/get'](dialogId)?.name,
						titleIsCustom: chat.titleIsCustom,
						titleIsDefault: chat.titleIsDefault,
						canApplyAutomaticTitle: store.getters['copilot/chats/canApplyDefaultTitle'](dialogId)
					});
				});
				unsubscribe = store.subscribe(({
					type,
					payload
				}) => {
					if (!['copilot/chats/update', 'copilot/chats/add'].includes(type) || !payload?.dialogId) {
						return;
					}
					const snapshot = titleSnapshots.get(payload.dialogId) ?? {
						canApplyAutomaticTitle: true
					};
					if (main_core.Type.isString(payload.confirmedTitle) && (!payload.titleIsAutomatic || snapshot.canApplyAutomaticTitle)) {
						snapshot.hasTitleTransition = true;
					}
					snapshot.canApplyAutomaticTitle = store.getters['copilot/chats/canApplyDefaultTitle'](payload.dialogId);
					titleSnapshots.set(payload.dialogId, snapshot);
				});
			}
			let loadToken = null;
			try {
				loadToken = await store.dispatch('messages/beginRecentGenerationLoad');
				const queryParams = {
					data: this.getQueryParams(firstPage)
				};
				const result = await im_v2_lib_rest.runAction(this.getRestMethodName(firstPage), queryParams).catch(([error]) => {
					console.error('BaseRecentList: page request error', error);
					throw error;
				});
				this.#pagesLoaded++;
				im_v2_lib_logger.Logger.warn(`BaseRecentList: ${firstPage ? 'First' : this.#pagesLoaded} page request result`, result);
				const {
					hasNextPage
				} = result;
				this.handlePaginationField(result);
				this.#hasMoreItemsToLoad = hasNextPage;
				this.onAfterRequest(firstPage);
				if (firstPage) {
					// What only the first page brings - the pin set of a folder and the info of a project - is
					// written here and not from a method a subclass may override: an override that skips super,
					// or a tab left without an override, would lose it.
					const folderId = this.getFolderId();
					if (folderId !== null) {
						this.#storeFolderPins(result, folderId);
					}
					await this.#storeCollabInfo(result);
				}
				return await this.#updateModels(result, loadToken, titleSnapshots);
			} finally {
				unsubscribe();
				this.#isLoading = false;
				await store.dispatch('messages/endRecentGenerationLoad', loadToken);
			}
		}
		async #updateModels(restResult, loadToken, titleSnapshots) {
			const {
				users,
				chats,
				messages,
				files,
				recentItems,
				messagesAutoDeleteConfigs,
				copilot
			} = restResult;
			const store = im_v2_application_core.Core.getStore();
			const preliminaryTitlesToKeep = new Set();
			const chatsWithCounters = this.#getChatsWithCounters(chats, recentItems).map(chat => {
				const snapshot = titleSnapshots.get(chat.dialogId);
				if (chat.type !== im_v2_const.ChatType.copilot || !snapshot) {
					return chat;
				}
				const current = store.state.copilot?.chats.collection[chat.dialogId];
				const title = store.getters['chats/get'](chat.dialogId)?.name;
				const titleChangedDuringLoad = snapshot.hasTitleTransition || current?.titleIsCustom !== snapshot.titleIsCustom || current?.titleIsDefault !== snapshot.titleIsDefault || title !== snapshot.title;
				const keepPreliminaryTitle = current?.titleIsCustom && current.titleIsDefault && titleChangedDuringLoad && chat.name === snapshot.title;
				if (keepPreliminaryTitle) {
					preliminaryTitlesToKeep.add(chat.dialogId);
				}
				if (current?.titleIsCustom && (!current.titleIsDefault || keepPreliminaryTitle) && titleChangedDuringLoad && main_core.Type.isString(title)) {
					return {
						...chat,
						name: title
					};
				}
				return chat;
			});

			// private chats objects are empty, so we should handle chats before users to not overwrite real info
			const chatsPromise = im_v2_application_core.Core.getStore().dispatch('chats/set', chatsWithCounters);
			const usersPromise = new im_v2_lib_user.UserManager().setUsersToModel(users);
			const autoDeletePromise = im_v2_application_core.Core.getStore().dispatch('chats/autoDelete/set', messagesAutoDeleteConfigs);
			const messagesPromise = Promise.all(messages.map(message => im_v2_application_core.Core.getStore().dispatch('messages/applyRecentGenerationSnapshot', {
				message,
				block: message.block,
				source: 'rest',
				loadToken,
				addToChatCollection: false
			})));
			const filesPromise = im_v2_application_core.Core.getStore().dispatch('files/set', files);
			const recentPromise = messagesPromise.then(async () => {
				const items = await im_v2_application_core.Core.getStore().dispatch('recent/mergeGenerationLoadSnapshot', {
					items: recentItems,
					loadToken
				});
				return this.saveRecentItems(this.#clearGlobalPinnedFlag({
					...restResult,
					recentItems: items
				}));
			});
			// sticker messages have no text, recent preview detects them through the stickers model
			const stickerMessages = this.#getStickerMessages(messages);
			const stickersPromise = im_v2_application_core.Core.getStore().dispatch('stickers/messages/set', stickerMessages);
			const copilotManager = new im_v2_lib_copilot.CopilotManager();
			const copilotData = preliminaryTitlesToKeep.size > 0 && copilot?.chats ? {
				...copilot,
				chats: copilot.chats.map(chat => preliminaryTitlesToKeep.has(chat.dialogId) ? {
					...chat,
					titleIsCustom: true,
					titleIsDefault: true
				} : chat)
			} : copilot;
			const copilotPromise = copilotManager.handleRecentListResponse(copilotData);
			await Promise.all([usersPromise, chatsPromise, messagesPromise, filesPromise, recentPromise, autoDeletePromise, copilotPromise, stickersPromise]);
			void im_v2_provider_service_message.MessageService.getPreviewLoader().ensure(messages.map(message => message.id));
		}

		// Written from the first page alone: the server collects the pin block of the folder there and
		// nowhere else, so a tail page would leave the set with its own rows only. Which of the two write
		// operations applies is decided by how much of the folder the reader saw - a plain read is served the
		// block whole and replaces the set, a read under the unread filter sees a slice of it and may only add.
		#storeFolderPins(restResult, folderId) {
			const {
				recentItems
			} = restResult;
			const dialogIds = recentItems.filter(recentItem => recentItem.pinned === true).map(recentItem => String(recentItem.dialogId));
			const mutation = this.getUnreadMode() ? 'recent/pinned/addFolderPins' : 'recent/pinned/setFolderPins';
			im_v2_application_core.Core.getStore().commit(mutation, {
				folderId,
				dialogIds
			});
		}
		#storeCollabInfo(restResult) {
			const collabInfo = restResult.sectionMeta?.collabInfo;
			if (!collabInfo) {
				return Promise.resolve();
			}
			return im_v2_application_core.Core.getStore().dispatch('chats/collabs/set', {
				chatId: this.getParentChatId(),
				collabInfo
			});
		}

		// The row still reaches the model whole - only the pinned flag is taken out of it, and only for a
		// branch that does not write it. The field is dropped rather than set to false: the formatter of
		// the model skips an absent field and keeps whatever the row already holds.
		// The pagination cursor is not affected - it reads the pinned flag from the untouched response.
		#clearGlobalPinnedFlag(restResult) {
			if (this.writesGlobalPinnedFlag()) {
				return restResult;
			}
			const recentItems = restResult.recentItems.map(recentItem => {
				const itemWithoutPin = {
					...recentItem
				};
				delete itemWithoutPin.pinned;
				return itemWithoutPin;
			});
			return {
				...restResult,
				recentItems
			};
		}
		#getStickerMessages(messages) {
			const stickerMessages = [];
			if (!messages) {
				return stickerMessages;
			}
			messages.forEach(message => {
				const stickerParams = message.params?.STICKER_PARAMS;
				if (!main_core.Type.isPlainObject(stickerParams)) {
					return;
				}
				stickerMessages.push({
					messageId: message.id,
					...stickerParams
				});
			});
			return stickerMessages;
		}
		#getChatsWithCounters(chats, recentItems) {
			const chatMap = {};
			chats.forEach(chat => {
				chatMap[chat.id] = chat;
			});
			recentItems.forEach(recentItem => {
				const {
					counter,
					chatId
				} = recentItem;
				if (counter === 0) {
					return;
				}
				chatMap[chatId] = {
					...chatMap[chatId],
					counter
				};
			});
			return Object.values(chatMap);
		}
		#getPageCursorDate(restResult) {
			const {
				recentItems,
				sectionMeta
			} = restResult;
			const fixedChatIds = sectionMeta ? sectionMeta.fixedChatIds : [];

			// The REST filter field is named lastMessageDate, but the server matches it against
			// DATE_LAST_ACTIVITY - the field it sorts and cuts the page by. So the cursor is the oldest
			// activity date of the page, not the date of any message.
			let pageCursorDate = '';
			recentItems.forEach(recentItem => {
				const isPinnedItem = recentItem.pinned === true;
				const isFixedItem = fixedChatIds.includes(recentItem.chatId);
				if (isPinnedItem || isFixedItem) {
					return;
				}
				const {
					dateLastActivity
				} = recentItem;
				if (!dateLastActivity) {
					return;
				}

				// comparing strings in atom format works correctly because the format is lexically sortable
				if (pageCursorDate === '' || dateLastActivity < pageCursorDate) {
					pageCursorDate = dateLastActivity;
				}
			});
			return pageCursorDate;
		}

		// The model keeps each list under its parent chat. A list of every level has no parent chat of its own,
		// so the model keeps it at the top level.
		#getCollectionParentChatId() {
			return im_v2_lib_chat.ChatManager.prepareParentChatId(this.getParentChatId());
		}
	}

	class TaskRecentService extends BaseRecentService {
		getRecentType() {
			return im_v2_const.RecentType.taskComments;
		}
	}

	class CalendarRecentService extends BaseRecentService {
		getRecentType() {
			return im_v2_const.RecentType.calendar;
		}
	}

	class CopilotRecentV2Service extends BaseRecentService {
		getRecentType() {
			return im_v2_const.RecentType.copilot;
		}
	}

	exports.ActivityCursor = ActivityCursor;
	exports.BaseRecentService = BaseRecentService;
	exports.CalendarRecentService = CalendarRecentService;
	exports.CopilotRecentV2Service = CopilotRecentV2Service;
	exports.LegacyRecentService = LegacyRecentService;
	exports.TaskRecentService = TaskRecentService;
	exports.UnreadFilter = UnreadFilter;
	exports.UnreadRecentService = UnreadRecentService;
	exports.getDeeperCursorDate = getDeeperCursorDate;

})(this.BX.Messenger.v2.Service = this.BX.Messenger.v2.Service || {}, BX, BX.Messenger.v2.Application, BX.Messenger.v2.Const, BX.Messenger.v2.Lib, BX.Messenger.v2.Lib, BX.Messenger.v2.Lib, BX.Messenger.v2.Service, BX.Messenger.v2.Lib, BX.Messenger.v2.Lib, BX.Messenger.v2.Lib, BX.Messenger.v2.Lib, BX.Messenger.v2.Lib, BX.Messenger.v2.Lib);
//# sourceMappingURL=registry.bundle.js.map
