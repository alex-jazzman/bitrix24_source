/* eslint-disable */
this.BX = this.BX || {};
this.BX.Messenger = this.BX.Messenger || {};
this.BX.Messenger.v2 = this.BX.Messenger.v2 || {};
(function (exports, im_v2_const, im_v2_lib_localStorage, im_v2_lib_logger, main_core, im_v2_lib_sidebar, im_v2_application_core, im_v2_lib_rest, im_v2_lib_user, im_v2_lib_guest, im_v2_lib_permission, im_v2_lib_feature, ui_iconSet_api_vue, im_v2_component_entitySelector, main_core_events, ui_buttons, ui_system_dialog, im_v2_provider_service_chat, ui_system_menu, im_v2_lib_analytics, im_v2_lib_channel, im_v2_lib_chat, im_v2_lib_confirm, im_v2_lib_copilot, im_v2_lib_layout, im_v2_lib_menu, im_v2_lib_notifier, im_v2_lib_utils, ui_vue3_directives_hint, im_v2_lib_counter, im_v2_lib_parser, im_v2_lib_collab, ui_iconSet_outline, ui_icons, ui_viewer, ui_vue3_directives_lazyload, im_v2_lib_entityCreator, im_v2_component_elements_button, ui_label, im_v2_component_elements_avatar, im_v2_lib_textHighlighter, im_v2_lib_market, main_date, im_v2_lib_dateFormatter, im_v2_component_elements_chatTitle, im_v2_component_elements_toggle, im_v2_component_elements_autoDelete, im_v2_lib_autoDelete, im_v2_provider_service_guestInvitation, ui_iconSet_api_core, im_v2_component_elements_copilotRolesDialog, im_v2_lib_promo, ui_promoVideoPopup, im_v2_component_elements_popup, im_v2_lib_helpdesk, ui_manual, ui_system_typography_vue, ui_system_illustration_vue, ui_designTokens_air, im_v2_lib_vibecodeCatalog, im_v2_component_elements_loader, im_v2_component_elements_searchInput, im_v2_lib_playback, im_v2_provider_service_disk, ui_a11y, im_v2_lib_a11y, im_v2_component_elements_player, im_v2_component_elements_progressbar, im_v2_css_classes, im_v2_css_tokens, im_v2_lib_call, im_v2_provider_service_message, im_v2_lib_dateNavigation, im_public, im_v2_provider_service_scheduledMessage, ui_vue3_components_button, im_v2_component_elements_scheduledMessagePicker, im_v2_component_message_elements, im_v2_lib_scheduledMessage, im_v2_component_animation, im_v2_provider_service_threadList, im_v2_component_content_thread, im_v2_component_textarea, im_v2_lib_theme) {
	'use strict';

	function getChatId(dialogId) {
		const dialog = im_v2_application_core.Core.getStore().getters['chats/get'](dialogId, true);
		return dialog.chatId;
	}

	function getLastElementId(collection, sort = 'ASC') {
		if (collection.length === 0) {
			return null;
		}
		collection.sort((a, b) => {
			if (sort === 'ASC') {
				return a.id - b.id;
			}
			return b.id - a.id;
		});
		const [lastCollectionItem] = collection;
		if (main_core.Type.isNumber(lastCollectionItem.id)) {
			return lastCollectionItem.id;
		}
		return null;
	}

	const REQUEST_ITEMS_LIMIT$e = 50;
	class Favorite {
		constructor({
			dialogId
		}) {
			this.store = im_v2_application_core.Core.getStore();
			this.restClient = im_v2_application_core.Core.getRestClient();
			this.dialogId = dialogId;
			this.chatId = getChatId(dialogId);
			this.userManager = new im_v2_lib_user.UserManager();
		}
		getInitialQuery() {
			return {
				[im_v2_const.RestMethod.imChatFavoriteCounterGet]: {
					chat_id: this.chatId
				},
				[im_v2_const.RestMethod.imChatFavoriteGet]: {
					chat_id: this.chatId,
					limit: REQUEST_ITEMS_LIMIT$e
				}
			};
		}
		getResponseHandler() {
			return response => {
				if (!response[im_v2_const.RestMethod.imChatFavoriteCounterGet]) {
					return Promise.reject(new Error('SidebarInfo service error: no response'));
				}
				const favoriteCounterGetResponse = response[im_v2_const.RestMethod.imChatFavoriteCounterGet];
				const setCounterResult = this.store.dispatch('sidebar/favorites/setCounter', {
					chatId: this.chatId,
					counter: favoriteCounterGetResponse.counter
				});
				const setFavoriteResult = this.handleResponse(response[im_v2_const.RestMethod.imChatFavoriteGet]);
				return Promise.all([setCounterResult, setFavoriteResult]);
			};
		}
		loadNextPage() {
			const queryParams = this.getQueryParams();
			return this.requestPage(queryParams);
		}
		getQueryParams() {
			const queryParams = {
				CHAT_ID: this.chatId,
				LIMIT: REQUEST_ITEMS_LIMIT$e
			};
			const lastId = this.store.getters['sidebar/favorites/getLastId'](this.chatId);
			if (lastId > 0) {
				queryParams.LAST_ID = lastId;
			}
			return queryParams;
		}
		requestPage(queryParams) {
			return this.restClient.callMethod(im_v2_const.RestMethod.imChatFavoriteGet, queryParams).then(response => {
				return this.handleResponse(response.data());
			}).catch(error => {
				console.error('SidebarInfo: Im.imChatFavoriteGet: page request error', error);
			});
		}
		handleResponse(response) {
			return this.updateModels(response);
		}
		updateModels(resultData) {
			const {
				list = [],
				users = [],
				files = [],
				tariffRestrictions = {}
			} = resultData;
			const addUsersPromise = this.userManager.setUsersToModel(users);
			const isHistoryLimitExceeded = Boolean(tariffRestrictions.isHistoryLimitExceeded);
			const rawMessages = list.map(favorite => favorite.message);
			const hasNextPage = list.length === REQUEST_ITEMS_LIMIT$e;
			const lastId = getLastElementId(list);
			const setFilesPromise = this.store.dispatch('files/set', files);
			const storeMessagesPromise = this.store.dispatch('messages/store', rawMessages);
			const setFavoritesPromise = this.store.dispatch('sidebar/favorites/set', {
				chatId: this.chatId,
				favorites: list,
				hasNextPage,
				lastId,
				isHistoryLimitExceeded
			});
			return Promise.all([setFilesPromise, storeMessagesPromise, setFavoritesPromise, addUsersPromise]);
		}
	}

	const REQUEST_ITEMS_LIMIT$d = 50;
	class Link {
		constructor({
			dialogId
		}) {
			this.store = im_v2_application_core.Core.getStore();
			this.restClient = im_v2_application_core.Core.getRestClient();
			this.dialogId = dialogId;
			this.chatId = getChatId(dialogId);
			this.userManager = new im_v2_lib_user.UserManager();
		}
		getInitialQuery() {
			return {
				[im_v2_const.RestMethod.imChatUrlCounterGet]: {
					chat_id: this.chatId
				},
				[im_v2_const.RestMethod.imChatUrlGet]: {
					chat_id: this.chatId,
					limit: REQUEST_ITEMS_LIMIT$d
				}
			};
		}
		getResponseHandler() {
			return response => {
				if (!response[im_v2_const.RestMethod.imChatUrlCounterGet] || !response[im_v2_const.RestMethod.imChatUrlGet]) {
					return Promise.reject(new Error('SidebarInfo service error: no response'));
				}
				const urlGetResult = this.handleUrlGetResponse(response[im_v2_const.RestMethod.imChatUrlGet]);
				const counterGetResult = this.handleCounterGetResponse(response[im_v2_const.RestMethod.imChatUrlCounterGet]);
				return Promise.all([urlGetResult, counterGetResult]);
			};
		}
		loadNextPage() {
			const linksCount = this.getLinksCountFromModel();
			if (linksCount === 0) {
				return Promise.resolve();
			}
			const queryParams = this.getQueryParams(linksCount);
			return this.requestPage(queryParams);
		}
		getQueryParams(offset = 0) {
			const queryParams = {
				CHAT_ID: this.chatId,
				LIMIT: REQUEST_ITEMS_LIMIT$d
			};
			if (main_core.Type.isNumber(offset) && offset > 0) {
				queryParams.OFFSET = offset;
			}
			return queryParams;
		}
		requestPage(queryParams) {
			return this.restClient.callMethod(im_v2_const.RestMethod.imChatUrlGet, queryParams).then(response => {
				return this.handleUrlGetResponse(response.data());
			}).catch(error => {
				console.error('SidebarInfo: Im.chatUrlList: page request error', error);
			});
		}
		handleUrlGetResponse(response) {
			const {
				list,
				users,
				tariffRestrictions = {}
			} = response;
			const isHistoryLimitExceeded = Boolean(tariffRestrictions.isHistoryLimitExceeded);
			const addUsersPromise = this.userManager.setUsersToModel(users);
			const setLinksPromise = this.store.dispatch('sidebar/links/set', {
				chatId: this.chatId,
				links: list,
				hasNextPage: list.length === REQUEST_ITEMS_LIMIT$d,
				isHistoryLimitExceeded
			});
			return Promise.all([setLinksPromise, addUsersPromise]);
		}
		handleCounterGetResponse(response) {
			const counter = response.counter;
			return this.store.dispatch('sidebar/links/setCounter', {
				chatId: this.chatId,
				counter
			});
		}
		getLinksCountFromModel() {
			return this.store.getters['sidebar/links/getSize'](this.chatId);
		}
	}

	// Paging by the date needs the date order: the server then continues the page by the pair
	// LAST_DATE + LAST_ID and refuses either half alone (API-01).
	const SidebarFileDateOrder = Object.freeze({
		DATE_CREATE: 'DESC'
	});
	function usesDateOrder(group) {
		return group === im_v2_const.SidebarFileGroups.audio;
	}

	/**
	 * The smallest number of the collection would be a different record: one from a live update lands
	 * there with a bigger number and an earlier date, and the next page would start from another place.
	 */
	function getPageCursor(list, withDate) {
		if (!withDate) {
			return {
				lastId: getLastElementId(list),
				lastDate: ''
			};
		}
		const lastItem = list[list.length - 1];

		// the date goes back to the server as it came, in RFC3339
		return {
			lastId: lastItem.id,
			lastDate: lastItem.dateCreate
		};
	}

	const REQUEST_ITEMS_LIMIT$c = 50;
	class File {
		constructor({
			dialogId
		}) {
			this.store = im_v2_application_core.Core.getStore();
			this.restClient = im_v2_application_core.Core.getRestClient();
			this.dialogId = dialogId;
			this.chatId = getChatId(dialogId);
			this.userManager = new im_v2_lib_user.UserManager();
		}
		getInitialQuery() {
			return {
				[im_v2_const.RestMethod.imChatFileCollectionGet]: {
					chat_id: this.chatId,
					limit: REQUEST_ITEMS_LIMIT$c
				}
			};
		}
		getResponseHandler() {
			return response => {
				if (!response[im_v2_const.RestMethod.imChatFileCollectionGet]) {
					return Promise.reject(new Error('SidebarInfo service error: no response'));
				}
				return this.updateModels(response[im_v2_const.RestMethod.imChatFileCollectionGet]);
			};
		}
		updateModels(resultData, group = '') {
			const {
				list,
				users,
				files,
				tariffRestrictions = {}
			} = resultData;
			const isHistoryLimitExceeded = Boolean(tariffRestrictions.isHistoryLimitExceeded);
			const historyLimitPromise = this.store.dispatch('sidebar/files/setHistoryLimitExceeded', {
				chatId: this.chatId,
				isHistoryLimitExceeded
			});
			if (group && !main_core.Type.isArrayFilled(list)) {
				return this.store.dispatch('sidebar/files/setHasNextPage', {
					chatId: this.chatId,
					group,
					hasNextPage: false
				});
			}
			const addUsersPromise = this.userManager.setUsersToModel(users);
			const setFilesPromise = this.store.dispatch('files/set', files);
			const sortedGroups = {};
			list.forEach(file => {
				const fileGroup = file.group ?? im_v2_const.SidebarFileGroups.fileUnsorted;
				if (!sortedGroups[fileGroup]) {
					sortedGroups[fileGroup] = [];
				}
				sortedGroups[fileGroup].push(file);
			});
			const setSidebarFilesPromises = [];
			Object.entries(sortedGroups).forEach(([groupName, listByGroup]) => {
				setSidebarFilesPromises.push(this.store.dispatch('sidebar/files/set', {
					chatId: this.chatId,
					files: listByGroup,
					group: groupName
				}), this.store.dispatch('sidebar/files/setHasNextPage', {
					chatId: this.chatId,
					group: groupName,
					hasNextPage: listByGroup.length === REQUEST_ITEMS_LIMIT$c
				}), this.store.dispatch('sidebar/files/setLastId', {
					chatId: this.chatId,
					group: groupName,
					...getPageCursor(listByGroup, usesDateOrder(group) && groupName === group)
				}));
			});
			return Promise.all([setFilesPromise, addUsersPromise, historyLimitPromise, ...setSidebarFilesPromises]);
		}
		loadFirstPage(group) {
			return this.loadFirstPageByGroup(group);
		}
		loadNextPage(group) {
			return this.loadNextPageByGroup(group);
		}
		loadFirstPageByGroup(group) {
			// a fully loaded group is put in order by the client sorting, so a foreign cursor costs nothing here
			if (!this.hasNextPage(group)) {
				return Promise.resolve();
			}
			if (this.hasForeignCursor(group)) {
				return this.requestPage(this.getQueryParams(group), {
					withGroupReset: true
				});
			}

			// a group already filled to the page holds its own first page: continuing the boundary of that
			// page here would put the next one in the list without a scroll
			const filesCount = this.getFilesCountFromModel(group);
			if (filesCount >= REQUEST_ITEMS_LIMIT$c) {
				return Promise.resolve();
			}
			const queryParams = this.getQueryParams(group);
			return this.requestPage(queryParams);
		}
		loadNextPageByGroup(group) {
			if (this.hasForeignCursor(group)) {
				return this.loadFirstPageByGroup(group);
			}
			const queryParams = this.getQueryParams(group);
			return this.requestPage(queryParams);
		}
		getQueryParams(group) {
			const queryParams = {
				CHAT_ID: this.chatId,
				GROUP: group,
				LIMIT: REQUEST_ITEMS_LIMIT$c
			};
			const lastId = this.store.getters['sidebar/files/getLastId'](this.chatId, group);
			if (!usesDateOrder(group)) {
				if (lastId > 0) {
					queryParams.LAST_ID = lastId;
				}
				return queryParams;
			}
			queryParams.ORDER = {
				...SidebarFileDateOrder
			};
			const lastDate = this.store.getters['sidebar/files/getLastDate'](this.chatId, group);
			// an incomplete pair is a wrong request, so the cursor goes in only once a page has come back
			if (lastId > 0 && main_core.Type.isStringFilled(lastDate)) {
				queryParams.LAST_ID = lastId;
				queryParams.LAST_DATE = lastDate;
			}
			return queryParams;
		}
		hasNextPage(group) {
			return this.store.getters['sidebar/files/hasNextPage'](this.chatId, group);
		}
		hasForeignCursor(group) {
			if (!usesDateOrder(group)) {
				return false;
			}
			const lastId = this.store.getters['sidebar/files/getLastId'](this.chatId, group);
			const lastDate = this.store.getters['sidebar/files/getLastDate'](this.chatId, group);

			// only the branch of the date order writes the date, so a boundary without one was left by the
			// initial load of the sidebar: a boundary counted in the order by the record number (API-01)
			return lastId > 0 && !main_core.Type.isStringFilled(lastDate);
		}
		resetGroup(group) {
			return this.store.dispatch('sidebar/files/clearGroup', {
				chatId: this.chatId,
				group
			});
		}
		requestPage(queryParams, {
			withGroupReset = false
		} = {}) {
			return this.restClient.callMethod(im_v2_const.RestMethod.imChatFileGet, queryParams).then(response => {
				// The group is replaced by the page, not emptied before it: the preview block of the sidebar
				// reads the same collection, and a group emptied on its own tells it the chat holds no files.
				// Both go in without an await in between, so no redraw falls between the two.
				const resetPromise = withGroupReset ? this.resetGroup(queryParams.GROUP) : Promise.resolve();
				return Promise.all([resetPromise, this.updateModels(response.data(), queryParams.GROUP)]);
			}).catch(error => {
				console.error('SidebarInfo: imChatFileGet: page request error', error);
			});
		}
		getFilesCountFromModel(group) {
			return this.store.getters['sidebar/files/getSize'](this.chatId, group);
		}
	}

	const REQUEST_ITEMS_LIMIT$b = 50;
	class Task {
		constructor({
			dialogId
		}) {
			this.store = im_v2_application_core.Core.getStore();
			this.restClient = im_v2_application_core.Core.getRestClient();
			this.dialogId = dialogId;
			this.chatId = getChatId(dialogId);
			this.userManager = new im_v2_lib_user.UserManager();
		}
		getInitialQuery() {
			return {
				[im_v2_const.RestMethod.imChatTaskGet]: {
					chat_id: this.chatId,
					limit: REQUEST_ITEMS_LIMIT$b
				}
			};
		}
		getResponseHandler() {
			return response => {
				if (!response[im_v2_const.RestMethod.imChatTaskGet]) {
					return Promise.reject(new Error('SidebarInfo service error: no response'));
				}
				return this.updateModels(response[im_v2_const.RestMethod.imChatTaskGet]);
			};
		}
		loadFirstPage() {
			const tasksCount = this.getTasksCountFromModel();
			if (tasksCount > REQUEST_ITEMS_LIMIT$b) {
				return Promise.resolve();
			}
			const queryParams = this.getQueryParams();
			return this.requestPage(queryParams);
		}
		loadNextPage() {
			const queryParams = this.getQueryParams();
			return this.requestPage(queryParams);
		}
		getQueryParams() {
			const queryParams = {
				CHAT_ID: this.chatId,
				LIMIT: REQUEST_ITEMS_LIMIT$b
			};
			const lastId = this.store.getters['sidebar/tasks/getLastId'](this.chatId);
			if (lastId > 0) {
				queryParams.LAST_ID = lastId;
			}
			return queryParams;
		}
		requestPage(queryParams) {
			return this.restClient.callMethod(im_v2_const.RestMethod.imChatTaskGet, queryParams).then(response => {
				return this.updateModels(response.data());
			}).catch(error => {
				console.error('SidebarInfo: Im.imChatFavoriteGet: page request error', error);
			});
		}
		updateModels(resultData) {
			const {
				list,
				users,
				tariffRestrictions = {}
			} = resultData;
			const isHistoryLimitExceeded = Boolean(tariffRestrictions.isHistoryLimitExceeded);
			const hasNextPage = list.length === REQUEST_ITEMS_LIMIT$b;
			const lastId = getLastElementId(list);
			const addUsersPromise = this.userManager.setUsersToModel(users);
			const setTasksPromise = this.store.dispatch('sidebar/tasks/set', {
				chatId: this.chatId,
				tasks: list,
				hasNextPage,
				lastId,
				isHistoryLimitExceeded
			});
			return Promise.all([setTasksPromise, addUsersPromise]);
		}
		getTasksCountFromModel() {
			return this.store.getters['sidebar/tasks/getSize'](this.chatId);
		}
	}

	const REQUEST_ITEMS_LIMIT$a = 50;
	class Meeting {
		constructor({
			dialogId
		}) {
			this.store = im_v2_application_core.Core.getStore();
			this.restClient = im_v2_application_core.Core.getRestClient();
			this.dialogId = dialogId;
			this.chatId = getChatId(dialogId);
			this.userManager = new im_v2_lib_user.UserManager();
		}
		getInitialQuery() {
			return {
				[im_v2_const.RestMethod.imChatCalendarGet]: {
					chat_id: this.chatId,
					limit: REQUEST_ITEMS_LIMIT$a
				}
			};
		}
		getResponseHandler() {
			return response => {
				if (!response[im_v2_const.RestMethod.imChatCalendarGet]) {
					return Promise.reject(new Error('SidebarInfo service error: no response'));
				}
				return this.updateModels(response[im_v2_const.RestMethod.imChatCalendarGet]);
			};
		}
		loadFirstPage() {
			const meetingsCount = this.getMeetingsCountFromState();
			if (meetingsCount > REQUEST_ITEMS_LIMIT$a) {
				return Promise.resolve();
			}
			const queryParams = this.getQueryParams();
			return this.requestPage(queryParams);
		}
		loadNextPage() {
			const queryParams = this.getQueryParams();
			return this.requestPage(queryParams);
		}
		getQueryParams() {
			const queryParams = {
				CHAT_ID: this.chatId,
				LIMIT: REQUEST_ITEMS_LIMIT$a
			};
			const lastId = this.store.getters['sidebar/meetings/getLastId'](this.chatId);
			if (lastId > 0) {
				queryParams.LAST_ID = lastId;
			}
			return queryParams;
		}
		requestPage(queryParams) {
			return this.restClient.callMethod(im_v2_const.RestMethod.imChatCalendarGet, queryParams).then(response => {
				return this.updateModels(response.data());
			}).catch(error => {
				console.error('SidebarInfo: Im.imChatCalendarGet: page request error', error);
			});
		}
		updateModels(resultData) {
			const {
				list,
				users,
				tariffRestrictions = {}
			} = resultData;
			const isHistoryLimitExceeded = Boolean(tariffRestrictions.isHistoryLimitExceeded);
			const hasNextPage = list.length === REQUEST_ITEMS_LIMIT$a;
			const lastId = getLastElementId(list);
			const addUsersPromise = this.userManager.setUsersToModel(users);
			const setMeetingsPromise = this.store.dispatch('sidebar/meetings/set', {
				chatId: this.chatId,
				meetings: list,
				hasNextPage,
				lastId,
				isHistoryLimitExceeded
			});
			return Promise.all([setMeetingsPromise, addUsersPromise]);
		}
		getMeetingsCountFromState() {
			return this.store.getters['sidebar/meetings/getSize'](this.chatId);
		}
	}

	const REQUEST_ITEMS_LIMIT$9 = 50;
	class MembersService {
		constructor({
			dialogId
		}) {
			this.store = im_v2_application_core.Core.getStore();
			this.restClient = im_v2_application_core.Core.getRestClient();
			this.dialogId = dialogId;
			this.chatId = getChatId(dialogId);
			this.userManager = new im_v2_lib_user.UserManager();
		}
		getInitialQuery() {
			return {
				[im_v2_const.RestMethod.imV2ChatMemberTail]: this.getBaseQueryParams()
			};
		}
		getBaseQueryParams() {
			const queryParams = {
				dialogId: this.dialogId,
				limit: REQUEST_ITEMS_LIMIT$9
			};

			// Collab members are grouped by role on the server; other chat types keep the flat list.
			if (this.needGroupSort()) {
				queryParams.withGroupSort = true;
			}
			return queryParams;
		}
		loadFirstPage() {
			const membersCount = this.getMembersCountFromModel();
			if (membersCount > REQUEST_ITEMS_LIMIT$9) {
				return Promise.resolve();
			}
			const queryParams = this.getQueryParams();
			return this.requestPage(queryParams);
		}
		loadNextPage() {
			const queryParams = this.getQueryParams();
			return this.requestPage(queryParams);
		}
		getQueryParams() {
			const queryParams = this.getBaseQueryParams();
			const nextCursor = this.store.getters['sidebar/members/getNextCursor'](this.chatId);
			if (nextCursor) {
				queryParams.cursor = nextCursor;
			}
			return queryParams;
		}
		needGroupSort() {
			const chat = this.store.getters['chats/get'](this.dialogId, true);
			return chat.type === im_v2_const.ChatType.collab;
		}
		async requestPage(queryParams) {
			let restResult = {};
			try {
				const response = await this.restClient.callMethod(im_v2_const.RestMethod.imV2ChatMemberTail, queryParams);
				restResult = response.data();
			} catch (error) {
				console.error('SidebarMain: Im.DialogUsersList: page request error', error);

				// Surface the failure to the panel so it can show an error state with a retry button.
				// Already loaded members stay in the model, so retry re-requests only the failed page.
				throw error;
			}
			return this.updateModels(restResult);
		}
		getResponseHandler() {
			return response => {
				return this.updateModels(response[im_v2_const.RestMethod.imV2ChatMemberTail]);
			};
		}
		updateModels(restResult) {
			const {
				users,
				nextCursor
			} = restResult;
			const userIds = [];
			const addUsersPromise = this.userManager.setUsersToModel(users);
			users.forEach(user => {
				userIds.push(user.id);
			});
			const setMembersPromise = this.store.dispatch('sidebar/members/set', {
				chatId: this.chatId,
				users: userIds,
				hasNextPage: users.length === REQUEST_ITEMS_LIMIT$9
			});
			let cursorPromise = Promise.resolve();
			if (nextCursor) {
				cursorPromise = this.store.dispatch('sidebar/members/setNextCursor', {
					chatId: this.chatId,
					nextCursor
				});
			}
			return Promise.all([addUsersPromise, setMembersPromise, cursorPromise]);
		}
		getMembersCountFromModel() {
			return this.store.getters['sidebar/members/getSize'](this.chatId);
		}
	}

	const REQUEST_ITEMS_LIMIT$8 = 25;
	class Multidialog {
		constructor() {
			this.store = im_v2_application_core.Core.getStore();
			this.userManager = new im_v2_lib_user.UserManager();
		}
		getInitialQuery() {
			if (this.isInitedMultidialogBlock()) {
				return {};
			}
			return {
				[im_v2_const.RestMethod.imBotNetworkChatCount]: {}
			};
		}
		getResponseHandler() {
			return response => {
				if (this.isInitedMultidialogBlock()) {
					return Promise.resolve();
				}
				if (!response[im_v2_const.RestMethod.imBotNetworkChatCount]) {
					return Promise.reject(new Error('SidebarInfo service error: no response'));
				}
				const setInitedPromise = this.store.dispatch('sidebar/multidialog/setInited', true);
				const updateModelsPromise = this.updateModels(response[im_v2_const.RestMethod.imBotNetworkChatCount]);
				return Promise.all([setInitedPromise, updateModelsPromise]);
			};
		}
		loadNextPage() {
			const hasNextPage = this.store.getters['sidebar/multidialog/hasNextPage'];
			if (!hasNextPage) {
				return Promise.resolve();
			}
			const offset = this.store.getters['sidebar/multidialog/getNumberMultidialogs'];
			const config = {
				data: this.getQueryParams({
					offset
				})
			};
			return this.requestPage(config);
		}
		getQueryParams(params) {
			const queryParams = {
				offset: 0,
				limit: REQUEST_ITEMS_LIMIT$8,
				...params
			};
			Object.keys(queryParams).forEach(key => {
				const value = queryParams[key];
				if (main_core.Type.isNumber(value) && value > 0) {
					queryParams[key] = value;
				}
			});
			return queryParams;
		}
		requestPage(config) {
			return im_v2_lib_rest.runAction(im_v2_const.RestMethod.imBotNetworkChatList, config).then(response => {
				return this.updateModels(response);
			}).catch(error => {
				console.error('SidebarInfo: imBotNetworkChatList: page request error', error);
			});
		}
		createSupportChat() {
			im_v2_lib_logger.Logger.warn('SidebarInfo: imBotNetworkChatAdd');
			return im_v2_lib_rest.runAction(im_v2_const.RestMethod.imBotNetworkChatAdd).then(response => {
				void this.updateModels({
					chats: response
				});
				const {
					dialogId
				} = response;
				im_v2_lib_logger.Logger.warn('SidebarInfo: createSupportChat result', response);
				return dialogId;
			}).catch(error => {
				console.error('SidebarInfo: createSupportChat error:', error);
			});
		}
		loadFirstPage() {
			const isInitedDetail = this.store.getters['sidebar/multidialog/isInitedDetail'];
			if (isInitedDetail) {
				return Promise.resolve();
			}
			const numberMultidialogs = this.store.getters['sidebar/multidialog/getNumberMultidialogs'];
			const limit = REQUEST_ITEMS_LIMIT$8 < numberMultidialogs ? numberMultidialogs : REQUEST_ITEMS_LIMIT$8;
			const config = {
				data: this.getQueryParams({
					limit
				})
			};
			return this.requestPage(config).then(() => {
				return this.store.dispatch('sidebar/multidialog/setInitedDetail', true);
			});
		}
		updateModels(resultData) {
			const {
				count,
				chatIdsWithCounters,
				multidialogs,
				chats,
				users,
				openSessionsLimit
			} = resultData;
			const promises = [];
			if (chats) {
				const setChatsPromise = this.store.dispatch('chats/set', chats);
				promises.push(setChatsPromise);
			}
			if (users) {
				const setUsersPromise = this.userManager.setUsersToModel(users);
				promises.push(setUsersPromise);
			}
			const setSupportTicketPromise = this.store.dispatch('sidebar/multidialog/set', {
				chatsCount: count,
				unreadChats: chatIdsWithCounters,
				multidialogs,
				openSessionsLimit
			});
			promises.push(setSupportTicketPromise);
			return Promise.all(promises);
		}
		isInitedMultidialogBlock() {
			return this.store.getters['sidebar/multidialog/isInited'];
		}
	}

	function isSharedLinkCopyAllowed(dialogId) {
		if (!im_v2_lib_feature.FeatureManager.isFeatureAvailable(im_v2_lib_feature.Feature.chatSharedLinkAvailable)) {
			return false;
		}
		const {
			type
		} = im_v2_application_core.Core.getStore().getters['chats/get'](dialogId, true);
		if (isCollabChat(type) || type === im_v2_const.ChatType.lines) {
			return false;
		}
		return im_v2_lib_permission.PermissionManager.getInstance().canManageUsersAdd(dialogId);
	}
	function isGuestLinkCopyAllowed(dialogId) {
		return im_v2_lib_guest.GuestManager.getInstance().isGuestLinkAvailable(dialogId);
	}
	function isCollabChat(type) {
		const isCollabV2 = im_v2_lib_feature.FeatureManager.isFeatureAvailable(im_v2_lib_feature.Feature.isCollabV2Available);
		return !isCollabV2 && type === im_v2_const.ChatType.collab;
	}

	let SharedLink$1 = class SharedLink {
		constructor({
			dialogId
		}) {
			this.store = im_v2_application_core.Core.getStore();
			this.dialogId = dialogId;
		}
		getInitialQuery() {
			const query = {};
			if (isSharedLinkCopyAllowed(this.dialogId)) {
				query[im_v2_const.RestMethod.imV2ChatSharedLinkGetIndividual] = {
					dialogId: this.dialogId
				};
			}
			if (isGuestLinkCopyAllowed(this.dialogId)) {
				query[im_v2_const.RestMethod.imV2GuestLinkGenerate] = {
					dialogId: this.dialogId
				};
			}
			return query;
		}
		getResponseHandler() {
			return response => {
				const updateStorePromise = [];
				if (!response) {
					return Promise.all(updateStorePromise);
				}
				const individualResponse = response[im_v2_const.RestMethod.imV2ChatSharedLinkGetIndividual];
				if (individualResponse) {
					updateStorePromise.push(this.updateModels(individualResponse));
				}
				const guestResponse = response[im_v2_const.RestMethod.imV2GuestLinkGenerate];
				if (guestResponse) {
					updateStorePromise.push(this.updateModels(guestResponse));
				}
				return Promise.all(updateStorePromise);
			};
		}
		updateModels(resultData) {
			const {
				sharingLink
			} = resultData;
			if (!sharingLink) {
				return Promise.resolve();
			}
			return this.store.dispatch('sidebar/sharedLink/set', sharingLink);
		}
	};

	const REQUEST_ITEMS_LIMIT$7 = 50;
	class FileUnsorted {
		constructor({
			dialogId
		}) {
			this.store = im_v2_application_core.Core.getStore();
			this.restClient = im_v2_application_core.Core.getRestClient();
			this.dialogId = dialogId;
			this.chatId = this.getChatId();
			this.userManager = new im_v2_lib_user.UserManager();
		}
		getInitialQuery() {
			return {
				[im_v2_const.RestMethod.imDiskFolderListGet]: {
					chat_id: this.chatId,
					limit: REQUEST_ITEMS_LIMIT$7
				}
			};
		}
		getResponseHandler() {
			return response => {
				if (!response[im_v2_const.RestMethod.imDiskFolderListGet]) {
					return Promise.reject(new Error('SidebarInfo service error: no response'));
				}
				return this.updateModels(response[im_v2_const.RestMethod.imDiskFolderListGet]);
			};
		}
		loadFirstPage() {
			const filesCount = this.getFilesCountFromModel(im_v2_const.SidebarDetailBlock.fileUnsorted);
			if (filesCount > REQUEST_ITEMS_LIMIT$7) {
				return Promise.resolve();
			}
			const queryParams = this.getQueryParams();
			return this.requestPage(queryParams);
		}
		loadNextPage() {
			const queryParams = this.getQueryParams();
			return this.requestPage(queryParams);
		}
		getQueryParams() {
			const queryParams = {
				CHAT_ID: this.chatId,
				LIMIT: REQUEST_ITEMS_LIMIT$7
			};
			const lastId = this.store.getters['sidebar/files/getLastId'](this.chatId, im_v2_const.SidebarDetailBlock.fileUnsorted);
			if (lastId > 0) {
				queryParams.LAST_ID = lastId;
			}
			return queryParams;
		}
		requestPage(queryParams) {
			return this.restClient.callMethod(im_v2_const.RestMethod.imDiskFolderListGet, queryParams).then(response => {
				return this.handleResponse(response.data());
			}).catch(error => {
				console.error('SidebarInfo: Im.imDiskFolderListGet: page request error', error);
			});
		}
		handleResponse(response) {
			const diskFolderListGetResult = response;
			if (diskFolderListGetResult.files.length < REQUEST_ITEMS_LIMIT$7) {
				this.hasMoreItemsToLoad = false;
			}
			const lastId = getLastElementId(diskFolderListGetResult.files);
			if (lastId) {
				this.lastId = lastId;
			}
			return this.updateModels(diskFolderListGetResult);
		}
		updateModels(resultData) {
			const {
				users,
				files,
				tariffRestrictions = {}
			} = resultData;
			const isHistoryLimitExceeded = Boolean(tariffRestrictions.isHistoryLimitExceeded);
			const historyLimitPromise = this.store.dispatch('sidebar/files/setHistoryLimitExceeded', {
				chatId: this.chatId,
				isHistoryLimitExceeded
			});
			const preparedFiles = files.map(file => {
				return {
					...file,
					group: im_v2_const.SidebarDetailBlock.fileUnsorted
				};
			});
			const addUsersPromise = this.userManager.setUsersToModel(users);
			const setFilesPromise = this.store.dispatch('files/set', preparedFiles);
			const setSidebarFilesPromise = this.store.dispatch('sidebar/files/set', {
				chatId: this.chatId,
				files: preparedFiles,
				group: im_v2_const.SidebarDetailBlock.fileUnsorted
			});
			const hasNextPagePromise = this.store.dispatch('sidebar/files/setHasNextPage', {
				chatId: this.chatId,
				group: im_v2_const.SidebarDetailBlock.fileUnsorted,
				hasNextPage: preparedFiles.length === REQUEST_ITEMS_LIMIT$7
			});
			const setLastIdPromise = this.store.dispatch('sidebar/files/setLastId', {
				chatId: this.chatId,
				group: im_v2_const.SidebarDetailBlock.fileUnsorted,
				lastId: getLastElementId(preparedFiles)
			});
			return Promise.all([setFilesPromise, setSidebarFilesPromise, addUsersPromise, hasNextPagePromise, setLastIdPromise, historyLimitPromise]);
		}
		getFilesCountFromModel(group) {
			return this.store.getters['sidebar/files/getSize'](this.chatId, group);
		}
		getChatId() {
			const dialog = this.store.getters['chats/get'](this.dialogId, true);
			return dialog.chatId;
		}
	}

	const MainPanelServiceClasses = {
		Members: MembersService,
		Favorite,
		Link,
		Task,
		File,
		Meeting,
		FileUnsorted,
		Multidialog,
		SharedLink: SharedLink$1
	};
	const BlockToServices = Object.freeze({
		[im_v2_const.SidebarMainPanelBlock.chat]: [im_v2_const.SidebarDetailBlock.members, im_v2_const.SidebarDetailBlock.sharedLink],
		[im_v2_const.SidebarMainPanelBlock.copilot]: [im_v2_const.SidebarDetailBlock.members, im_v2_const.SidebarDetailBlock.sharedLink],
		[im_v2_const.SidebarMainPanelBlock.task]: [im_v2_const.SidebarDetailBlock.members],
		[im_v2_const.SidebarMainPanelBlock.info]: [im_v2_const.SidebarDetailBlock.favorite, im_v2_const.SidebarDetailBlock.link],
		[im_v2_const.SidebarMainPanelBlock.fileList]: [im_v2_const.SidebarDetailBlock.file],
		[im_v2_const.SidebarMainPanelBlock.fileUnsortedList]: [im_v2_const.SidebarDetailBlock.fileUnsorted],
		[im_v2_const.SidebarMainPanelBlock.taskList]: [im_v2_const.SidebarDetailBlock.task],
		[im_v2_const.SidebarMainPanelBlock.meetingList]: [im_v2_const.SidebarDetailBlock.meeting],
		[im_v2_const.SidebarMainPanelBlock.multidialog]: [im_v2_const.SidebarDetailBlock.multidialog]
	});
	class Main {
		blockServices = [];
		constructor({
			dialogId
		}) {
			this.store = im_v2_application_core.Core.getStore();
			this.restClient = im_v2_application_core.Core.getRestClient();
			this.dialogId = dialogId;
			this.buildBlocks();
		}

		// region public methods
		async requestInitialData() {
			const query = this.getInitialQuery();
			const response = await im_v2_lib_rest.callBatch(query);
			return this.handleBatchRequestResult(response);
		}
		// endregion

		buildBlocks() {
			const classNames = this.getServiceClassesForBlocks();
			this.blockServices = classNames.map(ClassName => {
				const blockService = new MainPanelServiceClasses[ClassName]({
					dialogId: this.dialogId
				});
				return {
					initialQuery: blockService.getInitialQuery(),
					responseHandler: blockService.getResponseHandler()
				};
			});
		}
		getServiceClassesForBlocks() {
			const services = [];
			const sidebarConfig = im_v2_lib_sidebar.SidebarManager.getInstance().getConfig(this.dialogId);
			const blockList = sidebarConfig.getBlocks(this.dialogId);
			blockList.forEach(block => {
				const blockServices = BlockToServices[block];
				if (blockServices) {
					services.push(...blockServices);
				}
			});
			return services.map(service => main_core.Text.capitalize(service));
		}
		getInitialQuery() {
			let query = {};
			this.blockServices.forEach(block => {
				query = Object.assign(query, block.initialQuery);
			});
			return query;
		}
		handleBatchRequestResult(response) {
			const responseHandlersResult = [];
			this.blockServices.forEach(block => {
				responseHandlersResult.push(block.responseHandler(response));
			});
			return Promise.all(responseHandlersResult).then(() => {
				return this.setInited();
			}).catch(error => {
				console.error(error);
			});
		}
		setInited() {
			return this.store.dispatch('sidebar/setInited', getChatId(this.dialogId));
		}
	}

	// @vue/component
	const SidebarSkeleton = {
		name: 'SidebarSkeleton',
		template: `
		<div class="bx-im-sidebar-skeleton__container" data-testid="im-sidebar-skeleton">
			<div class="bx-im-sidebar-skeleton__block">
				<div class="bx-im-sidebar-skeleton__avatar"></div>
				<div class="bx-im-sidebar-skeleton__invite-button"></div>
				<div class="bx-im-sidebar-skeleton__settings"></div>
			</div>
			<div class="bx-im-sidebar-skeleton__block">
				<div class="bx-im-sidebar-skeleton__info"></div>
			</div>
			<div class="bx-im-sidebar-skeleton__block">
				<div class="bx-im-sidebar-skeleton__files"></div>
			</div>
			<div class="bx-im-sidebar-skeleton__block">
				<div class="bx-im-sidebar-skeleton__tasks"></div>
			</div>
		</div>
	`
	};

	const EVENT_NAMESPACE = 'BX.Messenger.v2.Component.DetachFromCollabV2Popup';
	class DetachFromCollabV2Popup extends main_core_events.EventEmitter {
		#dialog;
		constructor(context) {
			super();
			this.setEventNamespace(EVENT_NAMESPACE);
			this.context = context;
			this.#initDialog();
		}
		show() {
			this.#dialog.show();
		}
		#hide() {
			this.#dialog.hide();
		}
		#initDialog() {
			const params = {
				title: main_core.Loc.getMessage('IM_SIDEBAR_MENU_DETACH_FROM_COLLAB_V2_POPUP_TITLE'),
				closeByEsc: false,
				hasOverlay: true,
				closeByClickOutside: false,
				content: this.#getContainer(),
				centerButtons: [this.#getConfirmButton(), this.#getCancelButton()]
			};
			this.#dialog = new ui_system_dialog.Dialog(params);
		}
		#getContainer() {
			return main_core.Tag.render`
			<div class="bx-im-detach-from-collab-v2-popup__container bx-im-messenger__scope">
				<div class="bx-im-detach-from-collab-v2-popup__text">
					${main_core.Loc.getMessage('IM_SIDEBAR_MENU_DETACH_FROM_COLLAB_V2_POPUP_TEXT')}
				</div>
			</div>
		`;
		}
		#getConfirmButton() {
			return new ui_buttons.Button({
				text: main_core.Loc.getMessage('IM_SIDEBAR_MENU_DETACH_FROM_COLLAB_V2_POPUP_ACCESS_CONFIRM'),
				useAirDesign: true,
				size: ui_buttons.ButtonSize.LARGE,
				wide: true,
				onclick: async () => {
					this.#hide();
					this.#detachToParent();
				}
			});
		}
		#getCancelButton() {
			return new ui_buttons.Button({
				text: main_core.Loc.getMessage('IM_SIDEBAR_MENU_DETACH_FROM_COLLAB_V2_POPUP_ACCESS_CANCEL'),
				useAirDesign: true,
				style: ui_buttons.AirButtonStyle.OUTLINE,
				size: ui_buttons.ButtonSize.LARGE,
				wide: true,
				onclick: () => this.#hide()
			});
		}
		#detachToParent() {
			main_core_events.EventEmitter.emit(im_v2_const.EventType.recent.closeNestedList, {
				dialogId: this.#getParentDialogId()
			});
			void new im_v2_provider_service_chat.ChatService().detachToParent(this.context.dialogId);
		}
		#getParentDialogId() {
			const {
				parentChatId
			} = im_v2_application_core.Core.getStore().getters['chats/get'](this.context.dialogId);
			const {
				dialogId: parentDialogId
			} = im_v2_application_core.Core.getStore().getters['chats/getByChatId'](parentChatId);
			return parentDialogId;
		}
	}

	const SERVER_PRIVATE_CHAT_TYPE = 'private';
	const DEFAULT_CHAT_TYPE = 'default';

	// Everything that tells the two items of the clear history submenu apart; the rest they share.
	const CLEAR_HISTORY_ACTIONS = [{
		action: im_v2_const.ActionByRole.deleteHistoryForSelf,
		phraseCode: 'IM_SIDEBAR_MENU_CLEAR_CHAT_FOR_SELF',
		testId: 'im-sidebar-menu-clear-history-for-self',
		clearHistory: dialogId => new im_v2_provider_service_chat.ChatService().clearChatHistoryForSelf(dialogId)
	}, {
		action: im_v2_const.ActionByRole.deleteHistoryForAll,
		phraseCode: 'IM_SIDEBAR_MENU_CLEAR_CHAT_FOR_ALL',
		testId: 'im-sidebar-menu-clear-history-for-all',
		clearHistory: dialogId => new im_v2_provider_service_chat.ChatService().clearChatHistoryForAll(dialogId)
	}];
	class MainMenu extends im_v2_lib_menu.RecentMenu {
		static events = {
			onAddToChatShow: 'onAddToChatShow',
			onAttachToCollabV2Show: 'onAttachToCollabV2Show',
			onDetachFromCollabV2Show: 'onDetachFromCollabV2Show'
		};
		constructor(applicationContext) {
			super(applicationContext);
			this.id = 'im-sidebar-context-menu';
			this.permissionManager = im_v2_lib_permission.PermissionManager.getInstance();
		}
		getMenuOptions() {
			return {
				...super.getMenuOptions(),
				className: this.getMenuClassName(),
				angle: false
			};
		}
		getMenuItems() {
			// Q-2: the sidebar of a thread offers the identifier of its chat and nothing else - the rest of
			// the chat menu addresses the parent and has no meaning for a discussion (AC-031).
			if (im_v2_lib_channel.ThreadManager.isThread(this.context.dialogId)) {
				return [this.getCopyThreadIdItem()];
			}
			return [this.getPinMessageItem(), this.getEditItem(), this.getCopyItem(), this.getAddMembersToChatItem(), this.getOpenProfileItem(), this.getOpenUserCalendarItem(), this.getChatsWithUserItem(), this.getCopyInviteLinkItem(), this.getCopyDialogIdItem(), this.getAttachToCollabV2Item(), this.getHideItem(), this.getClearHistoryItem(), this.getLeaveItem(), this.getDeleteItem()];
		}
		getAttachToCollabV2Item() {
			const isAttachToCollabV2Available = im_v2_lib_feature.FeatureManager.isFeatureAvailable(im_v2_lib_feature.Feature.isAttachToCollabV2Available);
			if (!this.#canAttachToCollabV2() || !isAttachToCollabV2Available) {
				return null;
			}
			const {
				parentChatId
			} = im_v2_application_core.Core.getStore().getters['chats/get'](this.context.dialogId);
			const isAttached = parentChatId === 0;
			return {
				title: isAttached ? main_core.Loc.getMessage('IM_SIDEBAR_MENU_ATTACH_TO_COLLAB_V2') : main_core.Loc.getMessage('IM_SIDEBAR_MENU_DETACH_FROM_COLLAB_V2'),
				onClick: () => {
					if (isAttached) {
						this.emit(MainMenu.events.onAttachToCollabV2Show);
						return;
					}
					this.emit(MainMenu.events.onDetachFromCollabV2Show);
				}
			};
		}
		getCopyDialogIdItem() {
			if (this.#isCurrentUserGuest()) {
				return null;
			}
			if (!im_v2_lib_feature.FeatureManager.isFeatureAvailable(im_v2_lib_feature.Feature.chatSharedLinkAvailable)) {
				return null;
			}
			return this.#buildCopyIdItem(main_core.Loc.getMessage('IM_SIDEBAR_MENU_COPY_DIALOG_ID'));
		}

		// The sharing-link feature does not gate this one: it decides how a chat is shared by link, while a
		// thread has no link of its own, and AC-031 asks for the action in the sidebar of every thread.
		getCopyThreadIdItem() {
			if (this.#isCurrentUserGuest()) {
				return null;
			}
			return {
				...this.#buildCopyIdItem(main_core.Loc.getMessage('IM_SIDEBAR_MENU_COPY_THREAD_ID')),
				dataset: {
					testid: 'im-sidebar-menu-copy-thread-id'
				}
			};
		}
		getCopyInviteLinkItem() {
			if (this.#isCurrentUserGuest()) {
				return null;
			}
			if (!BX.clipboard.isCopySupported() || this.isUser()) {
				return null;
			}
			if (this.isCollabChat() && !this.#isCollabV2()) {
				return null;
			}
			const isGroupCopilotChat = new im_v2_lib_copilot.CopilotManager().isGroupCopilotChat(this.context.dialogId);
			const isCopilotChat = new im_v2_lib_copilot.CopilotManager().isCopilotChat(this.context.dialogId);
			if (isCopilotChat && !isGroupCopilotChat) {
				return null;
			}
			return {
				title: main_core.Loc.getMessage('IM_SIDEBAR_MENU_COPY_INVITE_LINK'),
				onClick: () => {
					const chatLink = im_v2_lib_chat.ChatManager.buildChatLink(this.context.dialogId);
					if (BX.clipboard.copy(chatLink)) {
						im_v2_lib_notifier.Notifier.onCopyLinkComplete();
					}
					im_v2_lib_analytics.Analytics.getInstance().chatInviteLink.onCopyContextMenu(this.context.dialogId);
				}
			};
		}
		getEditItem() {
			const dialog = im_v2_application_core.Core.getStore().getters['chats/get'](this.context.dialogId, true);
			if (dialog.type === im_v2_const.ChatType.vibecodeApp || !this.#canUpdateChat()) {
				return null;
			}
			return {
				title: main_core.Loc.getMessage('IM_SIDEBAR_MENU_UPDATE_CHAT'),
				onClick: () => {
					im_v2_lib_analytics.Analytics.getInstance().chatEdit.onOpenForm(this.context.dialogId);
					void im_v2_lib_layout.LayoutManager.getInstance().setLayout({
						name: im_v2_const.Layout.updateChat,
						entityId: this.context.dialogId
					});
				}
			};
		}
		getCopyItem() {
			if (!this.#canUpdateChat() || !this.#isCollabV2()) {
				return null;
			}
			const isCollabV2CopyAvailable = im_v2_lib_feature.TariffManager.collabV2.isCopyAvailable();
			return {
				isLocked: !isCollabV2CopyAvailable,
				title: main_core.Loc.getMessage('IM_SIDEBAR_MENU_COPY_CHAT'),
				onClick: () => {
					if (!isCollabV2CopyAvailable) {
						im_v2_lib_feature.TariffManager.collabV2.openCopyFeatureSlider();
						return;
					}
					void im_v2_lib_layout.LayoutManager.getInstance().setLayout({
						name: im_v2_const.Layout.copyCollab,
						entityId: this.context.dialogId
					});
				}
			};
		}
		getDeleteItem() {
			const canDelete = this.permissionManager.canPerformActionByRole(im_v2_const.ActionByRole.delete, this.context.dialogId);
			if (!canDelete || this.#isCollabV2()) {
				return null;
			}
			return {
				title: main_core.Loc.getMessage('IM_SIDEBAR_MENU_DELETE_CHAT'),
				dataset: {
					testid: 'im-sidebar-menu-delete-chat'
				},
				design: ui_system_menu.MenuItemDesign.Alert,
				onClick: async () => {
					im_v2_lib_analytics.Analytics.getInstance().chatDelete.onClick(this.context.dialogId);
					if (await this.#isDeletionCancelled()) {
						return;
					}
					im_v2_lib_analytics.Analytics.getInstance().chatDelete.onConfirm(this.context.dialogId);
					if (this.isCollabChat()) {
						this.#deleteCollab();
						return;
					}
					this.#deleteChat();
				}
			};
		}
		getOpenUserCalendarItem() {
			if (!this.isUser()) {
				return null;
			}
			if (this.isBot() || this.#isCurrentUserGuest() || this.isGuest()) {
				return null;
			}
			const profileUri = im_v2_lib_utils.Utils.user.getCalendarLink(this.context.dialogId);
			return {
				title: main_core.Loc.getMessage('IM_LIB_MENU_OPEN_CALENDAR_V2'),
				onClick: () => {
					BX.SidePanel.Instance.open(profileUri);
					this.menuInstance.close();
				}
			};
		}
		getAddMembersToChatItem() {
			if (this.isBot() || this.isChatWithCurrentUser()) {
				return null;
			}
			const hasCreateChatAccess = this.permissionManager.canPerformActionByUserType(im_v2_const.ActionByUserType.createChat);
			if (this.isUser() && !hasCreateChatAccess) {
				return null;
			}
			const canPerformActionByRole = this.permissionManager.canPerformActionByRole(im_v2_const.ActionByRole.extend, this.context.dialogId);
			const canPerformActionByUserType = this.permissionManager.canPerformActionByUserType(im_v2_const.ActionByUserType.extend);
			if (!canPerformActionByRole || !canPerformActionByUserType) {
				return null;
			}
			const title = this.isChannel() ? main_core.Loc.getMessage('IM_SIDEBAR_MENU_INVITE_SUBSCRIBERS') : main_core.Loc.getMessage('IM_SIDEBAR_MENU_INVITE_MEMBERS_V2');
			return {
				title,
				onClick: () => {
					im_v2_lib_analytics.Analytics.getInstance().userAdd.onChatSidebarClick(this.context.dialogId);
					this.emit(MainMenu.events.onAddToChatShow);
					this.menuInstance.close();
				}
			};
		}
		#buildCopyIdItem(title) {
			return {
				title,
				onClick: async () => {
					await im_v2_lib_utils.Utils.text.copyToClipboard(this.context.dialogId);
					im_v2_lib_notifier.Notifier.chat.onCopyIdComplete();
				}
			};
		}
		#isCurrentUserGuest() {
			return this.store.getters['users/isGuest'](this.getCurrentUserId());
		}
		getClearHistoryItem() {
			if (this.isChatWithCurrentUser() || this.isBot()) {
				return null;
			}
			const nestedItems = CLEAR_HISTORY_ACTIONS.map(actionConfig => {
				return this.#getClearHistoryActionItem(actionConfig);
			});
			const canPerformAnyAction = nestedItems.some(Boolean);
			if (!canPerformAnyAction) {
				return null;
			}
			return {
				title: main_core.Loc.getMessage('IM_SIDEBAR_MENU_CLEAR_CHAT'),
				dataset: {
					testid: 'im-sidebar-menu-clear-history'
				},
				subMenu: {
					items: nestedItems
				}
			};
		}
		#getClearHistoryActionItem(actionConfig) {
			const {
				action,
				phraseCode,
				testId,
				clearHistory
			} = actionConfig;
			const {
				dialogId
			} = this.context;
			const hasPermission = this.#hasServerRuleForAction(action) && this.permissionManager.canPerformActionByRole(action, dialogId);
			if (!hasPermission) {
				return null;
			}
			return {
				title: main_core.Loc.getMessage(phraseCode),
				dataset: {
					testid: testId
				},
				onClick: async () => {
					im_v2_lib_analytics.Analytics.getInstance().chatClearHistory.onClick(dialogId);
					const userChoice = await im_v2_lib_confirm.showClearChatHistoryConfirm(action);
					if (!userChoice) {
						return;
					}
					await clearHistory(dialogId);
				}
			};
		}

		/**
		 * A missing rule means the permission map of the server never arrived, and PermissionManager
		 * reads a missing rule as an allowance. History deletion is irreversible, so here it is a denial.
		 */
		#hasServerRuleForAction(action) {
			const {
				permissions
			} = im_v2_application_core.Core.getApplicationData();
			const rulesByChatType = permissions?.byChatType;
			if (!rulesByChatType) {
				return false;
			}
			const {
				type
			} = this.store.getters['chats/get'](this.context.dialogId, true);
			const chatType = type === im_v2_const.ChatType.user ? SERVER_PRIVATE_CHAT_TYPE : type;
			const rulesForChatType = rulesByChatType[chatType] ?? rulesByChatType[DEFAULT_CHAT_TYPE];
			return Boolean(rulesForChatType?.[action]);
		}
		async #deleteChat() {
			await new im_v2_provider_service_chat.ChatService().deleteChat(this.context.dialogId);
			void im_v2_lib_layout.LayoutManager.getInstance().clearCurrentLayoutEntityId();
		}
		async #deleteCollab() {
			im_v2_lib_notifier.Notifier.collab.onBeforeDelete();
			await new im_v2_provider_service_chat.ChatService().deleteCollab(this.context.dialogId);
			void im_v2_lib_layout.LayoutManager.getInstance().clearCurrentLayoutEntityId();
			void im_v2_lib_layout.LayoutManager.getInstance().deleteLastOpenedElementById(this.context.dialogId);
		}
		async #isDeletionCancelled() {
			const confirmResult = await im_v2_lib_confirm.showDeleteChatConfirm(this.context.dialogId);
			if (!confirmResult) {
				im_v2_lib_analytics.Analytics.getInstance().chatDelete.onCancel(this.context.dialogId);
				return true;
			}
			return false;
		}
		#canUpdateChat() {
			const canByRole = this.permissionManager.canPerformActionByRole(im_v2_const.ActionByRole.update, this.context.dialogId);

			// Phase 0 (task 718250): superadmin project chat access
			const dialog = im_v2_application_core.Core.getStore().getters['chats/get'](this.context.dialogId, true);
			return canByRole || dialog.hasManageCapability;
		}
		#isCollabV2() {
			return this.isCollabChat() && im_v2_lib_feature.FeatureManager.isFeatureAvailable(im_v2_lib_feature.Feature.isCollabV2Available);
		}
		#canAttachToCollabV2() {
			return this.permissionManager.canPerformActionByRole(im_v2_const.ActionByRole.attachToParent, this.context.dialogId);
		}
	}

	const ICON_SIZE$5 = 24;

	// @vue/component
	const MainHeader = {
		name: 'MainHeader',
		components: {
			AddToChat: im_v2_component_entitySelector.AddToChat,
			AddToCollab: im_v2_component_entitySelector.AddToCollab,
			AttachToCollabV2: im_v2_component_entitySelector.AttachToCollabV2,
			BIcon: ui_iconSet_api_vue.BIcon
		},
		props: {
			dialogId: {
				type: String,
				required: true
			}
		},
		data() {
			return {
				showAddToChatPopup: false,
				showAttachToCollabV2Popup: false
			};
		},
		computed: {
			RecentType: () => im_v2_const.RecentType,
			Outline: () => ui_iconSet_api_vue.Outline,
			ICON_SIZE: () => ICON_SIZE$5,
			recentItem() {
				return this.$store.getters['recent/get'](this.dialogId);
			},
			dialog() {
				return this.$store.getters['chats/get'](this.dialogId, true);
			},
			sidebarConfig() {
				return im_v2_lib_sidebar.SidebarManager.getInstance().getConfig(this.dialogId);
			},
			headerTitle() {
				return this.sidebarConfig.getHeaderTitle();
			},
			showMenuIcon() {
				return this.canOpenMenu && this.isMenuEnabled;
			},
			canOpenMenu() {
				const canByRole = im_v2_lib_permission.PermissionManager.getInstance().canPerformActionByRole(im_v2_const.ActionByRole.openSidebarMenu, this.dialogId);

				// Phase 0 (task 718250): superadmin project chat access
				return canByRole || this.dialog.hasManageCapability;
			},
			isMenuEnabled() {
				return this.sidebarConfig.isHeaderMenuEnabled();
			},
			addMembersPopupComponent() {
				return this.dialog.type === im_v2_const.ChatType.collab ? im_v2_component_entitySelector.AddToCollab : im_v2_component_entitySelector.AddToChat;
			},
			menuClass() {
				return this.sidebarConfig.getHeaderMenuClass() ?? MainMenu;
			}
		},
		watch: {
			menuClass() {
				this.destroyContextMenu();
				this.createContextMenu();
			}
		},
		created() {
			this.createContextMenu();
		},
		beforeUnmount() {
			this.destroyContextMenu();
		},
		methods: {
			createContextMenu() {
				const applicationContext = {
					emitter: this.getEmitter()
				};
				const MenuClass = this.menuClass;
				this.contextMenu = new MenuClass(applicationContext);
				this.contextMenu.subscribe(MainMenu.events.onAddToChatShow, this.onAddChatShow);
				this.contextMenu.subscribe(MainMenu.events.onAttachToCollabV2Show, this.onAttachToCollabV2Show);
				this.contextMenu.subscribe(MainMenu.events.onDetachFromCollabV2Show, this.onDetachFromCollabV2Show);
			},
			destroyContextMenu() {
				this.contextMenu.destroy();
				this.contextMenu.unsubscribe(MainMenu.events.onAddToChatShow, this.onAddChatShow);
				this.contextMenu.unsubscribe(MainMenu.events.onAttachToCollabV2Show, this.onAttachToCollabV2Show);
				this.contextMenu.unsubscribe(MainMenu.events.onDetachFromCollabV2Show, this.onDetachFromCollabV2Show);
			},
			onDetachFromCollabV2Show() {
				const detachFromCollabV2pPopup = new DetachFromCollabV2Popup({
					dialogId: this.dialogId
				});
				detachFromCollabV2pPopup.show();
			},
			onAttachToCollabV2Show() {
				this.showAttachToCollabV2Popup = true;
			},
			onAddChatShow() {
				this.showAddToChatPopup = true;
			},
			onContextMenuClick(event) {
				const context = {
					dialogId: this.dialogId,
					recentItem: this.recentItem
				};
				this.contextMenu.openMenu(context, event.target);
			},
			onSidebarCloseClick() {
				this.getEmitter().emit(im_v2_const.EventType.sidebar.close);
			},
			getEmitter() {
				return this.$Bitrix.eventEmitter;
			},
			loc(phraseCode) {
				return this.$Bitrix.Loc.getMessage(phraseCode);
			}
		},
		template: `
		<div class="bx-im-sidebar-header__container bx-im-sidebar-header__scope">
			<div class="bx-im-sidebar-header__title-container">
				<button
					class="bx-im-sidebar-header__cross-icon"
					@click="onSidebarCloseClick"
					data-testid="im-sidebar-header-close-button"
				>
					<BIcon :name="Outline.CROSS_L" :size="ICON_SIZE" />
				</button>
				<div class="bx-im-sidebar-header__title">{{ headerTitle }}</div>
			</div>
			<button
				v-if="showMenuIcon"
				class="bx-im-sidebar-header__context-menu-icon bx-im-messenger__context-menu-icon"
				@click="onContextMenuClick"
				ref="context-menu"
				data-testid="im-sidebar-header-menu-button"
			></button>
			<component
				v-if="showAddToChatPopup"
				:is="addMembersPopupComponent"
				:bindElement="$refs['context-menu'] || {}"
				:dialogId="dialogId"
				:popupConfig="{offsetTop: 0, offsetLeft: -420}"
				@close="showAddToChatPopup = false"
			/>
			<AttachToCollabV2
				v-if="showAttachToCollabV2Popup"
				:popupTitle="loc('IM_SIDEBAR_MENU_ATTACH_TO_COLLAB_V2_POPUP_TITLE')"
				:searchParams="{ onlyWithManageUsersAddRight: true }"
				:recentSectionType="RecentType.collab"
				:dialogId="dialogId"
				@close="showAttachToCollabV2Popup = false"
			/>
		</div>
	`
	};

	// @vue/component
	const ChatLinks = {
		name: 'ChatLinks',
		directives: {
			hint: ui_vue3_directives_hint.hint
		},
		props: {
			dialogId: {
				type: String,
				required: true
			}
		},
		data() {
			return {
				expanded: false
			};
		},
		computed: {
			dialog() {
				return this.$store.getters['chats/get'](this.dialogId, true);
			},
			urlCounter() {
				const counter = this.$store.getters['sidebar/links/getCounter'](this.chatId);
				return this.getCounterString(counter);
			},
			isLinksAvailable() {
				return this.$store.state.sidebar.isLinksMigrated;
			},
			hintDirectiveContent() {
				return {
					text: this.$Bitrix.Loc.getMessage('IM_SIDEBAR_LINKS_NOT_AVAILABLE'),
					popupOptions: {
						angle: true,
						targetContainer: document.body,
						offsetLeft: 141,
						offsetTop: -10,
						bindOptions: {
							position: 'top'
						}
					}
				};
			},
			chatId() {
				return this.dialog.chatId;
			}
		},
		methods: {
			getCounterString(counter) {
				return im_v2_lib_counter.CounterManager.formatCounter(counter);
			},
			onLinkClick() {
				if (!this.isLinksAvailable) {
					return;
				}
				this.getEmitter().emit(im_v2_const.EventType.sidebar.open, {
					panel: im_v2_const.SidebarDetailBlock.link,
					dialogId: this.dialogId
				});
			},
			getEmitter() {
				return this.$Bitrix.eventEmitter;
			},
			loc(phraseCode) {
				return this.$Bitrix.Loc.getMessage(phraseCode);
			}
		},
		template: `
		<div 
			class="bx-im-sidebar-chat-links__container"
			:class="[isLinksAvailable ? '' : '--links-not-active']"
			data-testid="im-sidebar-chat-links"
			@click="onLinkClick"
		>
			<div 
				v-if="!isLinksAvailable" 
				class="bx-im-sidebar-chat-links__hint-not-active" 
				data-testid="im-sidebar-chat-links-not-available-hint"
				v-hint="hintDirectiveContent"
			></div>
			<div class="bx-im-sidebar-chat-links__title-container">
				<div class="bx-im-sidebar-chat-links__icon"></div>
				<div class="bx-im-sidebar-chat-links__title-text">
					{{ loc('IM_SIDEBAR_LINK_DETAIL_TITLE') }}
				</div>
			</div>
			<div class="bx-im-sidebar-chat-links__counter-container">
				<span
					class="bx-im-sidebar-chat-links__counter"
					data-testid="im-sidebar-chat-links-counter"
				>{{urlCounter}}</span>
			</div>
		</div>
	`
	};

	// @vue/component
	const ChatFavourites = {
		name: 'ChatFavourites',
		props: {
			dialogId: {
				type: String,
				required: true
			}
		},
		computed: {
			dialog() {
				return this.$store.getters['chats/get'](this.dialogId, true);
			},
			favoriteCounter() {
				const counter = this.$store.getters['sidebar/favorites/getCounter'](this.chatId);
				return this.getCounterString(counter);
			},
			chatId() {
				return this.dialog.chatId;
			}
		},
		methods: {
			getCounterString(counter) {
				return im_v2_lib_counter.CounterManager.formatCounter(counter);
			},
			onFavouriteClick() {
				this.getEmitter().emit(im_v2_const.EventType.sidebar.open, {
					panel: im_v2_const.SidebarDetailBlock.favorite,
					dialogId: this.dialogId
				});
			},
			getEmitter() {
				return this.$Bitrix.eventEmitter;
			},
			loc(phraseCode) {
				return this.$Bitrix.Loc.getMessage(phraseCode);
			}
		},
		template: `
		<div 
			class="bx-im-sidebar-chat-favourites__container" 
			@click="onFavouriteClick"
		>
			<div class="bx-im-sidebar-chat-favourites__title">
				<div class="bx-im-sidebar-chat-favourites__icon"></div>
				<div class="bx-im-sidebar-chat-favourites__title-text">
					{{ loc('IM_SIDEBAR_FAVORITE_DETAIL_TITLE') }}
				</div>
			</div>
			<div class="bx-im-sidebar-chat-favourites__counter-container">
				<span class="bx-im-sidebar-chat-favourites__counter">{{favoriteCounter}}</span>
			</div>
		</div>
	`
	};

	const MAX_DESCRIPTION_SYMBOLS = 50;
	const VISIBLE_DESCRIPTION_LINES = 2;
	const NEW_LINE_SYMBOL = '\n';

	// @vue/component
	const ChatDescription = {
		name: 'ChatDescription',
		props: {
			dialogId: {
				type: String,
				required: true
			}
		},
		data() {
			return {
				expanded: false
			};
		},
		computed: {
			dialog() {
				return this.$store.getters['chats/get'](this.dialogId, true);
			},
			isUser() {
				return this.dialog.type === im_v2_const.ChatType.user;
			},
			isBot() {
				const user = this.$store.getters['users/get'](this.dialogId, true);
				return user.type === im_v2_const.UserType.bot;
			},
			customDescription() {
				const sidebarConfig = im_v2_lib_sidebar.SidebarManager.getInstance().getConfig(this.dialogId);
				return sidebarConfig.getCustomDescription();
			},
			purifiedDescription() {
				return im_v2_lib_parser.Parser.purify({
					text: this.dialog.description,
					removeNewLines: false
				});
			},
			isLongDescription() {
				const lineBreakCount = this.purifiedDescription.split(NEW_LINE_SYMBOL).length - 1;
				const hasSeveralLines = lineBreakCount > VISIBLE_DESCRIPTION_LINES;
				return this.purifiedDescription.length > MAX_DESCRIPTION_SYMBOLS || hasSeveralLines;
			},
			previewDescription() {
				if (this.purifiedDescription.length === 0) {
					return this.chatTypeText;
				}
				if (this.isLongDescription) {
					return `${this.purifiedDescription.slice(0, MAX_DESCRIPTION_SYMBOLS)}...`;
				}
				return this.purifiedDescription;
			},
			descriptionToShow() {
				return this.expanded ? this.purifiedDescription : this.previewDescription;
			},
			copilotDescription() {
				if (im_v2_lib_feature.FeatureManager.isFeatureAvailable(im_v2_lib_feature.Feature.isBitrixGptV2Available)) {
					// An old im.v2.model bundle cached beside this newer sidebar has no model name getter.
					return this.$store.getters['copilot/getAgentModelName'] || this.$store.getters['copilot/getAgentName'];
				}
				return new im_v2_lib_copilot.CopilotManager().getAIModelName(this.dialogId);
			},
			descriptionByChatType() {
				return {
					[im_v2_const.ChatType.user]: () => main_core.Loc.getMessage('IM_SIDEBAR_CHAT_TYPE_USER'),
					[im_v2_const.ChatType.channel]: () => main_core.Loc.getMessage('IM_SIDEBAR_CHAT_TYPE_CHANNEL'),
					[im_v2_const.ChatType.openChannel]: () => main_core.Loc.getMessage('IM_SIDEBAR_CHAT_TYPE_CHANNEL'),
					[im_v2_const.ChatType.generalChannel]: () => main_core.Loc.getMessage('IM_SIDEBAR_CHAT_TYPE_CHANNEL'),
					[im_v2_const.ChatType.comment]: () => main_core.Loc.getMessage('IM_SIDEBAR_CHAT_TYPE_COMMENTS'),
					[im_v2_const.ChatType.taskComments]: () => main_core.Loc.getMessage('IM_SIDEBAR_CHAT_TYPE_TASK_COMMENTS'),
					[im_v2_const.ChatType.copilot]: () => this.copilotDescription,
					[im_v2_const.ChatType.collab]: () => im_v2_lib_collab.CollabManager.getSidebarChatTypeText(),
					default: () => main_core.Loc.getMessage('IM_SIDEBAR_CHAT_TYPE_GROUP_V2')
				};
			},
			chatTypeText() {
				if (this.customDescription.length > 0) {
					return this.customDescription;
				}
				if (this.isBot) {
					return this.loc('IM_SIDEBAR_CHAT_TYPE_BOT');
				}
				const handler = this.descriptionByChatType[this.dialog.type] ?? this.descriptionByChatType.default;
				return handler();
			},
			showExpandButton() {
				if (this.expanded) {
					return false;
				}
				return this.isLongDescription;
			}
		},
		methods: {
			loc(phraseCode) {
				return this.$Bitrix.Loc.getMessage(phraseCode);
			}
		},
		template: `
		<div class="bx-im-sidebar-chat-description__container">
			<div class="bx-im-sidebar-chat-description__text-container" :class="[expanded ? '--expanded' : '']">
				<div class="bx-im-sidebar-chat-description__icon"></div>
				<div
					class="bx-im-sidebar-chat-description__text"
					data-testid="im-sidebar-chat-description"
					:class="{ '--long-description': isLongDescription }"
				>
					{{ descriptionToShow }}
				</div>
			</div>
			<button
				v-if="showExpandButton"
				class="bx-im-sidebar-chat-description__show-more-button"
				data-testid="im-sidebar-chat-description-expand"
				@click="expanded = !expanded"
			>
				{{ loc('IM_SIDEBAR_CHAT_DESCRIPTION_SHOW') }}
			</button>
		</div>
	`
	};

	// @vue/component
	const ChatShared = {
		name: 'ChatShared',
		props: {
			dialogId: {
				type: String,
				required: true
			}
		},
		methods: {
			async onLinkClick() {
				this.getEmitter().emit(im_v2_const.EventType.sidebar.open, {
					panel: im_v2_const.SidebarDetailBlock.chatsWithUser,
					standalone: true,
					dialogId: this.dialogId
				});
			},
			getEmitter() {
				return this.$Bitrix.eventEmitter;
			},
			loc(phraseCode) {
				return this.$Bitrix.Loc.getMessage(phraseCode);
			}
		},
		template: `
		<div 
			class="bx-im-sidebar-chat-shared__container" 
			@click="onLinkClick"
		>
			<div class="bx-im-sidebar-chat-shared__title-container">
				<div class="bx-im-sidebar-chat-shared__icon"></div>
				<div class="bx-im-sidebar-chat-shared__title-text">
					{{ loc('IM_SIDEBAR_SHARED_CHATS_TITLE') }}
				</div>
			</div>
			<div class="bx-im-sidebar-chat-shared__arrow"></div>
		</div>
	`
	};

	// @vue/component
	const CollabV2Info = {
		name: 'CollabV2Info',
		components: {
			ChatDescription
		},
		props: {
			dialogId: {
				type: String,
				required: true
			}
		},
		data() {
			return {
				isLoading: true,
				showFallback: false
			};
		},
		computed: {
			dialog() {
				return this.$store.getters['chats/get'](this.dialogId, true);
			},
			projectId() {
				return Number(this.dialog.entityLink.id);
			}
		},
		created() {
			this.projectInfoInstance = null;
		},
		mounted() {
			void this.mountProjectInfo();
		},
		beforeUnmount() {
			this.unmountProjectInfo();
		},
		methods: {
			async mountProjectInfo() {
				try {
					const extension = await main_core.Runtime.loadExtension('socialnetwork.v2.application.project-info-embed');
					const container = this.$refs.embedContainer;
					if (!container) {
						return;
					}
					if (!extension.embedProjectInfo) {
						this.handleExtensionLoadError(new Error('embedProjectInfo factory is not available'));
						return;
					}
					this.projectInfoInstance = extension.embedProjectInfo({
						projectId: this.projectId,
						onReady: () => this.handleReady()
					});
					this.projectInfoInstance.mount(container);
				} catch (error) {
					this.handleExtensionLoadError(error);
				}
			},
			handleReady() {
				this.isLoading = false;
			},
			handleExtensionLoadError(error) {
				im_v2_lib_logger.Logger.warn('Sidebar: failed to mount CollabV2Info:', error);
				this.unmountProjectInfo();
				this.isLoading = false;
				this.showFallback = true;
			},
			unmountProjectInfo() {
				this.projectInfoInstance?.unmount();
				this.projectInfoInstance = null;
			}
		},
		template: `
		<ChatDescription
			v-if="showFallback"
			:dialogId="dialogId"
		/>
		<div
			v-else
			class="bx-im-sidebar-collab-v2-info__container"
			data-testid="im-collab-v2-info"
		>
			<div
				v-if="isLoading"
				class="bx-im-sidebar-collab-v2-info__skeleton"
				data-testid="im-collab-v2-info-skeleton"
				aria-hidden="true"
			></div>
			<div
				ref="embedContainer"
				class="bx-im-sidebar-collab-v2-info__content"
			></div>
		</div>
	`
	};

	const ICON_SIZE$4 = 20;

	// @vue/component
	const ThreadListPreview = {
		name: 'ThreadListPreview',
		components: {
			BIcon: ui_iconSet_api_vue.BIcon
		},
		props: {
			dialogId: {
				type: String,
				required: true
			}
		},
		setup() {
			return {
				Outline: ui_iconSet_api_vue.Outline,
				ICON_SIZE: ICON_SIZE$4
			};
		},
		computed: {
			dialog() {
				return this.$store.getters['chats/get'](this.dialogId, true);
			},
			chatId() {
				return this.dialog.chatId;
			},
			// AC-021: only the unread replies of the threads of this chat, never the unread of its other
			// children - a project chat also parents task chats and channels
			counter() {
				return this.$store.getters['counters/getThreadChildrenTotalCounter'](this.chatId);
			},
			counterText() {
				return im_v2_lib_counter.CounterManager.formatCounter(this.counter);
			},
			// The badge shows a capped number, the name of the row spells out the real one
			unreadText() {
				return this.locPlural('IM_SIDEBAR_THREAD_UNREAD_COUNT', this.counter);
			},
			// The row is a button, so it carries a name of its own instead of leaving it to be assembled
			// from the nodes inside: the title, and the real count of the new replies when there are any.
			buttonLabel() {
				const title = this.loc('IM_SIDEBAR_THREAD_LIST_TITLE');
				return this.counter > 0 ? `${title}, ${this.unreadText}` : title;
			}
		},
		methods: {
			onClick() {
				im_v2_lib_analytics.Analytics.getInstance().thread.onOpenThreadList(this.dialogId);
				this.getEmitter().emit(im_v2_const.EventType.sidebar.open, {
					panel: im_v2_const.SidebarDetailBlock.thread,
					dialogId: this.dialogId
				});
			},
			getEmitter() {
				return this.$Bitrix.eventEmitter;
			},
			loc(phraseCode) {
				return this.$Bitrix.Loc.getMessage(phraseCode);
			},
			// the plural forms have no counterpart on $Bitrix.Loc
			locPlural(phraseCode, count) {
				return main_core.Loc.getMessagePlural(phraseCode, count, {
					'#COUNT#': String(count)
				}) ?? '';
			}
		},
		// The last row of the info block, built like the rows above it. It stays a button where its
		// neighbours are plain divs: the row opens the thread list of the chat and takes its name from
		// what it shows - the title plus the spelled-out unread count.
		// The right slot has two mutually exclusive states: the counter of the new replies, or, when
		// everything is read, the chevron.
		template: `
		<button
			type="button"
			class="bx-im-sidebar-thread-list-preview__container"
			:aria-label="buttonLabel"
			data-testid="im-sidebar-thread-list-preview"
			@click="onClick"
		>
			<span class="bx-im-sidebar-thread-list-preview__title-container">
				<BIcon
					class="bx-im-sidebar-thread-list-preview__icon"
					:name="Outline.THREADS"
					:size="ICON_SIZE"
				/>
				<span class="bx-im-sidebar-thread-list-preview__title-text">
					{{ loc('IM_SIDEBAR_THREAD_LIST_TITLE') }}
				</span>
			</span>
			<span class="bx-im-sidebar-thread-list-preview__counter-container">
				<span
					v-if="counter > 0"
					class="bx-im-sidebar-thread-list-preview__counter"
					aria-hidden="true"
					data-testid="im-sidebar-thread-list-preview-counter"
				>{{ counterText }}</span>
				<BIcon
					v-else
					class="bx-im-sidebar-thread-list-preview__chevron"
					:name="Outline.CHEVRON_RIGHT_L"
					:size="ICON_SIZE"
				/>
			</span>
		</button>
	`
	};

	// @vue/component
	const InfoPreview = {
		name: 'InfoPreview',
		components: {
			ChatDescription,
			ChatLinks,
			ChatFavourites,
			ChatShared,
			CollabV2Info,
			ThreadListPreview
		},
		props: {
			dialogId: {
				type: String,
				required: true
			}
		},
		computed: {
			user() {
				return this.$store.getters['users/get'](this.dialogId, true);
			},
			dialog() {
				return this.$store.getters['chats/get'](this.dialogId, true);
			},
			isUser() {
				return this.dialog.type === im_v2_const.ChatType.user;
			},
			isSelfChat() {
				return this.isUser && this.user.id === im_v2_application_core.Core.getUserId();
			},
			isUserOrBot() {
				return this.isUser && [im_v2_const.UserType.bot, im_v2_const.UserType.user].includes(this.user.type);
			},
			showCollabV2Info() {
				return this.dialog.type === im_v2_const.ChatType.collab && im_v2_lib_feature.FeatureManager.isFeatureAvailable(im_v2_lib_feature.Feature.isCollabV2Available);
			},
			showSharedChats() {
				const sidebarConfig = im_v2_lib_sidebar.SidebarManager.getInstance().getConfig(this.dialogId);
				const isSharedChatsEnabled = sidebarConfig.areSharedChatsEnabled();
				return isSharedChatsEnabled && this.isUserOrBot && !this.isSelfChat;
			},
			// The set of chats that carry threads is decided by the server and arrives in canHaveThreads:
			// the client keeps no type list of its own. Channels are excluded there, so the channel family
			// keeps its comments and never gets the row.
			showThreadList() {
				return im_v2_lib_channel.ThreadManager.areThreadsAvailable(this.dialogId);
			}
		},
		template: `
		<div class="bx-im-sidebar-info-preview__container">
			<CollabV2Info
				v-if="showCollabV2Info"
				:key="dialogId"
				:dialogId="dialogId"
			/>
			<ChatDescription
				v-else
				:dialogId="dialogId"
			/>
			<ChatFavourites :dialogId="dialogId" />
			<ChatLinks :dialogId="dialogId" />
			<ChatShared
				v-if="showSharedChats"
				:dialogId="dialogId"
			/>
			<ThreadListPreview
				v-if="showThreadList"
				:dialogId="dialogId"
			/>
		</div>
	`
	};

	// @vue/component
	const FilePreviewItem = {
		name: 'FilePreviewItem',
		directives: {
			lazyload: ui_vue3_directives_lazyload.lazyload
		},
		props: {
			fileItem: {
				type: Object,
				required: true
			}
		},
		computed: {
			sidebarFileItem() {
				return this.fileItem;
			},
			file() {
				return this.$store.getters['files/get'](this.sidebarFileItem.fileId, true);
			},
			previewImageStyles() {
				if (!this.hasPreview) {
					return {};
				}
				return {
					backgroundImage: `url('${this.file.urlPreview}')`
				};
			},
			hasPreview() {
				return this.file.urlPreview !== '';
			},
			fileShortName() {
				const NAME_MAX_LENGTH = 22;
				return im_v2_lib_utils.Utils.file.getShortFileName(this.file.name, NAME_MAX_LENGTH);
			},
			viewerAttributes() {
				return im_v2_lib_utils.Utils.file.getViewerDataAttributes({
					viewerAttributes: this.file.viewerAttrs,
					previewImageSrc: this.imageSrc,
					context: im_v2_const.FileViewerContext.sidebarMain
				});
			},
			isImage() {
				return this.file.type === 'image';
			},
			isVideo() {
				return this.file.type === 'video';
			},
			isAudio() {
				return this.file.type === 'audio';
			},
			fileIconClass() {
				return `ui-icon ui-icon-file-${this.file.icon}`;
			},
			isViewerAvailable() {
				return Object.keys(this.viewerAttributes).length > 0;
			},
			imageSrc() {
				const isAnimation = ['gif', 'webp'].includes(this.file.extension);
				return isAnimation ? this.file.urlShow : this.file.urlPreview;
			}
		},
		methods: {
			download() {
				if (this.isViewerAvailable) {
					return;
				}
				window.open(this.file.urlDownload, '_blank');
			}
		},
		template: `
		<div
			class="bx-im-sidebar-file-preview-item__container bx-im-sidebar-file-preview-item__scope"
			@click="download" 
			:title="file.name"
		>
			<img
				v-if="isImage"
				v-bind="viewerAttributes"
				v-lazyload
				data-lazyload-dont-hide
				:data-lazyload-src="imageSrc"
				:title="file.name"
				:alt="file.name"
				class="bx-im-sidebar-file-preview-item__preview-box"
			/>
			<div 
				v-else-if="isVideo"
				class="bx-im-sidebar-file-preview-item__preview-box bx-im-sidebar-file-preview-item__preview-video-box"
				:style="previewImageStyles"
				v-bind="viewerAttributes"
			>
				<video 
					v-if="!hasPreview" 
					:src="file.urlDownload"
					preload="metadata" 
					class="bx-im-sidebar-file-preview-item__preview-video" 
				></video>
				<div class="bx-im-sidebar-file-preview-item__preview-video-play-button"></div>
				<div class="bx-im-sidebar-file-preview-item__preview-video-play-icon"></div>
			</div>
			<div v-else-if="isAudio" v-bind="viewerAttributes" class="bx-im-sidebar-file-preview-item__preview-box">
				<div class="bx-im-sidebar-file-preview-item__preview-audio-play-button"></div>
			</div>
			<div v-else v-bind="viewerAttributes" class="bx-im-sidebar-file-preview-item__preview-box">
				<div :class="fileIconClass"><i></i></div>
			</div>
			<div class="bx-im-sidebar-file-preview-item__text">{{ fileShortName }}</div>
		</div>
	`
	};

	// @vue/component
	const DetailEmptyState = {
		name: 'DetailEmptyState',
		props: {
			title: {
				type: String,
				required: true
			},
			iconType: {
				type: String,
				required: true
			}
		},
		computed: {
			iconClass() {
				return `--${main_core.Text.toKebabCase(this.iconType)}`;
			}
		},
		template: `
		<div
			class="bx-im-sidebar-detail-empty-state__container bx-im-sidebar-detail-empty-state__scope"
			:data-testid="'im-sidebar-detail-empty-state-' + iconType"
		>
			<span class="bx-im-sidebar-detail-empty-state__icon" :class="[iconClass]"></span>
			<span class="bx-im-sidebar-detail-empty-state__text">{{ title }}</span>
		</div>
	`
	};

	// @vue/component
	const FileListPreview = {
		name: 'FileListPreview',
		components: {
			DetailEmptyState,
			FilePreviewItem
		},
		props: {
			dialogId: {
				type: String,
				required: true
			}
		},
		computed: {
			SidebarDetailBlock: () => im_v2_const.SidebarDetailBlock,
			files() {
				if (this.isMigrationFinished) {
					return this.$store.getters['sidebar/files/getLatest'](this.chatId);
				}
				return this.$store.getters['sidebar/files/getLatestUnsorted'](this.chatId);
			},
			hasFiles() {
				return this.files.length > 0;
			},
			// The preview of the block leaves some of the files of the chat out - a video note has no
			// rectangular preview to draw - so an empty preview is not an empty chat, and the panel behind
			// the block has to stay reachable either way.
			hasAnyFiles() {
				return this.$store.getters['sidebar/files/hasAnyFiles'](this.chatId);
			},
			isMigrationFinished() {
				return this.$store.state.sidebar.isFilesMigrated;
			},
			dialog() {
				return this.$store.getters['chats/get'](this.dialogId, true);
			},
			chatId() {
				return this.dialog.chatId;
			}
		},
		methods: {
			onOpenDetail() {
				if (!this.hasAnyFiles) {
					return;
				}
				const panel = this.isMigrationFinished ? im_v2_const.SidebarDetailBlock.file : im_v2_const.SidebarDetailBlock.fileUnsorted;
				this.getEmitter().emit(im_v2_const.EventType.sidebar.open, {
					panel,
					dialogId: this.dialogId
				});
			},
			getEmitter() {
				return this.$Bitrix.eventEmitter;
			}
		},
		template: `
		<div class="bx-im-sidebar-file-preview__scope" data-testid="im-sidebar-file-list">
			<div class="bx-im-sidebar-file-preview__container">
				<div
					class="bx-im-sidebar-file-preview__header_container"
					:class="[hasAnyFiles ? '--active': '']"
					data-testid="im-sidebar-file-list-header"
					@click="onOpenDetail"
				>
					<span class="bx-im-sidebar-file-preview__title-text">
						{{ $Bitrix.Loc.getMessage('IM_SIDEBAR_MEDIA_DETAIL_TITLE') }}
					</span>
					<div
						v-if="hasAnyFiles"
						class="bx-im-sidebar__forward-icon"
						data-testid="im-sidebar-file-list-forward-icon"
					></div>
				</div>
				<div v-if="hasFiles" class="bx-im-sidebar-file-preview__files-container">
					<FilePreviewItem v-for="file in files" :fileItem="file" />
				</div>
				<DetailEmptyState
					v-else-if="!hasAnyFiles"
					:title="$Bitrix.Loc.getMessage('IM_SIDEBAR_MEDIA_AND_FILES_EMPTY')"
					:iconType="SidebarDetailBlock.media"
				/>
			</div>
		</div>
	`
	};

	class SidebarMenu extends im_v2_lib_menu.BaseMenu {
		constructor(applicationContext) {
			super();
			this.id = 'im-sidebar-context-menu';
			const {
				emitter
			} = applicationContext;
			this.emitter = emitter;
		}
		getMenuOptions() {
			return {
				...super.getMenuOptions(),
				className: this.getMenuClassName()
			};
		}
		getOpenContextMessageItem() {
			if (!this.context.messageId || this.context.messageId === 0) {
				return null;
			}
			return {
				title: main_core.Loc.getMessage('IM_SIDEBAR_MENU_GO_TO_CONTEXT_MESSAGE'),
				dataset: {
					testid: 'im-sidebar-menu-go-to-message'
				},
				onClick: () => {
					this.emitter.emit(im_v2_const.EventType.dialog.goToMessageContext, {
						messageId: this.context.messageId,
						dialogId: this.context.dialogId
					});
					this.menuInstance.close();
				}
			};
		}
		getCopyLinkItem(title) {
			if (!BX.clipboard.isCopySupported()) {
				return null;
			}
			return {
				title,
				onClick: () => {
					if (BX.clipboard.copy(this.context.source)) {
						im_v2_lib_notifier.Notifier.onCopyLinkComplete();
					}
					this.menuInstance.close();
				}
			};
		}
		canDeleteOwnItem(authorId) {
			if (authorId !== this.getCurrentUserId()) {
				return false;
			}
			return im_v2_lib_permission.PermissionManager.getInstance().canPerformActionByRole(im_v2_const.ActionByRole.deleteOwnMessage, this.context.dialogId);
		}
	}

	class TaskManager {
		constructor() {
			this.store = im_v2_application_core.Core.getStore();
			this.restClient = im_v2_application_core.Core.getRestClient();
		}
		delete({
			id,
			chatId
		}) {
			this.store.dispatch('sidebar/tasks/delete', {
				chatId,
				id
			});
			const queryParams = {
				LINK_ID: id
			};
			this.restClient.callMethod(im_v2_const.RestMethod.imChatTaskDelete, queryParams).catch(error => {
				console.error('Im.Sidebar: error deleting task', error);
			});
		}
	}

	class TaskMenu extends SidebarMenu {
		constructor(applicationContext) {
			super(applicationContext);
			this.id = 'im-sidebar-context-menu';
			this.taskManager = new TaskManager();
		}
		getMenuItems() {
			return [this.getOpenContextMessageItem(), this.getCopyLinkItem(main_core.Loc.getMessage('IM_SIDEBAR_MENU_COPY_TASK_LINK')), this.getDeleteItem()];
		}
		getDeleteItem() {
			return {
				title: main_core.Loc.getMessage('IM_SIDEBAR_MENU_DELETE_TASK_CONNECTION'),
				onClick: function () {
					this.taskManager.delete(this.context.task);
					this.menuInstance.close();
				}.bind(this)
			};
		}
	}

	// @vue/component
	const TaskItem = {
		name: 'TaskItem',
		components: {
			ChatAvatar: im_v2_component_elements_avatar.ChatAvatar,
			AvatarSize: im_v2_component_elements_avatar.AvatarSize
		},
		props: {
			task: {
				type: Object,
				required: true
			},
			searchQuery: {
				type: String,
				default: ''
			}
		},
		emits: ['contextMenuClick'],
		data() {
			return {
				showContextButton: false
			};
		},
		computed: {
			AvatarSize: () => im_v2_component_elements_avatar.AvatarSize,
			taskItem() {
				return this.task;
			},
			taskTitle() {
				if (this.searchQuery.length === 0) {
					return main_core.Text.encode(this.taskItem.task.title);
				}
				return im_v2_lib_textHighlighter.highlightText(main_core.Text.encode(this.taskItem.task.title), this.searchQuery);
			},
			taskAuthorDialogId() {
				return this.taskItem.task.creatorId.toString();
			},
			taskResponsibleDialogId() {
				return this.taskItem.task.responsibleId.toString();
			},
			taskDeadlineText() {
				const statusToShow = main_core.Type.isStringFilled(this.taskItem.task.state) ? this.taskItem.task.state : this.taskItem.task.statusTitle;
				return im_v2_lib_utils.Utils.text.convertHtmlEntities(statusToShow);
			},
			taskBackgroundColorClass() {
				if (this.taskItem.task.status === 5) {
					return '--completed';
				}
				return '';
			},
			statusColorClass() {
				if (!this.taskItem.task.color || !ui_label.LabelColor[this.taskItem.task.color.toUpperCase()]) {
					return '';
				}
				return `ui-label-${this.taskItem.task.color.toLowerCase()}`;
			}
		},
		methods: {
			onTaskClick() {
				BX.SidePanel.Instance.open(this.taskItem.task.source, {
					cacheable: false
				});
			},
			onContextMenuClick(event) {
				this.$emit('contextMenuClick', {
					task: this.taskItem,
					source: this.taskItem.task.source,
					messageId: this.taskItem.messageId
				}, event.currentTarget);
			}
		},
		template: `
		<div 
			class="bx-im-sidebar-task-item__container bx-im-sidebar-task-item__scope" 
			:class="taskBackgroundColorClass"
			@mouseover="showContextButton = true"
			@mouseleave="showContextButton = false"
		>
			<div class="bx-im-sidebar-task-item__content" @click="onTaskClick">
				<div class="bx-im-sidebar-task-item__header-text" :title="taskTitle" v-html="taskTitle"></div>
				<div class="bx-im-sidebar-task-item__detail-container">
					<ChatAvatar 
						:size="AvatarSize.XS"
						:avatarDialogId="taskAuthorDialogId"
					/>
					<div class="bx-im-sidebar-task-item__forward-small-icon bx-im-sidebar__forward-small-icon"></div>
					<ChatAvatar 
						:avatarDialogId="taskResponsibleDialogId"
						:size="AvatarSize.XS" 
					/>
					<div class="bx-im-sidebar-task-item__status-text" :class="statusColorClass">
						{{taskDeadlineText}}
					</div>
				</div>
			</div>
			<button 
				v-if="showContextButton"
				class="bx-im-messenger__context-menu-icon" 
				@click="onContextMenuClick"
			></button>
		</div>
	`
	};

	// @vue/component
	const TaskListPreview = {
		name: 'TaskListPreview',
		components: {
			DetailEmptyState,
			TaskItem,
			ChatButton: im_v2_component_elements_button.ChatButton
		},
		props: {
			dialogId: {
				type: String,
				required: true
			}
		},
		computed: {
			SidebarDetailBlock: () => im_v2_const.SidebarDetailBlock,
			ButtonSize: () => im_v2_component_elements_button.ButtonSize,
			ButtonColor: () => im_v2_component_elements_button.ButtonColor,
			firstTask() {
				return this.$store.getters['sidebar/tasks/get'](this.chatId)[0];
			},
			showAddButton() {
				return im_v2_lib_entityCreator.EntityCreator.canCreateTaskForChat(this.dialogId);
			},
			dialog() {
				return this.$store.getters['chats/get'](this.dialogId, true);
			},
			chatId() {
				return this.dialog.chatId;
			},
			addButtonColor() {
				return this.ButtonColor.PrimaryLight;
			}
		},
		created() {
			this.contextMenu = new TaskMenu({
				emitter: this.getEmitter()
			});
		},
		beforeUnmount() {
			this.contextMenu.destroy();
		},
		methods: {
			getEntityCreator() {
				return new im_v2_lib_entityCreator.EntityCreator(this.chatId);
			},
			onAddClick() {
				im_v2_lib_analytics.Analytics.getInstance().chatEntities.onCreateTaskFromSidebarClick(this.dialogId);
				void this.getEntityCreator().createTaskForChat();
			},
			onOpenDetail() {
				if (!this.firstTask) {
					return;
				}
				this.getEmitter().emit(im_v2_const.EventType.sidebar.open, {
					panel: im_v2_const.SidebarDetailBlock.task,
					dialogId: this.dialogId
				});
			},
			onContextMenuClick(event, target) {
				const item = {
					...event,
					dialogId: this.dialogId
				};
				this.contextMenu.openMenu(item, target);
			},
			getEmitter() {
				return this.$Bitrix.eventEmitter;
			},
			loc(phraseCode) {
				return this.$Bitrix.Loc.getMessage(phraseCode);
			}
		},
		template: `
		<div class="bx-im-sidebar-task-list-preview__scope">
			<div class="bx-im-sidebar-task-list-preview__container">
				<div 
					class="bx-im-sidebar-task-list-preview__header_container"
					:class="[firstTask ? '--active': '']"
					@click="onOpenDetail"
				>
					<div class="bx-im-sidebar-task-list-preview__title">
						<span class="bx-im-sidebar-task-list-preview__title-text">
							{{ loc('IM_SIDEBAR_TASK_DETAIL_TITLE') }}
						</span>
						<div v-if="firstTask" class="bx-im-sidebar__forward-icon"></div>
					</div>
					<transition name="add-button">
						<ChatButton
							v-if="showAddButton"
							:text="loc('IM_SIDEBAR_ADD_BUTTON_TEXT')"
							:size="ButtonSize.S"
							:color="addButtonColor"
							:isRounded="true"
							:isUppercase="false"
							icon="plus"
							@click="onAddClick"
							class="bx-im-sidebar-task-list-preview__title-button"
							data-testid="im-sidebar-task-list-add-button"
						/>
					</transition>
				</div>
				<TaskItem 
					v-if="firstTask"
					:task="firstTask"
					@contextMenuClick="onContextMenuClick"
				/>
				<DetailEmptyState 
					v-else 
					:title="loc('IM_SIDEBAR_TASKS_EMPTY')"
					:iconType="SidebarDetailBlock.task"
				/>
			</div>
		</div>
	`
	};

	// @vue/component
	const MarketItem = {
		name: 'MarketItem',
		props: {
			item: {
				type: Object,
				required: true
			}
		},
		computed: {
			marketItem() {
				return this.item;
			},
			iconClass() {
				return `fa ${this.marketItem.options.iconName}`;
			},
			iconColor() {
				return this.marketItem.options.color;
			}
		},
		template: `
		<div class="bx-im-sidebar-market-preview-item__container bx-im-sidebar-market-preview-item__scope">
			<div class="bx-im-sidebar-market-preview-item__icon-container" :style="{backgroundColor: iconColor}">
				<i :class="iconClass" aria-hidden="true"></i>
			</div>
			<div class="bx-im-sidebar-market-preview-item__title-container" :title="marketItem.title">
				{{ marketItem.title }}
			</div>
		</div>
	`
	};

	// @vue/component
	const MarketAppListPreview = {
		name: 'MarketAppListPreview',
		components: {
			MarketItem
		},
		props: {
			dialogId: {
				type: String,
				required: true
			}
		},
		emits: ['openDetail'],
		computed: {
			marketMenuItems() {
				return im_v2_lib_market.MarketManager.getInstance().getAvailablePlacementsByType(im_v2_const.PlacementType.sidebar, this.dialogId);
			}
		},
		methods: {
			onMarketItemClick(entityId) {
				this.getEmitter().emit(im_v2_const.EventType.sidebar.open, {
					panel: im_v2_const.SidebarDetailBlock.market,
					dialogId: this.dialogId,
					entityId
				});
			},
			getEmitter() {
				return this.$Bitrix.eventEmitter;
			},
			loc(phraseCode) {
				return this.$Bitrix.Loc.getMessage(phraseCode);
			}
		},
		template: `
		<div class="bx-im-sidebar-market-preview__scope bx-im-sidebar-market-preview__container">
			<div class="bx-im-sidebar-market-preview__header_container">
				<div class="bx-im-sidebar-market-preview__title">
					<span class="bx-im-sidebar-market-preview__title-text">
						{{ loc('IM_SIDEBAR_MARKET_DETAIL_TITLE') }}
					</span>
				</div>
			</div>
			<MarketItem 
				v-for="item in marketMenuItems" 
				:key="item.id"
				:item="item"
				@click="onMarketItemClick(item.id)"
			/>
		</div>
	`
	};

	class MeetingManager {
		constructor() {
			this.store = im_v2_application_core.Core.getStore();
			this.restClient = im_v2_application_core.Core.getRestClient();
		}
		delete({
			id,
			chatId
		}) {
			this.store.dispatch('sidebar/meetings/delete', {
				chatId,
				id
			});
			const queryParams = {
				LINK_ID: id
			};
			this.restClient.callMethod(im_v2_const.RestMethod.imChatCalendarDelete, queryParams).catch(error => {
				console.error('Im.Sidebar: error deleting meeting', error);
			});
		}
	}

	class MeetingMenu extends SidebarMenu {
		constructor(applicationContext) {
			super(applicationContext);
			this.id = 'im-sidebar-context-menu';
			this.meetingManager = new MeetingManager();
		}
		getMenuItems() {
			return [this.getOpenContextMessageItem(), this.getCopyLinkItem(main_core.Loc.getMessage('IM_SIDEBAR_MENU_COPY_MEETING_LINK')), this.getDeleteItem()];
		}
		getDeleteItem() {
			return {
				title: main_core.Loc.getMessage('IM_SIDEBAR_MENU_DELETE_MEETING_CONNECTION'),
				onClick: function () {
					this.meetingManager.delete(this.context.meeting);
					this.menuInstance.close();
				}.bind(this)
			};
		}
	}

	// @vue/component
	const MeetingItem = {
		name: 'MeetingItem',
		props: {
			meeting: {
				type: Object,
				required: true
			},
			searchQuery: {
				type: String,
				default: ''
			}
		},
		emits: ['contextMenuClick'],
		data() {
			return {
				showContextButton: false
			};
		},
		computed: {
			meetingItem() {
				return this.meeting;
			},
			title() {
				if (this.searchQuery.length === 0) {
					return main_core.Text.encode(this.meetingItem.meeting.title);
				}
				return im_v2_lib_textHighlighter.highlightText(main_core.Text.encode(this.meetingItem.meeting.title), this.searchQuery);
			},
			date() {
				const meetingDate = this.meetingItem.meeting.dateFrom;
				return im_v2_lib_dateFormatter.DateFormatter.formatByTemplate(meetingDate, im_v2_lib_dateFormatter.DateTemplate.meeting);
			},
			day() {
				return this.meetingItem.meeting.dateFrom.getDate().toString();
			},
			monthShort() {
				return main_date.DateTimeFormat.format('M', this.meetingItem.meeting.dateFrom);
			},
			isActive() {
				return this.meetingItem.meeting.dateFrom.getTime() > Date.now();
			}
		},
		methods: {
			onMeetingClick() {
				// todo replace this call to something
				new (window.top.BX || window.BX).Calendar.SliderLoader(this.meetingItem.meeting.id).show();
			},
			onContextMenuClick(event) {
				this.$emit('contextMenuClick', {
					meeting: this.meetingItem,
					source: this.meetingItem.meeting.source,
					messageId: this.meetingItem.messageId
				}, event.currentTarget);
			}
		},
		template: `
		<div 
			class="bx-im-sidebar-meeting-item__container bx-im-sidebar-meeting-item__scope"
			@mouseover="showContextButton = true"
			@mouseleave="showContextButton = false"
		>
			<div 
				class="bx-im-sidebar-meeting-item__icon-container"
				:class="[isActive ? '--active' : '--inactive']"
			>
				<div class="bx-im-sidebar-meeting-item__day-text">{{ day }}</div>
				<div class="bx-im-sidebar-meeting-item__month-text">{{ monthShort }}</div>
			</div>
			<div class="bx-im-sidebar-meeting-item__content-container" @click="onMeetingClick">
				<div class="bx-im-sidebar-meeting-item__content">
					<div class="bx-im-sidebar-meeting-item__title" :title="title" v-html="title"></div>
					<div class="bx-im-sidebar-meeting-item__date">{{ date }}</div>
				</div>
			</div>
			<button 
				v-if="showContextButton"
				class="bx-im-messenger__context-menu-icon" 
				@click="onContextMenuClick"
			></button>
		</div>
	`
	};

	// @vue/component
	const MeetingListPreview = {
		name: 'MeetingListPreview',
		components: {
			MeetingItem,
			DetailEmptyState,
			ChatButton: im_v2_component_elements_button.ChatButton
		},
		props: {
			dialogId: {
				type: String,
				required: true
			}
		},
		computed: {
			SidebarDetailBlock: () => im_v2_const.SidebarDetailBlock,
			ButtonSize: () => im_v2_component_elements_button.ButtonSize,
			ButtonColor: () => im_v2_component_elements_button.ButtonColor,
			firstMeeting() {
				return this.$store.getters['sidebar/meetings/get'](this.chatId)[0];
			},
			showAddButton() {
				return im_v2_lib_entityCreator.EntityCreator.canCreateMeetingForChat(this.dialogId);
			},
			dialog() {
				return this.$store.getters['chats/get'](this.dialogId, true);
			},
			chatId() {
				return this.dialog.chatId;
			},
			addButtonColor() {
				return this.ButtonColor.PrimaryLight;
			}
		},
		created() {
			this.contextMenu = new MeetingMenu({
				emitter: this.getEmitter()
			});
		},
		beforeUnmount() {
			this.contextMenu.destroy();
		},
		methods: {
			getEntityCreator() {
				return new im_v2_lib_entityCreator.EntityCreator(this.chatId);
			},
			onAddClick() {
				im_v2_lib_analytics.Analytics.getInstance().chatEntities.onCreateEventFromSidebarClick(this.dialogId);
				void this.getEntityCreator().createMeetingForChat();
			},
			onOpenDetail() {
				if (!this.firstMeeting) {
					return;
				}
				this.getEmitter().emit(im_v2_const.EventType.sidebar.open, {
					panel: im_v2_const.SidebarDetailBlock.meeting,
					dialogId: this.dialogId
				});
			},
			onContextMenuClick(event, target) {
				const item = {
					...event,
					dialogId: this.dialogId
				};
				this.contextMenu.openMenu(item, target);
			},
			getEmitter() {
				return this.$Bitrix.eventEmitter;
			},
			loc(phraseCode) {
				return this.$Bitrix.Loc.getMessage(phraseCode);
			}
		},
		template: `
		<div class="bx-im-sidebar-meeting-preview__scope">
			<div class="bx-im-sidebar-meeting-preview__container">
				<div
					class="bx-im-sidebar-meeting-preview__header_container"
					:class="[firstMeeting ? '--active': '']"
					@click="onOpenDetail"
				>
					<div class="bx-im-sidebar-meeting-preview__title">
						<span class="bx-im-sidebar-meeting-preview__title-text">
							{{ loc('IM_SIDEBAR_MEETING_DETAIL_TITLE') }}
						</span>
						<div v-if="firstMeeting" class="bx-im-sidebar__forward-icon"></div>
					</div>
					<transition name="add-button">
						<ChatButton
							v-if="showAddButton"
							:text="loc('IM_SIDEBAR_ADD_BUTTON_TEXT')"
							:size="ButtonSize.S"
							:color="addButtonColor"
							:isRounded="true"
							:isUppercase="false"
							icon="plus"
							@click="onAddClick"
							class="bx-im-sidebar-meeting-preview__title-button"
							data-testid="im-sidebar-meeting-list-add-button"
						/>
					</transition>
				</div>
				<MeetingItem v-if="firstMeeting" :meeting="firstMeeting" @contextMenuClick="onContextMenuClick"/>
				<DetailEmptyState
					v-else
					:title="loc('IM_SIDEBAR_MEETINGS_EMPTY')"
					:iconType="SidebarDetailBlock.meeting"
				/>
			</div>
		</div>
	`
	};

	// @vue/component
	const MuteChat = {
		name: 'MuteChat',
		directives: {
			hint: ui_vue3_directives_hint.hint
		},
		components: {
			Toggle: im_v2_component_elements_toggle.Toggle
		},
		props: {
			dialogId: {
				type: String,
				required: true
			}
		},
		computed: {
			ToggleSize: () => im_v2_component_elements_toggle.ToggleSize,
			dialog() {
				return this.$store.getters['chats/get'](this.dialogId, true);
			},
			canBeMuted() {
				return im_v2_lib_permission.PermissionManager.getInstance().canPerformActionByRole(im_v2_const.ActionByRole.mute, this.dialogId);
			},
			hintMuteNotAvailable() {
				if (this.canBeMuted) {
					return null;
				}
				return {
					text: this.$Bitrix.Loc.getMessage('IM_SIDEBAR_MUTE_NOT_AVAILABLE'),
					popupOptions: {
						angle: true,
						targetContainer: document.body,
						offsetLeft: 141,
						offsetTop: -10,
						bindOptions: {
							position: 'top'
						}
					}
				};
			}
		},
		methods: {
			getChatService() {
				if (!this.chatService) {
					this.chatService = new im_v2_provider_service_chat.ChatService();
				}
				return this.chatService;
			},
			muteActionHandler() {
				if (!this.canBeMuted) {
					return;
				}
				if (this.dialog.isMuted) {
					this.getChatService().unmuteChat(this.dialogId);
				} else {
					this.getChatService().muteChat(this.dialogId);
				}
			},
			loc(phraseCode) {
				return this.$Bitrix.Loc.getMessage(phraseCode);
			}
		},
		template: `
		<div
			class="bx-im-sidebar-mute-chat__container"
			:class="{'--not-active': !canBeMuted}"
			v-hint="hintMuteNotAvailable"
		>
			<div class="bx-im-sidebar-mute-chat__title">
				<div class="bx-im-sidebar-mute-chat__title-text bx-im-sidebar-mute-chat__icon">
					{{ loc('IM_SIDEBAR_ENABLE_NOTIFICATION_TITLE_2') }}
				</div>
				<Toggle :size="ToggleSize.M" :isEnabled="!dialog.isMuted" @click="muteActionHandler" />
			</div>
		</div>
	`
	};

	// @vue/component
	const AutoDelete = {
		name: 'AutoDelete',
		components: {
			Toggle: im_v2_component_elements_toggle.Toggle,
			AutoDeleteHint: im_v2_component_elements_autoDelete.AutoDeleteHint,
			AutoDeleteDropdown: im_v2_component_elements_autoDelete.AutoDeleteDropdown,
			AutoDeletePopup: im_v2_component_elements_autoDelete.AutoDeletePopup
		},
		props: {
			dialogId: {
				type: String,
				required: true
			}
		},
		data() {
			return {
				showHint: false,
				showPopup: false
			};
		},
		computed: {
			ToggleSize: () => im_v2_component_elements_toggle.ToggleSize,
			dialog() {
				return this.$store.getters['chats/get'](this.dialogId, true);
			},
			chatId() {
				return this.dialog.chatId;
			},
			autoDeleteDelayInHours() {
				return this.$store.getters['chats/autoDelete/getDelay'](this.chatId);
			},
			isAutoDeleteFeatureEnabled() {
				return im_v2_lib_feature.FeatureManager.isFeatureAvailable(im_v2_lib_feature.Feature.messagesAutoDeleteEnabled);
			},
			isAutoDeleteAllowed() {
				return im_v2_lib_autoDelete.AutoDeleteManager.isAutoDeleteAllowed(this.dialogId);
			},
			isBot() {
				const user = this.$store.getters['users/get'](this.dialogId, true);
				return user.type === im_v2_const.UserType.bot;
			},
			isAutoDeleteAvailableByChatType() {
				const NoAutoDeleteChatTypes = [im_v2_const.ChatType.copilot, im_v2_const.ChatType.lines, im_v2_const.ChatType.videoconf, ...im_v2_lib_channel.ChannelManager.getChannelTypes()];
				if (NoAutoDeleteChatTypes.includes(this.dialog.type)) {
					return false;
				}
				return !this.isBot;
			},
			isAutoDeleteActive() {
				return this.autoDeleteDelayInHours > 0;
			}
		},
		methods: {
			getChatService() {
				if (!this.chatService) {
					this.chatService = new im_v2_provider_service_chat.ChatService();
				}
				return this.chatService;
			},
			changeAutoDeleteActionHandler() {
				if (!this.isAutoDeleteAllowed) {
					this.showHint = true;
					return;
				}
				if (this.isAutoDeleteActive) {
					this.updateAutoDeleteDelay(im_v2_const.AutoDeleteDelay.Off);
					return;
				}
				if (!this.isAutoDeleteFeatureEnabled) {
					im_v2_lib_feature.TariffManager.messagesAutoDelete.openFeatureSlider();
					return;
				}
				this.showPopup = true;
			},
			updateAutoDeleteDelay(delay) {
				this.getChatService().setMessagesAutoDeleteDelay(this.dialogId, delay);
			},
			loc(phraseCode) {
				return this.$Bitrix.Loc.getMessage(phraseCode);
			},
			onAutoDeleteDelayChange(delay) {
				this.updateAutoDeleteDelay(delay);
				this.$emit('close');
			},
			onDropDownClick(event) {
				if (this.isAutoDeleteAllowed) {
					return;
				}
				event.stopPropagation();
				this.showHint = true;
			}
		},
		template: `
		<div
			v-if="isAutoDeleteAvailableByChatType"
			class="bx-im-sidebar-auto-delete__container"
			ref="auto-delete"
		>
			<div class="bx-im-sidebar-auto-delete__title bx-im-sidebar-auto-delete__icon">
				<div
					:title="loc('IM_SIDEBAR_ENABLE_AUTODELETE_TITLE')"
					class="bx-im-sidebar-auto-delete__title-text --ellipsis"
				>
					{{ loc('IM_SIDEBAR_ENABLE_AUTODELETE_TITLE') }}
				</div>
				<Toggle
					:size="ToggleSize.M"
					:isEnabled="isAutoDeleteActive"
					:disabled="!isAutoDeleteAllowed"
					@click="changeAutoDeleteActionHandler"
				/>
			</div>
			<AutoDeleteDropdown
				:currentDelay="autoDeleteDelayInHours"
				@delayChange="updateAutoDeleteDelay"
				@click.capture="onDropDownClick"
			/>
			<AutoDeleteHint 
				v-if="showHint"
				:bindElement="$refs['auto-delete']" 
				@close="showHint = false"
			/>
			<AutoDeletePopup
				v-if="showPopup"
				:autoDeleteDelay="autoDeleteDelayInHours"
				@close="showPopup = false"
				@autoDeleteDelayChange="onAutoDeleteDelayChange"
			/>
		</div>
	`
	};

	// @vue/component
	const ChatMembersAvatars = {
		name: 'ChatMembersAvatars',
		components: {
			ChatAvatar: im_v2_component_elements_avatar.ChatAvatar,
			ChatButton: im_v2_component_elements_button.ChatButton,
			AddToChat: im_v2_component_entitySelector.AddToChat
		},
		props: {
			dialogId: {
				type: String,
				required: true
			},
			showMembers: {
				type: Boolean,
				default: true
			}
		},
		data() {
			return {
				showAddToChatPopup: false
			};
		},
		computed: {
			AvatarSize: () => im_v2_component_elements_avatar.AvatarSize,
			ButtonSize: () => im_v2_component_elements_button.ButtonSize,
			ButtonColor: () => im_v2_component_elements_button.ButtonColor,
			dialog() {
				return this.$store.getters['chats/get'](this.dialogId, true);
			},
			chatId() {
				return this.dialog.chatId;
			},
			dialogIds() {
				const PREVIEW_USERS_COUNT = 4;
				const userIds = this.$store.getters['sidebar/members/get'](this.chatId);
				return userIds.map(id => id.toString()).slice(0, PREVIEW_USERS_COUNT);
			},
			canSeeMembers() {
				return im_v2_lib_permission.PermissionManager.getInstance().canPerformActionByRole(im_v2_const.ActionByRole.userList, this.dialogId);
			},
			canInviteMembers() {
				return im_v2_lib_permission.PermissionManager.getInstance().canManageUsersAdd(this.dialogId);
			},
			usersInChatCount() {
				return this.dialog.userCounter;
			},
			moreUsersCount() {
				return Math.max(this.usersInChatCount - this.dialogIds.length, 0);
			},
			isCollab() {
				return this.dialog.type === im_v2_const.ChatType.collab;
			},
			addUsersButtonColor() {
				if (this.isCollab && im_v2_lib_collab.CollabManager.shouldUseAccentColor(this.dialog)) {
					return this.ButtonColor.Collab;
				}
				return this.ButtonColor.PrimaryLight;
			},
			addMembersPopupComponent() {
				return this.isCollab ? im_v2_component_entitySelector.AddToCollab : im_v2_component_entitySelector.AddToChat;
			}
		},
		methods: {
			onOpenUsers() {
				this.getEmitter().emit(im_v2_const.EventType.sidebar.open, {
					panel: im_v2_const.SidebarDetailBlock.members,
					dialogId: this.dialogId
				});
			},
			onOpenInvitePopup() {
				im_v2_lib_analytics.Analytics.getInstance().userAdd.onChatSidebarClick(this.dialogId);
				this.showAddToChatPopup = true;
			},
			getEmitter() {
				return this.$Bitrix.eventEmitter;
			},
			loc(phraseCode) {
				return this.$Bitrix.Loc.getMessage(phraseCode);
			}
		},
		template: `
		<div class="bx-im-sidebar-chat-members-avatars__container">
			<div v-if="canSeeMembers && showMembers" class="bx-im-sidebar-chat-members-avatars__members" @click="onOpenUsers">
				<div class="bx-im-sidebar-chat-members-avatars__avatars" >
					<ChatAvatar
						v-for="id in dialogIds"
						:size="AvatarSize.S"
						:avatarDialogId="id"
						:contextDialogId="dialogId"
						class="bx-im-sidebar-chat-members-avatars__avatar"
					/>
				</div>
				<div v-if="moreUsersCount > 0" class="bx-im-sidebar-chat-members-avatars__text">
					+{{ moreUsersCount }}
				</div>
			</div>
			<div ref="add-members">
				<ChatButton
					v-if="canInviteMembers"
					:text="loc('IM_SIDEBAR_ADD_BUTTON_TEXT')"
					:size="ButtonSize.S"
					:color="addUsersButtonColor"
					:isRounded="true"
					:isUppercase="false"
					icon="plus"
					@click="onOpenInvitePopup"
				/>
			</div>
			<component
				v-if="showAddToChatPopup"
				:is="addMembersPopupComponent"
				:bindElement="$refs['add-members'] || {}"
				:dialogId="dialogId"
				:popupConfig="{offsetTop: -220, offsetLeft: -420}"
				@close="showAddToChatPopup = false"
			/>
		</div>
	`
	};

	async function copySharedLink(url, chatType) {
		try {
			await im_v2_lib_utils.Utils.text.copyToClipboard(url);
			im_v2_lib_notifier.Notifier.sharedLink.onCopyIndividualLinkComplete(chatType);
		} catch {
			im_v2_lib_notifier.Notifier.onCopyLinkError();
		}
	}

	const MenuSectionCode = {
		first: 'first',
		second: 'second'
	};
	const SharedLinkMenuMode = {
		full: 'full',
		compact: 'compact'
	};
	const SharedLinkChangeType = {
		shared: 'shared',
		guest: 'guest'
	};
	class SharedLinkMenu extends im_v2_lib_menu.BaseMenu {
		static events = {
			onChangeLink: 'onChangeLink'
		};
		constructor() {
			super();
			this.id = im_v2_const.PopupType.sharedLinkContextMenu;
		}
		getMenuOptions() {
			return {
				...super.getMenuOptions(),
				maxWidth: 262,
				angle: false
			};
		}
		getMenuItems() {
			if (this.context.mode === SharedLinkMenuMode.compact) {
				return this.#getCompactMenuItems();
			}
			return this.#getFullMenuItems();
		}
		getMenuGroups() {
			return [{
				code: MenuSectionCode.first
			}, {
				code: MenuSectionCode.second
			}];
		}
		#getCompactMenuItems() {
			if (this.#shouldShowManageGuestItems()) {
				return [this.#getCopySharedLinkItem(), this.#getCopyGuestLinkItem()];
			}
			return [this.#getCopySharedLinkItem()];
		}
		#getFullMenuItems() {
			const firstGroupItems = [this.#getCopySharedLinkItem(), this.#getChangeSharedLinkItem()];
			const secondGroupItems = [];
			if (this.#shouldShowManageGuestItems()) {
				secondGroupItems.unshift(this.#getCopyGuestLinkItem(), this.#getChangeGuestLinkItem());
			}
			return [...this.groupItems(firstGroupItems, MenuSectionCode.first), ...this.groupItems(secondGroupItems, MenuSectionCode.second)];
		}
		#getCopySharedLinkItem() {
			return {
				title: main_core.Loc.getMessage('IM_SIDEBAR_SHARED_LINK_COPY_MENU_MSGVER_1'),
				icon: ui_iconSet_api_core.Outline.LINK,
				onClick: () => {
					void copySharedLink(this.context.sharedLinkUrl, this.#getChatType());
					if (this.context.mode === SharedLinkMenuMode.compact) {
						im_v2_lib_analytics.Analytics.getInstance().chatInviteLink.onCopySharedLinkCompactMenu(this.context.dialogId);
						return;
					}
					im_v2_lib_analytics.Analytics.getInstance().chatInviteLink.onCopySharedLinkMenu(this.context.dialogId);
				}
			};
		}
		#getChangeSharedLinkItem() {
			return {
				title: main_core.Loc.getMessage('IM_SIDEBAR_SHARED_LINK_CHANGE_MENU'),
				icon: ui_iconSet_api_core.Outline.REFRESH,
				design: ui_system_menu.MenuItemDesign.Alert,
				onClick: () => {
					this.emit(SharedLinkMenu.events.onChangeLink, {
						type: SharedLinkChangeType.shared,
						code: this.context.sharedLinkCode
					});
				}
			};
		}
		#getCopyGuestLinkItem() {
			return {
				title: main_core.Loc.getMessage('IM_SIDEBAR_SHARED_GUEST_LINK_COPY_MENU'),
				icon: ui_iconSet_api_core.Outline.LINK,
				onClick: () => {
					im_v2_lib_analytics.Analytics.getInstance().guest.onCopyGuestInviteLink(this.context.dialogId);
					void copySharedLink(this.context.guestLinkUrl, this.#getChatType());
					if (this.context.mode === SharedLinkMenuMode.compact) {
						im_v2_lib_analytics.Analytics.getInstance().chatInviteLink.onCopySharedLinkCompactMenu(this.context.dialogId);
						return;
					}
					im_v2_lib_analytics.Analytics.getInstance().chatInviteLink.onCopySharedLinkMenu(this.context.dialogId);
				}
			};
		}
		#getChangeGuestLinkItem() {
			return {
				title: main_core.Loc.getMessage('IM_SIDEBAR_SHARED_LINK_CHANGE_MENU'),
				icon: ui_iconSet_api_core.Outline.REFRESH,
				design: ui_system_menu.MenuItemDesign.Alert,
				onClick: async () => {
					const confirmResult = await im_v2_lib_confirm.showUpdateGuestLinkConfirm();
					if (!confirmResult) {
						return;
					}
					this.emit(SharedLinkMenu.events.onChangeLink, {
						type: SharedLinkChangeType.guest,
						chatId: this.context.chatId
					});
				}
			};
		}
		#shouldShowManageGuestItems() {
			if (!im_v2_lib_feature.FeatureManager.isFeatureAvailable(im_v2_lib_feature.Feature.isChatWithGuestsAvailable)) {
				return false;
			}
			const permissionManager = im_v2_lib_permission.PermissionManager.getInstance();
			const canPerformActionByRole = permissionManager.canPerformActionByRole(im_v2_const.ActionByRole.manageGuestLink, this.context.dialogId);
			const canPerformActionByUserType = permissionManager.canPerformActionByUserType(im_v2_const.ActionByUserType.manageGuestLink);
			return canPerformActionByRole && canPerformActionByUserType;
		}
		#getChatType() {
			const {
				type
			} = im_v2_application_core.Core.getStore().getters['chats/get'](this.context.dialogId);
			return type;
		}
	}

	class SharedLinkService {
		async regenerate(code) {
			try {
				const {
					sharingLink
				} = await im_v2_lib_rest.runAction(im_v2_const.RestMethod.imV2ChatSharedLinkRegenerateIndividual, {
					data: {
						code
					}
				});
				void im_v2_application_core.Core.getStore().dispatch('sidebar/sharedLink/regenerate', {
					newLink: sharingLink
				});
				return sharingLink;
			} catch (error) {
				console.error('SharedLinkService: regenerate error', error);
				throw error;
			}
		}
	}

	const CHANGE_LINK_ACTIONS = {
		[SharedLinkChangeType.shared]: ({
			code
		}) => new SharedLinkService().regenerate(code),
		[SharedLinkChangeType.guest]: ({
			chatId
		}) => new im_v2_provider_service_guestInvitation.GuestInvitationService().updateLink(chatId)
	};
	const SharedLinkTitleByChatType = {
		[im_v2_const.ChatType.collab]: main_core.Loc.getMessage('IM_SIDEBAR_SHARED_LINK_DESCRIPTION_COLLAB'),
		default: main_core.Loc.getMessage('IM_SIDEBAR_SHARED_LINK_DESCRIPTION_MSGVER_1')
	};

	// @vue/component
	const SharedLink = {
		name: 'SharedLink',
		components: {
			BIcon: ui_iconSet_api_vue.BIcon
		},
		props: {
			dialogId: {
				type: String,
				required: true
			}
		},
		data() {
			return {
				isLoading: false
			};
		},
		computed: {
			OutlineIcons: () => ui_iconSet_api_vue.Outline,
			dialog() {
				return this.$store.getters['chats/get'](this.dialogId, true);
			},
			sharedLink() {
				return this.$store.getters['sidebar/sharedLink/getChatInviteLink'](this.dialog.chatId);
			},
			guestLink() {
				return this.$store.getters['sidebar/sharedLink/getGuestInviteLink'](this.dialog.chatId);
			},
			hasGuestLink() {
				return Boolean(this.guestLink);
			},
			url() {
				return this.sharedLink?.url ?? '';
			},
			title() {
				return SharedLinkTitleByChatType[this.dialog.type] ?? SharedLinkTitleByChatType.default;
			}
		},
		created() {
			this.contextMenuManager = new SharedLinkMenu();
			this.contextMenuManager.subscribe(SharedLinkMenu.events.onChangeLink, this.onChangeLink);
		},
		beforeUnmount() {
			this.contextMenuManager.destroy();
			this.contextMenuManager.unsubscribe(SharedLinkMenu.events.onChangeLink, this.onChangeLink);
		},
		methods: {
			async onChangeLink(event) {
				const {
					type,
					...data
				} = event.getData();
				this.isLoading = true;
				try {
					const newLink = await CHANGE_LINK_ACTIONS[type](data);
					if (newLink?.url) {
						await copySharedLink(newLink.url);
					} else {
						im_v2_lib_notifier.Notifier.sharedLink.onChangeLinkComplete(this.dialog.type);
					}
				} catch {
					im_v2_lib_notifier.Notifier.sharedLink.onChangeLinkError();
				} finally {
					this.isLoading = false;
				}
			},
			onContainerClick() {
				if (!this.hasGuestLink) {
					void copySharedLink(this.url, this.dialog.type);
					im_v2_lib_analytics.Analytics.getInstance().chatInviteLink.onCopySharedLink(this.dialogId);
					return;
				}
				this.contextMenuManager.openMenu(this.buildMenuContext(SharedLinkMenuMode.compact), this.$refs['icon-menu']);
			},
			showMenuPopup() {
				this.contextMenuManager.openMenu(this.buildMenuContext(SharedLinkMenuMode.full), this.$refs['icon-menu']);
			},
			buildMenuContext(mode) {
				return {
					dialogId: this.dialogId,
					chatId: this.dialog.chatId,
					mode,
					sharedLinkUrl: this.sharedLink?.url,
					sharedLinkCode: this.sharedLink?.code,
					guestLinkUrl: this.guestLink?.url
				};
			},
			loc(phraseCode) {
				return this.$Bitrix.Loc.getMessage(phraseCode);
			}
		},
		template: `
		<div @click="onContainerClick" class="bx-im-sidebar-shared-link__container --ui-context-content-dark">
			<BIcon
				class="bx-im-sidebar-shared-link__icon"
				:name="OutlineIcons.COPY"
			/>
			<div class="bx-im-sidebar-shared-link__content">
				<div class="bx-im-sidebar-shared-link__content_title">
					<div class="bx-im-sidebar-shared-link__title">{{ title }}</div>
					<div class="bx-im-sidebar-shared-link__container_icon-menu" ref="icon-menu">
						<BIcon
							class="bx-im-sidebar-shared-link__icon_menu"
							:class="{ '--disabled': isLoading }"
							:name="OutlineIcons.MORE_L"
							:hoverable="true"
							@click.stop="showMenuPopup"
						/>
					</div>
				</div>
				<div v-if="isLoading" class="bx-im-sidebar-shared-link-skeleton__container"></div>
				<div v-else class="bx-im-sidebar-shared-link-url__content --ellipsis">{{ url }}</div>
			</div>
		</div>
	`
	};

	// @vue/component
	const SettingsSeparator = {
		name: 'SettingsSeparator',
		template: `
		<div class="bx-im-sidebar-settings-separator__container"></div>
	`
	};

	// @vue/component
	const ChatPreview = {
		name: 'ChatPreview',
		components: {
			ChatAvatar: im_v2_component_elements_avatar.ChatAvatar,
			ChatTitle: im_v2_component_elements_chatTitle.ChatTitle,
			MuteChat,
			ChatMembersAvatars,
			AutoDelete,
			SharedLink,
			SettingsSeparator
		},
		props: {
			dialogId: {
				type: String,
				required: true
			}
		},
		computed: {
			AvatarSize: () => im_v2_component_elements_avatar.AvatarSize,
			sidebarConfig() {
				return im_v2_lib_sidebar.SidebarManager.getInstance().getConfig(this.dialogId);
			},
			areChatMembersEnabled() {
				return this.sidebarConfig.areChatMembersEnabled();
			},
			isAutoDeleteEnabled() {
				return this.sidebarConfig.isAutoDeleteEnabled();
			},
			isSharedLinkCopyAllowed() {
				return isSharedLinkCopyAllowed(this.dialogId);
			}
		},
		template: `
		<div class="bx-im-sidebar-main-preview__scope">
			<div class="bx-im-sidebar-main-preview-group-chat__avatar-container">
				<div class="bx-im-sidebar-main-preview-group-chat__avatar" data-testid="im-sidebar-chat-avatar">
					<ChatAvatar 
						:avatarDialogId="dialogId" 
						:size="AvatarSize.XXXL" 
					/>
				</div>
				<ChatTitle :dialogId="dialogId" :twoLine="true" class="bx-im-sidebar-main-preview-group-chat__title" />
			</div>
			<div class="bx-im-sidebar-main-preview-group-chat__chat-members">
				<ChatMembersAvatars :showMembers="areChatMembersEnabled" :dialogId="dialogId" />
			</div>
			<div class="bx-im-sidebar-main-preview-group-chat__settings">
				<template v-if="isSharedLinkCopyAllowed">
					<SharedLink :dialogId="dialogId" />
					<SettingsSeparator />
				</template>
				<MuteChat :dialogId="dialogId" />
				<AutoDelete v-if="isAutoDeleteEnabled" :dialogId="dialogId" />
			</div>
		</div>
	`
	};

	// @vue/component
	const PostPreview = {
		name: 'PostPreview',
		components: {
			ChatAvatar: im_v2_component_elements_avatar.ChatAvatar,
			ChatTitle: im_v2_component_elements_chatTitle.ChatTitle,
			MuteChat,
			ChatMembersAvatars,
			AutoDelete
		},
		props: {
			dialogId: {
				type: String,
				required: true
			}
		},
		computed: {
			AvatarSize: () => im_v2_component_elements_avatar.AvatarSize,
			dialog() {
				return this.$store.getters['chats/get'](this.dialogId, true);
			},
			postDialog() {
				return this.$store.getters['chats/getByChatId'](this.dialog.parentChatId);
			}
		},
		methods: {
			loc(phraseCode) {
				return this.$Bitrix.Loc.getMessage(phraseCode);
			}
		},
		template: `
		<div class="bx-im-sidebar-main-preview-post__scope">
			<div class="bx-im-sidebar-main-preview-post__avatar-container">
				<div class="bx-im-sidebar-main-preview-post__avatar">
					<ChatAvatar :avatarDialogId="postDialog.dialogId" :size="AvatarSize.XXXL" />
				</div>
				<div class="bx-im-sidebar-main-preview-post__title">{{ loc('IM_SIDEBAR_COMMENTS_POST_PREVIEW_TITLE') }}</div>
				<div class="bx-im-sidebar-main-preview-post__subtitle --ellipsis">{{ postDialog.name }}</div>
			</div>
			<div class="bx-im-sidebar-main-preview-post__settings">
				<!-- TODO: follow toggle -->
			</div>
		</div>
	`
	};

	// @vue/component
	const UserPreview = {
		name: 'UserPreview',
		directives: {
			hint: ui_vue3_directives_hint.hint
		},
		components: {
			ChatAvatar: im_v2_component_elements_avatar.ChatAvatar,
			ChatTitle: im_v2_component_elements_chatTitle.ChatTitle,
			ChatButton: im_v2_component_elements_button.ChatButton,
			AddToChat: im_v2_component_entitySelector.AddToChat,
			AutoDelete,
			MuteChat
		},
		props: {
			dialogId: {
				type: String,
				required: true
			}
		},
		data() {
			return {
				showAddToChatPopup: false
			};
		},
		computed: {
			AvatarSize: () => im_v2_component_elements_avatar.AvatarSize,
			ButtonSize: () => im_v2_component_elements_button.ButtonSize,
			ButtonColor: () => im_v2_component_elements_button.ButtonColor,
			userPosition() {
				return this.$store.getters['users/getPosition'](this.dialogId);
			},
			dialog() {
				return this.$store.getters['chats/get'](this.dialogId, true);
			},
			user() {
				return this.$store.getters['users/get'](this.dialogId, true);
			},
			chatId() {
				return this.dialog.chatId;
			},
			canInviteMembers() {
				const canCreateChat = im_v2_lib_permission.PermissionManager.getInstance().canPerformActionByUserType(im_v2_const.ActionByUserType.createChat);
				const canExtendChat = im_v2_lib_permission.PermissionManager.getInstance().canPerformActionByRole(im_v2_const.ActionByRole.extend, this.dialogId);
				return canCreateChat && canExtendChat;
			},
			isGuest() {
				return this.$store.getters['users/isGuest'](this.dialogId);
			},
			showInviteButton() {
				if (this.isBot || this.isGuest) {
					return false;
				}
				return this.canInviteMembers;
			},
			userLink() {
				return im_v2_lib_utils.Utils.user.getProfileLink(this.dialogId);
			},
			isBot() {
				return this.user.type === im_v2_const.UserType.bot;
			}
		},
		methods: {
			onAddClick() {
				im_v2_lib_analytics.Analytics.getInstance().userAdd.onChatSidebarClick(this.dialogId);
				this.showAddToChatPopup = true;
			}
		},
		template: `
		<div class="bx-im-sidebar-main-preview__scope">
			<div class="bx-im-sidebar-main-preview-personal-chat__avatar-container">
				<ChatAvatar
					:avatarDialogId="dialogId"
					:contextDialogId="dialogId"
					:size="AvatarSize.XXXL"
					class="bx-im-sidebar-main-preview-personal-chat__avatar"
				/>
				<a :href="userLink" target="_blank">
					<ChatTitle :dialogId="dialogId" class="bx-im-sidebar-main-preview-personal-chat__user-name" />
				</a>
				<div class="bx-im-sidebar-main-preview-personal-chat__user-position" :title="userPosition">
					{{ userPosition }}
				</div>
			</div>
			<div 
				v-if="showInviteButton" 
				class="bx-im-sidebar-main-preview-personal-chat__invite-button-container" 
				ref="add-members"
			>
				<ChatButton
					v-if="canInviteMembers"
					:text="$Bitrix.Loc.getMessage('IM_SIDEBAR_CREATE_GROUP_CHAT')"
					:size="ButtonSize.S"
					:color="ButtonColor.PrimaryLight"
					:isRounded="true"
					:isUppercase="false"
					icon="plus"
					@click="onAddClick"
				/>
			</div>
			<div class="bx-im-sidebar-main-preview-personal-chat__auto-delete-container">
				<MuteChat :dialogId="dialogId" />
				<AutoDelete :dialogId="dialogId" />
			</div>
			<AddToChat
				v-if="showAddToChatPopup"
				:bindElement="$refs['add-members'] || {}"
				:dialogId="dialogId"
				:popupConfig="{offsetTop: -220, offsetLeft: -320}"
				@close="showAddToChatPopup = false"
			/>
		</div>
	`
	};

	class CopilotService {
		#store;
		constructor() {
			this.#store = im_v2_application_core.Core.getStore();
		}
		updateRole({
			dialogId,
			newRole
		}) {
			im_v2_lib_logger.Logger.warn('CopilotService: update role', dialogId);
			const currentRole = this.#store.getters['copilot/chats/getRole'](dialogId);
			if (currentRole.code === newRole.code) {
				return Promise.resolve();
			}
			void this.#store.dispatch('copilot/chats/set', {
				dialogId,
				role: newRole.code
			});
			void this.#store.dispatch('copilot/roles/add', [newRole]);
			return this.#sendRequest({
				dialogId,
				newRoleCode: newRole.code
			});
		}
		#sendRequest({
			dialogId,
			newRoleCode
		}) {
			const requestParams = {
				data: {
					dialogId,
					role: newRoleCode
				}
			};
			return im_v2_lib_rest.runAction(im_v2_const.RestMethod.imV2ChatCopilotUpdateRole, requestParams);
		}
	}

	// @vue/component
	const ChangeRolePromo = {
		name: 'ChangeRolePromo',
		props: {
			bindElement: {
				type: Object,
				required: true
			}
		},
		emits: ['hide', 'accept'],
		computed: {
			text() {
				return main_core.Loc.getMessage('IM_SIDEBAR_COPILOT_CHANGE_ROLE_PROMO_TEXT_MSGVER_1', {
					'[copilot_color]': '<em class="bx-im-copilot-change-role-promo__copilot">',
					'[/copilot_color]': '</em>',
					'#COPILOT_NAME#': this.copilotManager.getName()
				});
			},
			videoSource() {
				const basePath = '/bitrix/js/im/v2/component/sidebar/src/components/elements/copilot-role/css/videos/';
				const sources = {
					ru: 'copilot-roles-promo-ru.webm',
					en: 'copilot-roles-promo-en.webm'
				};
				const language = main_core.Loc.getMessage('LANGUAGE_ID');
				return language === 'ru' ? `${basePath}${sources.ru}` : `${basePath}${sources.en}`;
			}
		},
		created() {
			this.copilotManager = new im_v2_lib_copilot.CopilotManager();
			this.promoPopup = new ui_promoVideoPopup.PromoVideoPopup({
				videoSrc: this.videoSource,
				title: this.loc('IM_SIDEBAR_COPILOT_CHANGE_ROLE_PROMO_TITLE_MSGVER_1', {
					'#COPILOT_NAME#': this.copilotManager.getName()
				}),
				text: this.text,
				targetOptions: this.bindElement,
				angleOptions: {
					position: BX.UI.AnglePosition.RIGHT,
					offset: 98
				},
				colors: {
					iconBackground: '#8e52ec',
					title: '#b095dc'
				},
				icon: BX.UI.IconSet.Main.COPILOT_AI,
				offset: {
					top: -125,
					left: -510
				}
			});
			this.promoPopup.subscribe(ui_promoVideoPopup.PromoVideoPopupEvents.ACCEPT, this.onAccept);
			this.promoPopup.subscribe(ui_promoVideoPopup.PromoVideoPopupEvents.HIDE, this.onHide);
		},
		mounted() {
			this.promoPopup.show();
		},
		beforeUnmount() {
			if (!this.promoPopup) {
				return;
			}
			this.promoPopup.hide();
			this.promoPopup.unsubscribe(ui_promoVideoPopup.PromoVideoPopupEvents.ACCEPT, this.onAccept);
			this.promoPopup.unsubscribe(ui_promoVideoPopup.PromoVideoPopupEvents.HIDE, this.onHide);
		},
		methods: {
			onHide() {
				this.$emit('hide');
				this.promoPopup.hide();
			},
			onAccept() {
				this.$emit('accept');
				this.promoPopup.hide();
			},
			loc(phraseCode, replacements = {}) {
				return this.$Bitrix.Loc.getMessage(phraseCode, replacements);
			}
		},
		template: `
		<template></template>
	`
	};

	// @vue/component
	const CopilotRole = {
		name: 'CopilotRole',
		components: {
			ChangeRolePromo,
			CopilotRolesDialog: im_v2_component_elements_copilotRolesDialog.CopilotRolesDialog,
			BIcon: ui_iconSet_api_vue.BIcon
		},
		props: {
			dialogId: {
				type: String,
				required: true
			}
		},
		data() {
			return {
				shouldShowChangeRolePromo: false,
				showRolesDialog: false
			};
		},
		computed: {
			OutlineIcons: () => ui_iconSet_api_vue.Outline,
			chatRole() {
				const chatRole = this.$store.getters['copilot/chats/getRole'](this.dialogId);
				if (!chatRole) {
					return this.$store.getters['copilot/roles/getDefault'];
				}
				return chatRole;
			},
			roleName() {
				return this.chatRole.name;
			},
			canShowChangeRolePromo() {
				const needShowAddUsersToChatHint = im_v2_lib_promo.PromoManager.getInstance().needToShow(im_v2_const.PromoId.addUsersToCopilotChat);
				const needToShowChangeRolePromo = im_v2_lib_promo.PromoManager.getInstance().needToShow(im_v2_const.PromoId.changeRoleCopilot);
				return !needShowAddUsersToChatHint && needToShowChangeRolePromo;
			},
			isBitrixGptV2Available() {
				return im_v2_lib_feature.FeatureManager.isFeatureAvailable(im_v2_lib_feature.Feature.isBitrixGptV2Available);
			}
		},
		mounted() {
			// Show promo after sidebar animation is over.
			setTimeout(() => {
				this.shouldShowChangeRolePromo = this.canShowChangeRolePromo;
			}, 300);
		},
		beforeUnmount() {
			this.showRolesDialog = false;
			this.shouldShowChangeRolePromo = false;
		},
		methods: {
			handleChangeRole() {
				this.showRolesDialog = true;
			},
			loc(phraseCode) {
				return this.$Bitrix.Loc.getMessage(phraseCode);
			},
			onChangeRolePromoAccept() {
				this.shouldShowChangeRolePromo = false;
				void im_v2_lib_promo.PromoManager.getInstance().markAsWatched(im_v2_const.PromoId.changeRoleCopilot);
			},
			onCopilotDialogSelectRole(role) {
				void new CopilotService().updateRole({
					dialogId: this.dialogId,
					newRole: role
				});
			}
		},
		template: `
		<div class="bx-im-sidebar-copilot-role__container" @click="handleChangeRole" ref="change-role">
			<div class="bx-im-sidebar-copilot-role__title">
				<BIcon
					v-if="isBitrixGptV2Available"
					:name="OutlineIcons.BITRIX_GPT"
					class="bx-im-sidebar-copilot-role__bgpt-icon"
				/>
				<div v-else class="bx-im-sidebar-copilot-role__title-icon"></div>
				<div
					:class="{'--bgpt-v2': isBitrixGptV2Available}"
					class="bx-im-sidebar-copilot-role__title-text"
				>
					{{ roleName }}
				</div>
			</div>
			<BIcon
				:name="OutlineIcons.CHEVRON_RIGHT_M"
				:hoverable="true"
				class="bx-im-sidebar-copilot-role__arrow-icon"
			/>
			<ChangeRolePromo 
				v-if="shouldShowChangeRolePromo"
				:bindElement="$refs['change-role']"
				@accept="onChangeRolePromoAccept"
				@hide="shouldShowChangeRolePromo = false"
			/>
			<CopilotRolesDialog
				v-if="showRolesDialog"
				:title="loc('IM_SIDEBAR_COPILOT_CHANGE_ROLE_DIALOG_TITLE')"
				@selectRole="onCopilotDialogSelectRole"
				@close="showRolesDialog = false"
			/>
		</div>
	`
	};

	class CopilotAiModelService {
		updateAIModel({
			dialogId,
			aiModelCode
		}) {
			im_v2_lib_logger.Logger.warn('CopilotService: update ai model', dialogId, aiModelCode);
			void im_v2_application_core.Core.getStore().dispatch('copilot/chats/updateModel', {
				dialogId,
				aiModel: aiModelCode
			});
			return this.#sendRequest({
				dialogId,
				engineCode: aiModelCode
			});
		}
		#sendRequest({
			dialogId,
			engineCode
		}) {
			const requestParams = {
				data: {
					dialogId,
					engineCode
				}
			};
			return im_v2_lib_rest.runAction(im_v2_const.RestMethod.imV2ChatCopilotUpdateAiModel, requestParams);
		}
	}

	// @vue/component
	const AiModelItem = {
		name: 'AiModelItem',
		props: {
			text: {
				type: String,
				required: true
			},
			icon: {
				type: String,
				default: ''
			},
			selected: {
				type: Boolean,
				default: false
			}
		},
		computed: {
			iconClass() {
				return ['bx-im-ai-model-popup-content__item_icon', `--${this.icon}`];
			}
		},
		template: `
		<div class="bx-im-ai-model-popup-content__item">
			<template v-if="icon">
				<div :class="iconClass"></div>
			</template>
			<div class="--line-clamp-2">{{ text }}</div>
			<template v-if="selected">
				<div class="bx-im-ai-model-popup-content__item_icon --check"></div>
			</template>
		</div>
	`
	};

	const MARKET_PAGE = '/market/collection/ai_provider_partner_crm/';

	// @vue/component
	const AIModelPopupContent = {
		name: 'AIModelPopupContent',
		components: {
			AiModelItem
		},
		props: {
			dialogId: {
				type: String,
				required: true
			}
		},
		emits: ['close'],
		computed: {
			isAdmin() {
				return im_v2_application_core.Core.getStore().getters['users/isCurrentUserAdmin'];
			},
			selectedAIModelCode() {
				return this.$store.getters['copilot/chats/getAIModel'](this.dialogId).code;
			},
			aiModelsItems() {
				return im_v2_application_core.Core.getStore().getters['copilot/getAIModels'];
			},
			settingsPageUrl() {
				const settings = main_core.Extension.getSettings('im.v2.component.sidebar');
				return settings.get('portalSettingsUrl');
			}
		},
		methods: {
			openAiSettings() {
				BX.SidePanel.Instance.open(`${window.location.origin}${this.settingsPageUrl}?page=ai`);
			},
			openMarket() {
				BX.SidePanel.Instance.open(`${window.location.origin}${MARKET_PAGE}`);
			},
			openHelpCenter() {
				const ARTICLE_CODE = '20267044';
				im_v2_lib_helpdesk.openHelpdeskArticle(ARTICLE_CODE);
			},
			isSelectedAIModel(aiModelCode) {
				return this.selectedAIModelCode === aiModelCode;
			},
			async selectAIModel(aiModelCode) {
				const service = new CopilotAiModelService();
				void service.updateAIModel({
					dialogId: this.dialogId,
					aiModelCode
				});
				this.$emit('close');
			},
			loc(phraseCode) {
				return this.$Bitrix.Loc.getMessage(phraseCode);
			}
		},
		template: `
		<div class="bx-im-ai-model-popup-content__container" ref="ai-model-content">
			<AiModelItem
				v-for="model in aiModelsItems"
				:key="model.name"
				:text="model.name"
				:selected="isSelectedAIModel(model.code)"
				@click="selectAIModel(model.code)"
			/>
			<template v-if="isAdmin">
				<div class="bx-im-ai-model-popup-content__separator"></div>
				<AiModelItem
					:text="loc('IM_SIDEBAR_AI_MODEL_POPUP_MARKET_MSGVER_1')"
					@click="openMarket"
				/>
				<AiModelItem
					:text="loc('IM_SIDEBAR_AI_MODEL_POPUP_SETTINGS')"
					@click="openAiSettings"
				/>
			</template>
			<div class="bx-im-ai-model-popup-content__separator"></div>
			<AiModelItem
				:text="loc('IM_SIDEBAR_AI_MODEL_POPUP_HELP')"
				icon="info"
				class="bx-im-ai-model-popup-content__item_info"
				@click="openHelpCenter"
			/>
		</div>
	`
	};

	const POPUP_ID = 'im-ai-model-popup';

	// @vue/component
	const AIModelPopup = {
		name: 'AIModelPopup',
		components: {
			MessengerPopup: im_v2_component_elements_popup.MessengerPopup,
			AIModelPopupContent
		},
		props: {
			bindElement: {
				type: Object,
				required: true
			},
			dialogId: {
				type: String,
				required: true
			}
		},
		emits: ['close'],
		computed: {
			POPUP_ID: () => POPUP_ID,
			config() {
				return {
					width: 224,
					bindElement: this.bindElement,
					offsetTop: 2,
					offsetLeft: 0,
					fixed: true,
					bindOptions: {
						position: 'bottom'
					},
					className: 'bx-im-ai-model-popup__scope'
				};
			}
		},
		template: `
		<MessengerPopup
			:config="config"
			:id="POPUP_ID"
		>
			<AIModelPopupContent
				:dialogId="dialogId"
				@close="$emit('close')"
			/>
		</MessengerPopup>
	`
	};

	// @vue/component
	const AIModel = {
		name: 'AIModel',
		components: {
			AIModelPopup
		},
		props: {
			dialogId: {
				type: String,
				required: true
			}
		},
		data() {
			return {
				showAIModelPopup: false
			};
		},
		computed: {
			currentAIModelName() {
				return this.$store.getters['copilot/chats/getAIModel'](this.dialogId).name;
			}
		},
		methods: {
			toggleAIModelPopup() {
				this.showAIModelPopup = !this.showAIModelPopup;
			},
			closeAIModelPopup() {
				this.showAIModelPopup = false;
			}
		},
		template: `
		<div class="bx-im-sidebar-ai-model__container" @click="toggleAIModelPopup" ref="change-ai-model">
			<div class="--line-clamp-2">
				{{ currentAIModelName }}
			</div>
			<div class="bx-im-sidebar-ai-model__arrow-icon"></div>
		</div>
		<AIModelPopup
			v-if="showAIModelPopup"
			:dialogId="dialogId"
			:bindElement="$refs['change-ai-model']"
			@close="closeAIModelPopup"
		/>
	`
	};

	// @vue/component
	const CopilotPreview = {
		name: 'CopilotPreview',
		components: {
			ChatAvatar: im_v2_component_elements_avatar.ChatAvatar,
			ChatTitle: im_v2_component_elements_chatTitle.ChatTitle,
			MuteChat,
			ChatMembersAvatars,
			CopilotRole,
			AIModel,
			SharedLink,
			SettingsSeparator
		},
		props: {
			dialogId: {
				type: String,
				required: true
			}
		},
		computed: {
			AvatarSize: () => im_v2_component_elements_avatar.AvatarSize,
			dialog() {
				return this.$store.getters['chats/get'](this.dialogId, true);
			},
			chatId() {
				return this.dialog.chatId;
			},
			showMembers() {
				return new im_v2_lib_copilot.CopilotManager().isGroupCopilotChat(this.dialogId);
			},
			isBitrixGptV2Available() {
				return im_v2_lib_feature.FeatureManager.isFeatureAvailable(im_v2_lib_feature.Feature.isBitrixGptV2Available);
			},
			isSharedLinkCopyAllowed() {
				return isSharedLinkCopyAllowed(this.dialogId);
			}
		},
		template: `
		<div class="bx-im-sidebar-copilot-preview__scope">
			<div class="bx-im-sidebar-copilot-preview-group-chat__avatar-container">
				<ChatAvatar
					:avatarDialogId="dialogId"
					:contextDialogId="dialogId"
					:size="AvatarSize.XXXL"
					:withSpecialTypes="false"
				/>
				<ChatTitle :dialogId="dialogId" :twoLine="true" class="bx-im-sidebar-copilot-preview-group-chat__title" />
			</div>
			<div class="bx-im-sidebar-copilot-preview-group-chat__chat-members">
				<ChatMembersAvatars :showMembers="showMembers" :dialogId="dialogId" />
			</div>
			<div class="bx-im-sidebar-copilot-preview-group-chat__settings">
				<template v-if="isSharedLinkCopyAllowed">
					<SharedLink :dialogId="dialogId" />
					<SettingsSeparator />
				</template>
				<CopilotRole :dialogId="dialogId" />
				<AIModel v-if="!isBitrixGptV2Available" :dialogId="dialogId" />
				<MuteChat :dialogId="dialogId" />
			</div>
		</div>
	`
	};

	// @vue/component
	const SupportPreview = {
		name: 'SupportPreview',
		components: {
			ChatAvatar: im_v2_component_elements_avatar.ChatAvatar,
			ChatTitle: im_v2_component_elements_chatTitle.ChatTitle,
			AutoDelete
		},
		props: {
			dialogId: {
				type: String,
				required: true
			}
		},
		computed: {
			AvatarSize: () => im_v2_component_elements_avatar.AvatarSize
		},
		template: `
		<div class="bx-im-sidebar-main-preview__scope">
			<div class="bx-im-sidebar-main-preview-group-chat__avatar-container">
				<div class="bx-im-sidebar-main-preview-group-chat__avatar">
					<ChatAvatar :size="AvatarSize.XXXL" :avatarDialogId="dialogId" />
				</div>
				<ChatTitle :dialogId="dialogId" :twoLine="true" class="bx-im-sidebar-main-preview-group-chat__title" />
			</div>
			<div class="bx-im-sidebar-main-preview-group-chat__settings">
				<AutoDelete :dialogId="dialogId" />
			</div>
		</div>
	`
	};

	// @vue/component
	const MultidialogPreview = {
		name: 'MultidialogPreview',
		props: {
			dialogId: {
				type: String,
				required: true
			}
		},
		computed: {
			chatId() {
				return this.$store.getters['chats/get'](this.dialogId, true).chatId;
			},
			numberRequests() {
				const chatsCount = this.$store.getters['sidebar/multidialog/getChatsCount'];
				return chatsCount > 999 ? '999+' : chatsCount;
			},
			totalChatCounter() {
				const counter = this.$store.getters['sidebar/multidialog/getTotalChatCounter'];
				return im_v2_lib_counter.CounterManager.formatCounter(counter);
			}
		},
		methods: {
			onOpenDetail() {
				this.getEmitter().emit(im_v2_const.EventType.sidebar.open, {
					panel: im_v2_const.SidebarDetailBlock.multidialog,
					dialogId: this.dialogId,
					standalone: true
				});
			},
			getEmitter() {
				return this.$Bitrix.eventEmitter;
			},
			loc(phraseCode) {
				return this.$Bitrix.Loc.getMessage(phraseCode);
			}
		},
		template: `
		<div class="bx-im-sidebar-multidialog-preview__scope">
			<div class="bx-im-sidebar-multidialog-preview__container" @click="onOpenDetail">
				<div class="bx-im-sidebar-multidialog-preview__questions-container">
					<div class="bx-im-sidebar-multidialog-preview__questions-text">
						{{ loc('IM_SIDEBAR_SUPPORT_TICKET_TITLE') }}
					</div>
					<div class="bx-im-sidebar-multidialog-preview__questions-count">
						{{ numberRequests }}
					</div>
				</div>
				<div class="bx-im-sidebar-multidialog-preview__new-message-container">
					<div v-if="totalChatCounter" class="bx-im-sidebar-multidialog-preview__new-message-counter">
						{{ totalChatCounter }}
					</div>
					<div class="bx-im-sidebar__forward-icon" />
				</div>
			</div>
		</div>
	`
	};

	// @vue/component
	const TariffLimit = {
		name: 'TariffLimit',
		props: {
			dialogId: {
				type: String,
				required: true
			},
			panel: {
				type: String,
				required: true
			}
		},
		computed: {
			dialog() {
				return this.$store.getters['chats/get'](this.dialogId, true);
			},
			title() {
				return im_v2_lib_feature.TariffManager.chatHistory.getLimitTitle();
			},
			preparedDescription() {
				return im_v2_lib_feature.TariffManager.chatHistory.getLimitSubtitle(true).replace('[action_emphasis]', '<em class="bx-im-sidebar-elements-tariff-limit__description-accent">').replace('[/action_emphasis]', '</em>');
			},
			tooltipText() {
				return im_v2_lib_feature.TariffManager.chatHistory.getTooltipText();
			}
		},
		watch: {
			dialogId() {
				this.sendAnalyticsOnCreate();
			},
			panel() {
				this.sendAnalyticsOnCreate();
			}
		},
		created() {
			this.sendAnalyticsOnCreate();
		},
		methods: {
			onDetailClick() {
				this.sendAnalyticsOnClick();
				im_v2_lib_feature.TariffManager.chatHistory.openFeatureSlider();
			},
			loc(phraseCode) {
				return this.$Bitrix.Loc.getMessage(phraseCode);
			},
			sendAnalyticsOnClick() {
				im_v2_lib_analytics.Analytics.getInstance().historyLimit.onSidebarBannerClick({
					dialogId: this.dialogId,
					panel: this.panel
				});
			},
			sendAnalyticsOnCreate() {
				im_v2_lib_analytics.Analytics.getInstance().historyLimit.onSidebarLimitExceeded({
					dialogId: this.dialogId,
					panel: this.panel
				});
			}
		},
		template: `
		<div
			class="bx-im-sidebar-elements-tariff-limit__container"
			:title="tooltipText"
			@click="onDetailClick"
		>
			<div class="bx-im-sidebar-elements-tariff-limit__header">
				<div class="bx-im-sidebar-elements-tariff-limit__title-container">
					<div class="bx-im-sidebar-elements-tariff-limit__icon"></div>
					<div class="bx-im-sidebar-elements-tariff-limit__title --line-clamp-2">{{ title }}</div>
				</div>
				<div class="bx-im-sidebar-elements-tariff-limit__arrow bx-im-sidebar__forward-green-icon"></div>
			</div>
			<div class="bx-im-sidebar-elements-tariff-limit__delimiter"></div>
			<div class="bx-im-sidebar-elements-tariff-limit__content">
				<div class="bx-im-sidebar-elements-tariff-limit__description" v-html="preparedDescription"></div>
			</div>
		</div>
	`
	};

	// @vue/component
	const TariffLimitPreview = {
		name: 'TariffLimitPreview',
		components: {
			TariffLimit
		},
		props: {
			dialogId: {
				type: String,
				required: true
			}
		},
		computed: {
			SidebarDetailBlock: () => im_v2_const.SidebarDetailBlock
		},
		template: `
		<TariffLimit :dialogId="dialogId" :panel="SidebarDetailBlock.main" />
	`
	};

	const INTRANET_MANUAL_CODE = 'collab';
	const COLLABER_MANUAL_CODE = 'collab_guest';

	// @vue/component
	const CollabHelpdeskPreview = {
		name: 'CollabHelpdeskPreview',
		props: {
			dialogId: {
				type: String,
				required: true
			}
		},
		data() {
			return {
				needToShow: false
			};
		},
		created() {
			this.needToShow = this.initShowStatus();
		},
		methods: {
			initShowStatus() {
				const isPromoActive = im_v2_lib_promo.PromoManager.getInstance().needToShow(im_v2_const.PromoId.collabHelpdeskSidebar);
				const isCollabV2Available = im_v2_lib_feature.FeatureManager.isFeatureAvailable(im_v2_lib_feature.Feature.isCollabV2Available);
				return isPromoActive && !isCollabV2Available;
			},
			close() {
				this.needToShow = false;
				void im_v2_lib_promo.PromoManager.getInstance().markAsWatched(im_v2_const.PromoId.collabHelpdeskSidebar);
			},
			openHelpdesk() {
				const manualCode = im_v2_lib_collab.CollabManager.isCurrentUserGuest() ? COLLABER_MANUAL_CODE : INTRANET_MANUAL_CODE;
				const urlParams = {
					utm_source: 'portal',
					utm_content: 'widget'
				};
				ui_manual.Manual.show(manualCode, urlParams);
			},
			loc(phraseCode, replacements = {}) {
				return this.$Bitrix.Loc.getMessage(phraseCode, replacements);
			}
		},
		template: `
		<div v-if="needToShow" class="bx-im-sidebar-collab-helpdesk__container" @click="openHelpdesk">
			<div class="bx-im-sidebar-collab-helpdesk__icon"></div>
			<div class="bx-im-sidebar-collab-helpdesk__content">
				<div class="bx-im-sidebar-collab-helpdesk__title">
					{{ loc('IM_SIDEBAR_COLLAB_HELPDESK_TITLE') }}
				</div>
				<div class="bx-im-sidebar-collab-helpdesk__description --line-clamp-3">
					{{ loc('IM_SIDEBAR_COLLAB_HELPDESK_DESCRIPTION') }}
				</div>
			</div>
			<div class="bx-im-sidebar-collab-helpdesk__close" @click.stop="close"></div>
		</div>
	`
	};

	// @vue/component
	const SelfChatPreview = {
		name: 'SelfChatPreview',
		components: {
			ChatAvatar: im_v2_component_elements_avatar.ChatAvatar,
			ChatTitle: im_v2_component_elements_chatTitle.ChatTitle
		},
		props: {
			dialogId: {
				type: String,
				required: true
			}
		},
		computed: {
			ChatAvatarType: () => im_v2_component_elements_avatar.ChatAvatarType,
			AvatarSize: () => im_v2_component_elements_avatar.AvatarSize,
			ChatTitleType: () => im_v2_component_elements_chatTitle.ChatTitleType
		},
		methods: {
			loc(phraseCode) {
				return this.$Bitrix.Loc.getMessage(phraseCode);
			}
		},
		template: `
		<div class="bx-im-sidebar-self-chat-preview">
			<div class="bx-im-sidebar-self-chat-preview__avatar">
				<ChatAvatar 
					:avatarDialogId="dialogId"
					:size="AvatarSize.XXXL"
					:customType="ChatAvatarType.selfChat"
				/>
			</div>
			<div class="bx-im-sidebar-self-chat-preview__head">
				<ChatTitle :dialogId="dialogId" :customType="ChatTitleType.selfChat" :showItsYou="false"/>
				<span class="bx-im-sidebar-self-chat-preview__description">
					{{ loc('IM_SIDEBAR_NOTES_PREVIEW_DESCRIPTION') }}
				</span>
			</div>
		</div>
	`
	};

	// @vue/component
	const TaskPreview = {
		name: 'TaskPreview',
		components: {
			ChatTitle: im_v2_component_elements_chatTitle.ChatTitle,
			ChatMembersAvatars
		},
		props: {
			dialogId: {
				type: String,
				required: true
			}
		},
		template: `
		<div class="bx-im-sidebar-task-preview__container">
			<div class="bx-im-sidebar-task-preview__avatar-container">
				<div class="bx-im-sidebar-task-preview__avatar"></div>
				<ChatTitle :dialogId="dialogId" :twoLine="true" class="bx-im-sidebar-task-preview__title" />
			</div>
			<div class="bx-im-sidebar-task-preview__chat-members">
				<ChatMembersAvatars :dialogId="dialogId" />
			</div>
		</div>
	`
	};

	// @vue/component
	const TaskCommentsHistory = {
		name: 'TaskCommentsHistory',
		props: {
			dialogId: {
				type: String,
				required: true
			}
		},
		computed: {
			dialog() {
				return this.$store.getters['chats/get'](this.dialogId);
			}
		},
		methods: {
			async onClick() {
				const {
					id: entityId
				} = this.dialog.entityLink;
				const taskId = Number(entityId);
				const {
					HistoryGrid
				} = await main_core.Runtime.loadExtension('tasks.v2.application.history-grid');
				HistoryGrid.openHistoryGrid({
					taskId
				});
			},
			loc(phraseCode) {
				return this.$Bitrix.Loc.getMessage(phraseCode);
			}
		},
		template: `
		<div class="bx-im-sidebar-task-comments-history__container" @click="onClick">
			<div class="bx-im-sidebar-task-comments-history__title-container">
				<div class="bx-im-sidebar-task-comments-history__icon"></div>
				<div class="bx-im-sidebar-task-comments-history__title">
					{{ loc('IM_SIDEBAR_TASK_COMMENTS_HISTORY_TITLE') }}
				</div>
			</div>
			<div class="bx-im-sidebar-task-comments-history__open-icon"></div>
		</div>
	`
	};

	const OPEN_CABINET_FUNCTION = 'openVibecodeCabinet';
	const ILLUSTRATION_SIZE$2 = 118;

	// @vue/component
	const VibecodeAppBannerPreview = {
		name: 'VibecodeAppBannerPreview',
		components: {
			HeadlineSm: ui_system_typography_vue.HeadlineSm,
			TextSm: ui_system_typography_vue.TextSm,
			UiIllustration: ui_system_illustration_vue.Illustration
		},
		props: {
			dialogId: {
				type: String,
				required: true
			}
		},
		data() {
			const idPrefix = `bx-im-sidebar-vibecode-app-banner-${main_core.Text.getRandom()}`;
			return {
				isShown: false,
				titleId: `${idPrefix}-title`,
				descriptionId: `${idPrefix}-description`
			};
		},
		computed: {
			Outline: () => ui_iconSet_api_core.Outline,
			IllustrationName: () => ui_system_illustration_vue.IllustrationName,
			ILLUSTRATION_SIZE: () => ILLUSTRATION_SIZE$2
		},
		created() {
			this.openCabinetFunction = null;
			this.isUnmounted = false;
			if (!im_v2_lib_feature.FeatureManager.isFeatureAvailable(im_v2_lib_feature.Feature.isVibecodeAppChatBannerAvailable)) {
				return;
			}
			void this.resolveCabinetEntry();
		},
		beforeUnmount() {
			this.isUnmounted = true;
		},
		methods: {
			async resolveCabinetEntry() {
				const result = await im_v2_lib_vibecodeCatalog.loadAppCreationFunctions([OPEN_CABINET_FUNCTION]);
				if (this.isUnmounted || !result.isAvailable) {
					return;
				}
				this.openCabinetFunction = result.functions[OPEN_CABINET_FUNCTION];
				this.isShown = true;
			},
			openCabinet() {
				let isOpened = false;
				try {
					isOpened = this.openCabinetFunction();
				} catch (error) {
					im_v2_lib_logger.Logger.error('Sidebar: vibecode cabinet opening threw', error);
					return;
				}
				if (isOpened !== true) {
					im_v2_lib_logger.Logger.error('Sidebar: vibecode cabinet was not opened', isOpened);
				}
			},
			loc(phraseCode) {
				return this.$Bitrix.Loc.getMessage(phraseCode);
			}
		},
		// The banner must not carry the catalog icon marker: the Vibecode binder would take it for the catalog icon.
		// The title alone names the button, so a screen reader does not read the description as a part of the name.
		// A button holds phrasing content only: the arrow is a span with the icon set classes instead of BIcon,
		// and the illustration stays outside the button.
		template: `
		<div
			v-if="isShown"
			class="bx-im-sidebar-vibecode-app-banner__container --ui-hoverable"
			data-testid="im-sidebar-vibecode-app-banner"
		>
			<button
				type="button"
				tabindex="0"
				class="bx-im-sidebar-vibecode-app-banner__button"
				data-testid="im-sidebar-vibecode-app-banner-button"
				:aria-labelledby="titleId"
				:aria-describedby="descriptionId"
				@click="openCabinet"
			>
				<HeadlineSm
					:id="titleId"
					tag="span"
					wrap="break-words"
					className="bx-im-sidebar-vibecode-app-banner__title"
				>
					{{ loc('IM_SIDEBAR_VIBECODE_APP_BANNER_TITLE') }}
				</HeadlineSm>
				<span
					class="bx-im-sidebar-vibecode-app-banner__arrow ui-icon-set"
					:class="'--' + Outline.CHEVRON_RIGHT_M"
					aria-hidden="true"
				/>
				<TextSm
					:id="descriptionId"
					wrap="break-words"
					className="bx-im-sidebar-vibecode-app-banner__description"
				>
					{{ loc('IM_SIDEBAR_VIBECODE_APP_BANNER_DESCRIPTION') }}
				</TextSm>
			</button>
			<UiIllustration
				:name="IllustrationName.MASCOT_SITTING_WAVING"
				:size="ILLUSTRATION_SIZE"
				class="bx-im-sidebar-vibecode-app-banner__illustration"
			/>
		</div>
	`
	};

	const ComponentMap = {
		[im_v2_const.SidebarMainPanelBlock.chat]: ChatPreview,
		[im_v2_const.SidebarMainPanelBlock.selfChat]: SelfChatPreview,
		[im_v2_const.SidebarMainPanelBlock.post]: PostPreview,
		[im_v2_const.SidebarMainPanelBlock.user]: UserPreview,
		[im_v2_const.SidebarMainPanelBlock.support]: SupportPreview,
		[im_v2_const.SidebarMainPanelBlock.info]: InfoPreview,
		[im_v2_const.SidebarMainPanelBlock.fileList]: FileListPreview,
		[im_v2_const.SidebarMainPanelBlock.task]: TaskPreview,
		[im_v2_const.SidebarMainPanelBlock.taskList]: TaskListPreview,
		[im_v2_const.SidebarMainPanelBlock.taskCommentsHistory]: TaskCommentsHistory,
		[im_v2_const.SidebarMainPanelBlock.meetingList]: MeetingListPreview,
		[im_v2_const.SidebarMainPanelBlock.fileUnsortedList]: FileListPreview,
		[im_v2_const.SidebarMainPanelBlock.marketAppList]: MarketAppListPreview,
		[im_v2_const.SidebarMainPanelBlock.multidialog]: MultidialogPreview,
		[im_v2_const.SidebarMainPanelBlock.copilot]: CopilotPreview,
		[im_v2_const.SidebarMainPanelBlock.tariffLimit]: TariffLimitPreview,
		[im_v2_const.SidebarMainPanelBlock.collabHelpdesk]: CollabHelpdeskPreview,
		[im_v2_const.SidebarMainPanelBlock.vibecodeAppBanner]: VibecodeAppBannerPreview
	};

	// @vue/component
	const MainPanel = {
		name: 'MainPanel',
		components: {
			MainHeader,
			SidebarSkeleton
		},
		props: {
			dialogId: {
				type: String,
				required: true
			}
		},
		data() {
			return {
				isLoading: true
			};
		},
		computed: {
			blocks() {
				const sidebarConfig = im_v2_lib_sidebar.SidebarManager.getInstance().getConfig(this.dialogId);
				const defaultBlocks = sidebarConfig.getBlocks(this.dialogId).map(type => ({
					type,
					component: ComponentMap[type]
				}));
				const customBlocks = sidebarConfig.getCustomBlocks().map(component => ({
					type: component.name,
					component
				}));
				return [...defaultBlocks, ...customBlocks];
			},
			dialog() {
				return this.$store.getters['chats/get'](this.dialogId, true);
			},
			dialogInited() {
				return this.dialog.inited;
			},
			chatId() {
				return this.dialog.chatId;
			},
			hasInitialData() {
				return this.$store.getters['sidebar/isInited'](this.chatId);
			}
		},
		watch: {
			dialogId() {
				this.initializeSidebar();
			},
			dialogInited() {
				this.initializeSidebar();
			}
		},
		created() {
			this.initializeSidebar();
		},
		methods: {
			initializeSidebar() {
				if (!this.dialogInited) {
					return;
				}
				if (this.hasInitialData) {
					this.isLoading = false;
					return;
				}
				this.sidebarService = new Main({
					dialogId: this.dialogId
				});
				this.isLoading = true;
				this.sidebarService.requestInitialData().then(() => {
					this.isLoading = false;
				}).catch(error => {
					im_v2_lib_logger.Logger.warn('Sidebar: request initial data error:', error);
				});
			}
		},
		template: `
		<div class="bx-im-sidebar-main-panel__container">
			<MainHeader :dialogId="dialogId" />
			<SidebarSkeleton v-if="isLoading || !dialogInited" />
			<div v-else class="bx-im-sidebar-main-panel__blocks">
				<component
					v-for="block in blocks"
					:key="block.type"
					:is="block.component"
					:dialogId="dialogId"
					:data-sidebar-block="block.type"
					class="bx-im-sidebar-main-panel__block"
				/>
			</div>
		</div>
	`
	};

	function concatAndSortSearchResult(concatArrayFirst, concatArraySecond) {
		return [...concatArrayFirst, ...concatArraySecond].sort((a, z) => z - a);
	}

	const REQUEST_ITEMS_LIMIT$6 = 50;
	class TaskSearch {
		hasMoreItemsToLoad = true;
		#query = '';
		constructor({
			dialogId
		}) {
			this.store = im_v2_application_core.Core.getStore();
			this.restClient = im_v2_application_core.Core.getRestClient();
			this.dialogId = dialogId;
			this.chatId = getChatId(dialogId);
			this.userManager = new im_v2_lib_user.UserManager();
		}
		searchOnServer(query) {
			if (this.#query !== query) {
				this.#query = query;
				this.hasMoreItemsToLoad = true;
			}
			return this.request();
		}
		resetSearchState() {
			this.#query = '';
			this.hasMoreItemsToLoad = true;
			void this.store.dispatch('sidebar/tasks/clearSearch', {});
		}
		async request() {
			const queryParams = this.getQueryParams();
			let responseData = {};
			try {
				const response = await this.restClient.callMethod(im_v2_const.RestMethod.imChatTaskGet, queryParams);
				responseData = response.data();
			} catch (error) {
				console.error('SidebarSearch: Im.imChatTaskGet: page request error', error);
			}
			return this.#processSearchResponse(responseData);
		}
		#processSearchResponse(response) {
			return this.updateModels(response).then(() => {
				return response.list.map(message => message.messageId);
			});
		}
		getQueryParams() {
			const queryParams = {
				CHAT_ID: this.chatId,
				LIMIT: REQUEST_ITEMS_LIMIT$6,
				SEARCH_TASK_NAME: this.#query
			};
			const lastId = this.store.getters['sidebar/tasks/getSearchResultCollectionLastId'](this.chatId);
			if (lastId > 0) {
				queryParams.LAST_ID = lastId;
			}
			return queryParams;
		}
		updateModels(resultData) {
			const {
				list,
				users,
				tariffRestrictions = {}
			} = resultData;
			const isHistoryLimitExceeded = Boolean(tariffRestrictions.isHistoryLimitExceeded);
			const hasNextPage = list.length === REQUEST_ITEMS_LIMIT$6;
			const lastId = getLastElementId(list);
			const addUsersPromise = this.userManager.setUsersToModel(users);
			const setTasksPromise = this.store.dispatch('sidebar/tasks/setSearch', {
				chatId: this.chatId,
				tasks: list,
				hasNextPage,
				lastId,
				isHistoryLimitExceeded
			});
			return Promise.all([setTasksPromise, addUsersPromise]);
		}
	}

	// @vue/component
	const DateGroup = {
		name: 'DateGroup',
		props: {
			dateText: {
				type: String,
				required: true
			}
		},
		template: `
		<div class="bx-im-sidebar-date-group__container bx-im-sidebar-date-group__scope">
			<div class="bx-im-sidebar-date-group__text">
				{{ dateText }}
			</div>
		</div>
	`
	};

	const ICON_SIZE$3 = 24;

	// @vue/component
	const DetailHeader = {
		name: 'DetailHeader',
		components: {
			ChatButton: im_v2_component_elements_button.ChatButton,
			SearchInput: im_v2_component_elements_searchInput.SearchInput,
			BIcon: ui_iconSet_api_vue.BIcon
		},
		props: {
			dialogId: {
				type: String,
				required: true
			},
			title: {
				type: String,
				required: true
			},
			secondLevel: {
				type: Boolean,
				default: false
			},
			withAddButton: {
				type: Boolean,
				default: false
			},
			addButtonAsIcon: {
				type: Boolean,
				default: false
			},
			withSearch: {
				type: Boolean,
				default: false
			},
			isSearchHeaderOpened: {
				type: Boolean,
				default: false
			},
			searchPlaceholder: {
				type: String,
				default: 'IM_SIDEBAR_SEARCH_MESSAGE_PLACEHOLDER'
			},
			searchInputTestId: {
				type: String,
				default: null
			},
			delayForFocusOnStart: {
				type: Number || null,
				default: null
			}
		},
		emits: ['back', 'addClick', 'changeQuery', 'toggleSearchPanelOpened'],
		computed: {
			ButtonSize: () => im_v2_component_elements_button.ButtonSize,
			ButtonColor: () => im_v2_component_elements_button.ButtonColor,
			Outline: () => ui_iconSet_api_vue.Outline,
			ICON_SIZE: () => ICON_SIZE$3,
			dialog() {
				return this.$store.getters['chats/get'](this.dialogId, true);
			},
			isCollab() {
				return this.dialog.type === im_v2_const.ChatType.collab;
			},
			addButtonColor() {
				if (this.isCollab && im_v2_lib_collab.CollabManager.shouldUseAccentColor(this.dialog)) {
					return this.ButtonColor.Collab;
				}
				return this.ButtonColor.PrimaryLight;
			}
		},
		methods: {
			loc(phraseCode) {
				return this.$Bitrix.Loc.getMessage(phraseCode);
			}
		},
		template: `
		<div class="bx-im-sidebar-detail-header__container bx-im-sidebar-detail-header__scope">
			<div class="bx-im-sidebar-detail-header__title-container">
				<button
					v-if="secondLevel"
					class="bx-im-sidebar-detail-header__ds-icon"
					@click="$emit('back')"
					data-testid="im-sidebar-detail-header-back-button"
				>
					<BIcon :name="Outline.CHEVRON_LEFT_L" :size="ICON_SIZE" />
				</button>
				<button
					v-else
					class="bx-im-sidebar-detail-header__ds-icon"
					@click="$emit('back')"
					data-testid="im-sidebar-detail-header-close-button"
				>
					<BIcon :name="Outline.CROSS_L" :size="ICON_SIZE" />
				</button>
				<div v-if="!isSearchHeaderOpened" class="bx-im-sidebar-detail-header__title-text">{{ title }}</div>
				<slot name="action">
					<div
						v-if="withAddButton && !addButtonAsIcon && !isSearchHeaderOpened"
						class="bx-im-sidebar-detail-header__add-button"
						ref="add-button"
						data-testid="im-sidebar-detail-header-add-button"
					>
						<ChatButton
							:text="loc('IM_SIDEBAR_ADD_BUTTON_TEXT')"
							:size="ButtonSize.S"
							:color="addButtonColor"
							:isRounded="true"
							:isUppercase="false"
							icon="plus"
							@click="$emit('addClick', {target: $refs['add-button']})"
						/>
					</div>
				</slot>
				<div v-if="withSearch" class="bx-im-sidebar-detail-header__search">
					<SearchInput
						v-if="isSearchHeaderOpened"
						:placeholder="loc(searchPlaceholder)"
						:withIcon="false"
						:delayForFocusOnStart="delayForFocusOnStart"
						:data-testid="searchInputTestId"
						@queryChange="$emit('changeQuery', $event)"
						@close="$emit('toggleSearchPanelOpened', $event)"
						@closeByEsc="$emit('toggleSearchPanelOpened', $event)"
						class="bx-im-sidebar-search-header__input"
					/>
					<div
						v-else-if="addButtonAsIcon"
						@click="$emit('toggleSearchPanelOpened', $event)"
						class="bx-im-sidebar-detail-header__ds-icon"
						data-testid="im-sidebar-members-search-icon"
					>
						<BIcon :name="Outline.SEARCH" :size="ICON_SIZE" />
					</div>
					<div
						v-else
						@click="$emit('toggleSearchPanelOpened', $event)"
						class="bx-im-sidebar-detail-header__search__icon --search"
						data-testid="im-sidebar-detail-header-search-icon"
					></div>
				</div>
				<div
					v-if="withAddButton && addButtonAsIcon && !isSearchHeaderOpened"
					class="bx-im-sidebar-detail-header__add-icon-button"
					ref="add-button"
				>
					<div
						class="bx-im-sidebar-detail-header__ds-icon"
						@click="$emit('addClick', {target: $refs['add-button']})"
						data-testid="im-sidebar-members-add-icon"
					>
						<BIcon :name="Outline.ADD_PERSON" :size="ICON_SIZE" />
					</div>
				</div>
			</div>
		</div>
	`
	};

	// @vue/component
	const DetailEmptySearchState = {
		name: 'DetailEmptySearchState',
		props: {
			title: {
				type: String,
				required: true
			},
			subTitle: {
				type: String,
				required: false,
				default: ''
			}
		},
		template: `
		<div class="bx-im-detail-empty-search-state__container">
			<div class="bx-im-detail-empty-search-state__icon"></div>
			<div class="bx-im-detail-empty-search-state__title">
				{{ title }}
			</div>
			<div class="bx-im-detail-empty-search-state__subtitle">
				{{ subTitle }}
			</div>
		</div>
	`
	};

	class SidebarCollectionFormatter {
		cachedDateGroups = {};
		format(collection) {
			const dateGroups = {};
			collection.forEach(item => {
				const dateGroup = this.getDateGroup(item.date);
				if (!dateGroups[dateGroup.title]) {
					dateGroups[dateGroup.title] = {
						dateGroupTitle: dateGroup.title,
						items: []
					};
				}
				dateGroups[dateGroup.title].items.push(item);
			});
			return Object.values(dateGroups);
		}
		getDateGroup(date) {
			const INDEX_BETWEEN_DATE_AND_TIME = 10;
			// 2022-10-25T14:58:44.000Z => 2022-10-25
			const shortDate = date.toJSON().slice(0, INDEX_BETWEEN_DATE_AND_TIME);
			if (this.cachedDateGroups[shortDate]) {
				return this.cachedDateGroups[shortDate];
			}
			this.cachedDateGroups[shortDate] = {
				id: shortDate,
				title: im_v2_lib_dateFormatter.DateFormatter.formatByTemplate(date, im_v2_lib_dateFormatter.DateTemplate.dateGroup)
			};
			return this.cachedDateGroups[shortDate];
		}
		destroy() {
			this.cachedDateGroups = {};
		}
	}

	const DEFAULT_MIN_TOKEN_SIZE$8 = 3;

	// @vue/component
	const TaskPanel = {
		name: 'TaskPanel',
		components: {
			TaskItem,
			DateGroup,
			DetailHeader,
			DetailEmptyState,
			StartState: DetailEmptyState,
			DetailEmptySearchState,
			Loader: im_v2_component_elements_loader.Loader,
			TariffLimit
		},
		props: {
			dialogId: {
				type: String,
				required: true
			},
			secondLevel: {
				type: Boolean,
				default: false
			}
		},
		data() {
			return {
				isLoading: false,
				isSearchHeaderOpened: false,
				searchQuery: '',
				searchResult: [],
				currentServerQueries: 0,
				minTokenSize: DEFAULT_MIN_TOKEN_SIZE$8
			};
		},
		computed: {
			SidebarDetailBlock: () => im_v2_const.SidebarDetailBlock,
			tasks() {
				if (this.isSearchHeaderOpened) {
					return this.$store.getters['sidebar/tasks/getSearchResultCollection'](this.chatId);
				}
				return this.$store.getters['sidebar/tasks/get'](this.chatId);
			},
			formattedCollection() {
				return this.collectionFormatter.format(this.tasks);
			},
			isEmptyState() {
				return this.formattedCollection.length === 0;
			},
			showAddButton() {
				return im_v2_lib_entityCreator.EntityCreator.canCreateTaskForChat(this.dialogId);
			},
			dialog() {
				return this.$store.getters['chats/get'](this.dialogId, true);
			},
			chatId() {
				return this.dialog.chatId;
			},
			preparedQuery() {
				return this.searchQuery.trim().toLowerCase();
			},
			isSearchQueryMinimumSize() {
				return this.preparedQuery.length < this.minTokenSize;
			},
			hasHistoryLimit() {
				return this.$store.getters['sidebar/tasks/isHistoryLimitExceeded'](this.chatId);
			}
		},
		watch: {
			preparedQuery(newQuery, previousQuery) {
				if (newQuery === previousQuery) {
					return;
				}
				this.cleanSearchResult();
				this.startSearch();
			}
		},
		created() {
			this.initSettings();
			this.collectionFormatter = new SidebarCollectionFormatter();
			this.contextMenu = new TaskMenu({
				emitter: this.getEmitter()
			});
			this.service = new Task({
				dialogId: this.dialogId
			});
			this.serviceSearch = new TaskSearch({
				dialogId: this.dialogId
			});
			this.searchOnServerDelayed = main_core.Runtime.debounce(this.searchOnServer, 500, this);
		},
		beforeUnmount() {
			this.collectionFormatter.destroy();
			this.contextMenu.destroy();
		},
		methods: {
			initSettings() {
				const settings = main_core.Extension.getSettings('im.v2.component.sidebar');
				this.minTokenSize = settings.get('minSearchTokenSize', DEFAULT_MIN_TOKEN_SIZE$8);
			},
			searchOnServer(query) {
				this.currentServerQueries++;
				this.serviceSearch.searchOnServer(query).then(messageIds => {
					if (query !== this.preparedQuery) {
						this.isLoading = false;
						return;
					}
					this.searchResult = concatAndSortSearchResult(this.searchResult, messageIds);
				}).catch(error => {
					console.error(error);
				}).finally(() => {
					this.currentServerQueries--;
					this.stopLoader();
					if (this.isSearchQueryMinimumSize) {
						this.cleanSearchResult();
					}
				});
			},
			stopLoader() {
				if (this.currentServerQueries > 0) {
					return;
				}
				this.isLoading = false;
			},
			startSearch() {
				if (this.isSearchQueryMinimumSize) {
					this.cleanSearchResult();
				} else {
					this.isLoading = true;
					this.searchOnServerDelayed(this.preparedQuery);
				}
			},
			cleanSearchResult() {
				this.serviceSearch.resetSearchState();
				this.searchResult = [];
			},
			onChangeQuery(query) {
				this.searchQuery = query;
			},
			toggleSearchPanelOpened() {
				this.isSearchHeaderOpened = !this.isSearchHeaderOpened;
			},
			onContextMenuClick(event, target) {
				const item = {
					...event,
					dialogId: this.dialogId
				};
				this.contextMenu.openMenu(item, target);
			},
			onBackClick() {
				this.getEmitter().emit(im_v2_const.EventType.sidebar.close, {
					panel: im_v2_const.SidebarDetailBlock.task
				});
			},
			needToLoadNextPage(event) {
				const target = event.target;
				const isAtThreshold = target.scrollTop + target.clientHeight >= target.scrollHeight - target.clientHeight;
				const nameGetter = this.searchQuery.length > 0 ? 'sidebar/tasks/hasNextPageSearch' : 'sidebar/tasks/hasNextPage';
				const hasNextPage = this.$store.getters[nameGetter](this.chatId);
				return isAtThreshold && hasNextPage;
			},
			async onScroll(event) {
				this.contextMenu.destroy();
				if (this.isLoading || !this.needToLoadNextPage(event)) {
					return;
				}
				this.isLoading = true;
				if (this.isSearchQueryMinimumSize) {
					await this.service.loadNextPage();
				} else {
					await this.serviceSearch.request();
				}
				this.isLoading = false;
			},
			onAddClick() {
				new im_v2_lib_entityCreator.EntityCreator(this.chatId).createTaskForChat();
			},
			getEmitter() {
				return this.$Bitrix.eventEmitter;
			},
			loc(phraseCode, replacements = {}) {
				return this.$Bitrix.Loc.getMessage(phraseCode, replacements);
			}
		},
		template: `
		<div class="bx-im-sidebar-task-detail__scope">
			<DetailHeader
				:dialogId="dialogId"
				:title="loc('IM_SIDEBAR_TASK_DETAIL_TITLE')"
				:secondLevel="secondLevel"
				:withAddButton="showAddButton"
				:isSearchHeaderOpened="isSearchHeaderOpened"
				:delayForFocusOnStart="0"
				withSearch
				@changeQuery="onChangeQuery"
				@toggleSearchPanelOpened="toggleSearchPanelOpened"
				@addClick="onAddClick"
				@back="onBackClick"
			/>
			<div class="bx-im-sidebar-task-detail__container bx-im-sidebar-detail__container" @scroll="onScroll">
				<div v-for="dateGroup in formattedCollection" class="bx-im-sidebar-task-detail__date-group_container">
					<DateGroup :dateText="dateGroup.dateGroupTitle" />
					<TaskItem
						v-for="task in dateGroup.items"
						:task="task"
						:searchQuery="searchQuery"
						@contextMenuClick="onContextMenuClick"
					/>
				</div>
				<TariffLimit
					v-if="hasHistoryLimit"
					:dialogId="dialogId"
					:panel="SidebarDetailBlock.task"
					class="bx-im-sidebar-task-detail__tariff-limit-container"
				/>
				<template v-if="!isLoading">
					<template v-if="isSearchHeaderOpened">
						<StartState
							v-if="preparedQuery.length === 0"
							:title="loc('IM_SIDEBAR_SEARCH_MESSAGE_START_TITLE')"
							:iconType="SidebarDetailBlock.messageSearch"
						/>
						<DetailEmptySearchState
							v-else-if="isEmptyState"
							:title="loc('IM_SIDEBAR_MESSAGE_SEARCH_NOT_FOUND_EXTENDED')"
							:subTitle="loc('IM_SIDEBAR_MESSAGE_SEARCH_NOT_FOUND_DESCRIPTION_EXTENDED')"
						/>
					</template>
					<DetailEmptyState
						v-else-if="isEmptyState"
						:title="loc('IM_SIDEBAR_TASKS_EMPTY')"
						:iconType="SidebarDetailBlock.task"
					/>
				</template>
				<Loader v-if="isLoading" class="bx-im-sidebar-detail__loader-container" />
			</div>
		</div>
	`
	};

	const ARROW_CONTROL_SIZE = 50;

	// A tab renamed after its title has been translated gets a new version of the phrase, not a new code.
	const TAB_TITLE_PHRASE_VERSION = Object.freeze({
		AUDIO: '_MSGVER_1',
		BRIEF: '_MSGVER_2'
	});

	// @vue/component
	const DetailTabs = {
		name: 'DetailTabs',
		props: {
			tabs: {
				type: Array,
				default: () => []
			}
		},
		emits: ['tabSelect'],
		data() {
			return {
				hasLeftControl: false,
				hasRightControl: false,
				currentElementIndex: 0,
				highlightOffsetLeft: 0,
				highlightWidth: 0
			};
		},
		computed: {
			highlightStyle() {
				return {
					left: `${this.highlightOffsetLeft}px`,
					width: `${this.highlightWidth}px`
				};
			}
		},
		watch: {
			currentElementIndex(newIndex) {
				this.updateHighlightPosition(newIndex);
				this.$emit('tabSelect', this.tabs[newIndex]);
				this.scrollToElement(newIndex);
			}
		},
		mounted() {
			if (this.$refs.tabs.scrollWidth > this.$refs.tabs.offsetWidth) {
				this.hasRightControl = true;
			}
			this.updateHighlightPosition(this.currentElementIndex);
		},
		methods: {
			getElementNodeByIndex(index) {
				return [...this.$refs.tabs.children].filter(node => {
					return !main_core.Dom.hasClass(node, 'bx-sidebar-tabs-highlight');
				})[index];
			},
			updateHighlightPosition(index) {
				const element = this.getElementNodeByIndex(index);
				this.highlightOffsetLeft = element.offsetLeft;
				this.highlightWidth = element.offsetWidth;
			},
			scrollToElement(elementIndex) {
				const element = this.getElementNodeByIndex(elementIndex);
				this.$refs.tabs.scroll({
					left: element.offsetLeft - ARROW_CONTROL_SIZE,
					behavior: 'smooth'
				});
			},
			onTabClick(event) {
				this.currentElementIndex = event.index;
			},
			getTabTitle(tab) {
				const tabNameToUpperCase = tab.toUpperCase();
				const phraseVersion = TAB_TITLE_PHRASE_VERSION[tabNameToUpperCase] ?? '';
				return this.$Bitrix.Loc.getMessage(`IM_SIDEBAR_FILES_${tabNameToUpperCase}_TAB${phraseVersion}`);
			},
			isSelectedTab(index) {
				return index === this.currentElementIndex;
			},
			onLeftClick() {
				if (this.currentElementIndex <= 0) {
					return;
				}
				this.currentElementIndex--;
			},
			onRightClick() {
				if (this.currentElementIndex >= this.tabs.length - 1) {
					return;
				}
				this.currentElementIndex++;
			},
			updateControlsVisibility() {
				this.hasRightControl = this.$refs.tabs.scrollWidth > this.$refs.tabs.scrollLeft + this.$refs.tabs.clientWidth;
				this.hasLeftControl = this.$refs.tabs.scrollLeft > 0;
			}
		},
		template: `
		<div
			class="bx-im-sidebar-detail-tabs__container bx-im-sidebar-detail-tabs__scope"
			data-testid="im-sidebar-detail-tabs"
		>
			<div v-if="hasLeftControl" @click.stop="onLeftClick" class="bx-im-sidebar-ears__control --left">
				<div class="bx-im-sidebar__forward-icon"></div>
			</div>
			<div v-if="hasRightControl" @click.stop="onRightClick" class="bx-im-sidebar-ears__control --right">
				<div class="bx-im-sidebar__forward-icon"></div>
			</div>
			<div class="bx-im-sidebar-ears__elements --hidden-scroll" ref="tabs" @scroll.passive="updateControlsVisibility">
				<div class="bx-sidebar-tabs-highlight" :style="highlightStyle"></div>
				<div
					v-for="(tab, index) in tabs"
					:key="tab"
					class="bx-im-sidebar-detail-tabs__item"
					:class="[isSelectedTab(index) ? '--selected' : '']"
					:data-testid="'im-sidebar-detail-tab-' + tab"
					@click="onTabClick({index: index})"
				>
					<div class="bx-im-sidebar-detail-tabs__item-title">{{ getTabTitle(tab) }}</div>
				</div>
			</div>
		</div>
	`
	};

	const REQUEST_ITEMS_LIMIT$5 = 50;
	class FileSearch {
		hasMoreItemsToLoad = true;
		#query = '';
		constructor({
			dialogId
		}) {
			this.store = im_v2_application_core.Core.getStore();
			this.restClient = im_v2_application_core.Core.getRestClient();
			this.dialogId = dialogId;
			this.chatId = getChatId(dialogId);
			this.userManager = new im_v2_lib_user.UserManager();
		}
		searchOnServer(query, group) {
			if (this.#query !== query) {
				this.#query = query;
				this.hasMoreItemsToLoad = true;
			}
			return this.request(group);
		}
		resetSearchState() {
			this.#query = '';
			this.hasMoreItemsToLoad = true;
			void this.store.dispatch('sidebar/files/clearSearch', {});
		}
		async request(group) {
			const queryParams = this.getQueryParams(group);
			let responseData = {};
			try {
				const response = await this.restClient.callMethod(im_v2_const.RestMethod.imChatFileGet, queryParams);
				responseData = response.data();
			} catch (error) {
				console.error('SidebarSearch: Im.imChatFileGet: page request error', error);
			}
			return this.#processSearchResponse(responseData, group);
		}
		#processSearchResponse(response, group) {
			return this.updateModels(response, group).then(() => {
				return response.files.map(file => file.id);
			});
		}
		updateModels(resultData, group) {
			const {
				list,
				users,
				files,
				tariffRestrictions = {}
			} = resultData;
			const isHistoryLimitExceeded = Boolean(tariffRestrictions.isHistoryLimitExceeded);
			const historyLimitPromise = this.store.dispatch('sidebar/files/setHistoryLimitExceeded', {
				chatId: this.chatId,
				isHistoryLimitExceeded
			});
			const addUsersPromise = this.userManager.setUsersToModel(users);
			const setFilesPromise = this.store.dispatch('files/set', files);
			const sortedGroups = {};
			list.forEach(file => {
				if (!sortedGroups[file.group]) {
					sortedGroups[file.group] = [];
				}
				sortedGroups[file.group].push(file);
			});
			const setSidebarFilesPromises = [];
			Object.keys(sortedGroups).forEach(groupName => {
				const listByType = sortedGroups[groupName];
				setSidebarFilesPromises.push(this.store.dispatch('sidebar/files/setSearch', {
					chatId: this.chatId,
					files: listByType,
					group: groupName
				}), this.store.dispatch('sidebar/files/setHasNextPageSearch', {
					chatId: this.chatId,
					group: groupName,
					hasNextPage: listByType.length === REQUEST_ITEMS_LIMIT$5
				}), this.store.dispatch('sidebar/files/setLastIdSearch', {
					chatId: this.chatId,
					group: groupName,
					...getPageCursor(listByType, usesDateOrder(group) && groupName === group)
				}));
			});
			return Promise.all([setFilesPromise, addUsersPromise, historyLimitPromise, ...setSidebarFilesPromises]);
		}
		loadNextPage(group, searchQuery) {
			if (this.#query !== searchQuery) {
				this.#query = searchQuery;
			}
			return this.request(group);
		}
		getQueryParams(group) {
			const queryParams = {
				CHAT_ID: this.chatId,
				SEARCH_FILE_NAME: this.#query,
				GROUP: group.toUpperCase(),
				LIMIT: REQUEST_ITEMS_LIMIT$5
			};
			const lastId = this.store.getters['sidebar/files/getSearchResultCollectionLastId'](this.chatId, group);
			if (!usesDateOrder(group)) {
				if (lastId > 0) {
					queryParams.LAST_ID = lastId;
				}
				return queryParams;
			}

			// the search over the tab goes by the same order and the same cursor, otherwise it shows the
			// records in an order the tab itself does not have
			queryParams.ORDER = {
				...SidebarFileDateOrder
			};
			const lastDate = this.store.getters['sidebar/files/getSearchResultCollectionLastDate'](this.chatId, group);
			// an incomplete pair is a wrong request, so the cursor goes in only once a page has come back
			if (lastId > 0 && main_core.Type.isStringFilled(lastDate)) {
				queryParams.LAST_ID = lastId;
				queryParams.LAST_DATE = lastDate;
			}
			return queryParams;
		}
	}

	// @vue/component
	const MediaDetailItem = {
		name: 'MediaDetailItem',
		components: {
			MessageAvatar: im_v2_component_elements_avatar.MessageAvatar
		},
		props: {
			fileItem: {
				type: Object,
				required: true
			}
		},
		emits: ['contextMenuClick'],
		data() {
			return {
				showContextButton: false,
				videoDuration: 0
			};
		},
		computed: {
			AvatarSize: () => im_v2_component_elements_avatar.AvatarSize,
			sidebarFileItem() {
				return this.fileItem;
			},
			file() {
				return this.$store.getters['files/get'](this.sidebarFileItem.fileId, true);
			},
			previewPicture() {
				if (!this.hasPreview) {
					return {};
				}
				return {
					backgroundImage: `url('${this.imageSrc}')`
				};
			},
			hasPreview() {
				return main_core.Type.isStringFilled(this.file.urlPreview);
			},
			isImage() {
				return this.file.type === 'image';
			},
			isVideo() {
				return this.file.type === 'video';
			},
			viewerAttributes() {
				return im_v2_lib_utils.Utils.file.getViewerDataAttributes({
					viewerAttributes: this.file.viewerAttrs,
					previewImageSrc: this.imageSrc,
					context: im_v2_const.FileViewerContext.sidebarTabMedia
				});
			},
			videoDurationText() {
				if (this.videoDuration === 0) {
					return '--:--';
				}
				return this.formatTime(this.videoDuration);
			},
			canBeOpenedWithViewer() {
				return this.file.viewerAttrs && BX.UI?.Viewer;
			},
			imageSrc() {
				const isAnimation = ['gif', 'webp'].includes(this.file.extension);
				return isAnimation ? this.file.urlShow : this.file.urlPreview;
			}
		},
		methods: {
			formatTime(rawSeconds) {
				rawSeconds = Math.floor(rawSeconds);
				const durationHours = Math.floor(rawSeconds / 60 / 60);
				if (durationHours > 0) {
					rawSeconds -= durationHours * 60 * 60;
				}
				const durationMinutes = Math.floor(rawSeconds / 60);
				if (durationMinutes > 0) {
					rawSeconds -= durationMinutes * 60;
				}
				const hours = durationHours > 0 ? `${durationHours}:` : '';
				const minutes = hours > 0 ? `${durationMinutes.toString().padStart(2, '0')}:` : `${durationMinutes}:`;
				const seconds = rawSeconds.toString().padStart(2, '0');
				return hours + minutes + seconds;
			},
			handleVideoEvent() {
				if (!this.$refs.video) {
					return;
				}
				this.videoDuration = this.$refs.video.duration;
			},
			onContextMenuClick(event) {
				this.$emit('contextMenuClick', {
					sidebarFile: this.sidebarFileItem,
					file: this.file,
					messageId: this.sidebarFileItem.messageId
				}, event.currentTarget);
			},
			download() {
				if (this.file.progress !== 100 || this.canBeOpenedWithViewer) {
					return;
				}
				window.open(this.file.urlDownload, '_blank');
			}
		},
		template: `
		<div 
			class="bx-im-sidebar-file-media-detail-item__container bx-im-sidebar-file-media-detail-item__scope"
			data-testid="im-sidebar-media-detail-item"
			@mouseover="showContextButton = true"
			@mouseleave="showContextButton = false"
		>
			<div class="bx-im-sidebar-file-media-detail-item__header-container">
				<div class="bx-im-sidebar-file-media-detail-item__avatar-container">
					<MessageAvatar 
						:messageId="sidebarFileItem.messageId" 
						:authorId="sidebarFileItem.authorId"
						:size="AvatarSize.S" 
					/>
				</div>
				<button
					v-if="showContextButton"
					class="bx-im-sidebar-file-media-detail-item__context-menu bx-im-messenger__context-menu-icon"
					@click="onContextMenuClick"
				></button>
			</div>
			<div
				v-if="isImage"
				class="bx-im-sidebar-file-media-detail-item__content --image" 
				:style="previewPicture"
				v-bind="viewerAttributes"
				:title="file.name"
				@click="download"
			>
			</div>
			<div
				v-if="isVideo"
				class="bx-im-sidebar-file-media-detail-item__content --video"
				:style="previewPicture"
				v-bind="viewerAttributes"
				:title="file.name"
				@click="download"
			>
				<video
					v-show="!hasPreview"
					:src="file.urlDownload"
					ref="video"
					class="bx-im-sidebar-file-media-detail-item__video" 
					preload="metadata" 
					@durationchange="handleVideoEvent"
					@loadeddata="handleVideoEvent"
					@loadedmetadata="handleVideoEvent"
				></video>
			</div>
			<div v-if="isVideo" class="bx-im-sidebar-file-media-detail-item__video-controls">
				<span class="bx-im-sidebar-file-media-detail-item__video-controls-icon"></span>
				<span class="bx-im-sidebar-file-media-detail-item__video-controls-time">{{ videoDurationText }}</span>
			</div>
		</div>
	`
	};

	class FileManager {
		constructor() {
			this.store = im_v2_application_core.Core.getStore();
			this.diskService = new im_v2_provider_service_disk.DiskService();
		}
		delete(sidebarFile) {
			im_v2_lib_playback.PlaybackService.getInstanceIfCreated()?.handleFileDeleted(sidebarFile.fileId);
			im_v2_lib_playback.PlaybackQueue.getInstanceIfCreated()?.handleFileDeleted(sidebarFile.fileId);
			void this.store.dispatch('sidebar/files/delete', {
				dialogId: sidebarFile.chatId,
				id: sidebarFile.id
			});
			void this.diskService.delete({
				chatId: sidebarFile.chatId,
				fileId: sidebarFile.fileId
			});
		}
		saveOnDisk(fileIds) {
			return this.diskService.save(fileIds);
		}
	}

	class FileMenu extends SidebarMenu {
		constructor(applicationContext) {
			super(applicationContext);
			this.id = 'im-sidebar-context-menu';
			this.mediaManager = new FileManager();
		}
		getMenuItems() {
			return [this.getOpenContextMessageItem(), this.getDownloadFileItem(), this.getSaveFileOnDiskItem(), this.getDeleteFileItem()];
		}
		getDownloadFileItem() {
			const {
				file
			} = this.context;
			if (im_v2_lib_feature.VideoNoteDownloadManager.isForbiddenFor(file) || !file.urlDownload) {
				return null;
			}
			return {
				title: main_core.Loc.getMessage('IM_SIDEBAR_MENU_DOWNLOAD_FILE'),
				dataset: {
					testid: 'im-sidebar-menu-download-file'
				},
				onClick: async function () {
					this.menuInstance.close();
					await im_v2_lib_menu.MenuFileActions.download(file);
				}.bind(this)
			};
		}
		getSaveFileOnDiskItem() {
			if (im_v2_lib_feature.VideoNoteDownloadManager.isForbiddenFor(this.context.file) || !this.context.sidebarFile.fileId) {
				return null;
			}
			return {
				title: main_core.Loc.getMessage('IM_SIDEBAR_MENU_SAVE_FILE_ON_DISK_MSGVER_1'),
				dataset: {
					testid: 'im-sidebar-menu-save-on-disk'
				},
				onClick: async function () {
					this.menuInstance.close();
					try {
						await this.mediaManager.saveOnDisk([this.context.sidebarFile.fileId]);
						im_v2_lib_notifier.Notifier.file.onDiskSaveComplete();
					} catch (error) {
						im_v2_lib_menu.MenuFileActions.notifyError(error);
					}
				}.bind(this)
			};
		}
		getDeleteFileItem() {
			if (!this.canDeleteOwnItem(this.context.sidebarFile.authorId)) {
				return null;
			}
			return {
				title: main_core.Loc.getMessage('IM_SIDEBAR_MENU_DELETE_FILE'),
				dataset: {
					testid: 'im-sidebar-menu-delete-file'
				},
				onClick: function () {
					this.mediaManager.delete(this.context.sidebarFile);
					this.menuInstance.close();
				}.bind(this)
			};
		}
	}

	const DEFAULT_MIN_TOKEN_SIZE$7 = 3;

	// @vue/component
	const MediaTab = {
		name: 'MediaTab',
		components: {
			DateGroup,
			MediaDetailItem,
			DetailEmptyState,
			StartState: DetailEmptyState,
			DetailEmptySearchState,
			Loader: im_v2_component_elements_loader.Loader
		},
		props: {
			dialogId: {
				type: String,
				required: true
			},
			searchResult: {
				type: Array,
				required: false,
				default: () => []
			},
			isSearch: {
				type: Boolean,
				required: false
			},
			isLoadingSearch: {
				type: Boolean,
				required: false
			},
			searchQuery: {
				type: String,
				default: ''
			}
		},
		data() {
			return {
				isLoading: false,
				minTokenSize: DEFAULT_MIN_TOKEN_SIZE$7
			};
		},
		computed: {
			SidebarDetailBlock: () => im_v2_const.SidebarDetailBlock,
			dialog() {
				return this.$store.getters['chats/get'](this.dialogId, true);
			},
			chatId() {
				return this.dialog.chatId;
			},
			files() {
				if (this.isSearch) {
					return this.$store.getters['sidebar/files/getSearchResultCollection'](this.chatId, im_v2_const.SidebarFileGroups.media);
				}
				return this.$store.getters['sidebar/files/get'](this.chatId, im_v2_const.SidebarFileGroups.media);
			},
			formattedCollection() {
				return this.collectionFormatter.format(this.files);
			},
			isEmptyState() {
				return this.formattedCollection.length === 0;
			},
			isSearchQueryMinimumSize() {
				return this.searchQuery.length < this.minTokenSize;
			}
		},
		created() {
			this.initSettings();
			this.service = new File({
				dialogId: this.dialogId
			});
			this.serviceSearch = new FileSearch({
				dialogId: this.dialogId
			});
			this.collectionFormatter = new SidebarCollectionFormatter();
			this.contextMenu = new FileMenu({
				emitter: this.getEmitter()
			});
		},
		beforeUnmount() {
			this.collectionFormatter.destroy();
			this.contextMenu.destroy();
		},
		methods: {
			initSettings() {
				const settings = main_core.Extension.getSettings('im.v2.component.sidebar');
				this.minTokenSize = settings.get('minSearchTokenSize', DEFAULT_MIN_TOKEN_SIZE$7);
			},
			onContextMenuClick(event, target) {
				const item = {
					...event,
					dialogId: this.dialogId
				};
				this.contextMenu.openMenu(item, target);
			},
			needToLoadNextPage(event) {
				const target = event.target;
				const isAtThreshold = target.scrollTop + target.clientHeight >= target.scrollHeight - target.clientHeight;
				const nameGetter = this.searchQuery.length > 0 ? 'sidebar/files/hasNextPageSearch' : 'sidebar/files/hasNextPage';
				const hasNextPage = this.$store.getters[nameGetter](this.chatId, im_v2_const.SidebarFileGroups.media);
				return isAtThreshold && hasNextPage;
			},
			async onScroll(event) {
				this.contextMenu.destroy();
				if (this.isLoading || !this.needToLoadNextPage(event)) {
					return;
				}
				this.isLoading = true;
				if (this.isSearchQueryMinimumSize) {
					await this.service.loadNextPage(im_v2_const.SidebarFileGroups.media);
				} else {
					await this.serviceSearch.loadNextPage(im_v2_const.SidebarFileGroups.media, this.searchQuery);
				}
				this.isLoading = false;
			},
			getEmitter() {
				return this.$Bitrix.eventEmitter;
			},
			loc(phraseCode) {
				return this.$Bitrix.Loc.getMessage(phraseCode);
			}
		},
		template: `
		<div class="bx-im-sidebar-file-media-detail__scope bx-im-sidebar-detail__container" @scroll="onScroll">
			<div v-for="dateGroup in formattedCollection" class="bx-im-sidebar-file-media-detail__date-group_container">
				<DateGroup :dateText="dateGroup.dateGroupTitle" />
				<div class="bx-im-sidebar-file-media-detail__items-group">
					<MediaDetailItem
						v-for="file in dateGroup.items"
						:fileItem="file"
						@contextMenuClick="onContextMenuClick"
					/>
				</div>
			</div>
			<template v-if="!isLoading && !isLoadingSearch">
				<template v-if="isSearch">
					<StartState
						v-if="searchQuery.length === 0"
						:title="loc('IM_SIDEBAR_SEARCH_RESULT_START_TITLE')"
						:iconType="SidebarDetailBlock.messageSearch"
					/>
					<DetailEmptySearchState
						v-else-if="isEmptyState"
						:title="loc('IM_SIDEBAR_MESSAGE_SEARCH_NOT_FOUND_EXTENDED')"
						:subTitle="loc('IM_SIDEBAR_MESSAGE_SEARCH_NOT_FOUND_DESCRIPTION_EXTENDED')"
					/>
				</template>
				<DetailEmptyState
					v-else-if="isEmptyState"
					:title="loc('IM_SIDEBAR_MEDIA_EMPTY')"
					:iconType="SidebarDetailBlock.media"
				/>
			</template>
			<Loader v-if="isLoading || isLoadingSearch" class="bx-im-sidebar-detail__loader-container" />
		</div>
	`
	};

	// @vue/component
	const AudioDetailItem = {
		name: 'AudioDetailItem',
		components: {
			AudioPlayer: im_v2_component_elements_player.AudioPlayer
		},
		props: {
			fileItem: {
				type: Object,
				required: true
			}
		},
		emits: ['contextMenuClick'],
		computed: {
			PlaylistScope: () => im_v2_const.PlaylistScope,
			sidebarFileItem() {
				return this.fileItem;
			},
			file() {
				return this.$store.getters['files/get'](this.sidebarFileItem.fileId, true);
			},
			audioUrl() {
				return this.file.urlDownload;
			}
		},
		methods: {
			onContextMenuClick(event) {
				this.$emit('contextMenuClick', {
					sidebarFile: this.sidebarFileItem,
					file: this.file,
					messageId: this.sidebarFileItem.messageId
				}, event.currentTarget);
			}
		},
		template: `
		<div
			class="bx-im-sidebar-file-audio-detail-item__container bx-im-sidebar-file-audio-detail-item__scope"
			data-testid="im-sidebar-audio-item"
		>
			<AudioPlayer
				:src="audioUrl"
				:file="file"
				:messageId="sidebarFileItem.messageId"
				:authorId="sidebarFileItem.authorId"
				:withTranscription="false"
				:playlistScope="PlaylistScope.sidebar"
				@contextMenuClick="onContextMenuClick"
			/>
		</div>
	`
	};

	// The activatable element of the row, the one the roving set of the tab is built from. Exported so
	// that the filter of the focus zone names the same element the template does.
	const VIDEO_NOTE_ROW_CLASS = 'bx-im-sidebar-file-video-note-detail-item__row';
	const TYPE_ICON_SIZE = 22;
	const PROCESSING_INDICATOR_SIZE = 'S';

	// The transient statuses of an upload, listed one by one. `error` is not one of them: the record
	// will not be processed any more, and the indicator of the design system spins without an end.
	// A finished upload without an extracted frame is a missing preview, not processing either.
	const PROCESSING_STATUSES = [im_v2_const.FileStatus.upload, im_v2_const.FileStatus.wait, im_v2_const.FileStatus.progress, im_v2_const.FileStatus.preparing];

	/**
	 * Row of a video note in the "Audio" tab. The tab offers no playback for it: the record has no
	 * message model to feed a round player with, so a click goes to the message in the chat instead.
	 * Having no player also keeps the row out of the tab playlist: the chain of voice records passes by.
	 *
	 * To the eye the row is the voice row of the same tab, and the block model below repeats the one of
	 * `AudioPlayer` (`im.v2.component.elements.player`) element by element for that reason: the two are
	 * meant to differ by the picture in the circle, by what a press does and by the items of the menu -
	 * not by their metrics.
	 */
	// @vue/component
	const VideoNoteDetailItem = {
		name: 'VideoNoteDetailItem',
		components: {
			BIcon: ui_iconSet_api_vue.BIcon,
			MessageAvatar: im_v2_component_elements_avatar.MessageAvatar,
			ProgressBar: im_v2_component_elements_progressbar.ProgressBar,
			Timeline: im_v2_component_elements_player.Timeline
		},
		directives: {
			lazyload: ui_vue3_directives_lazyload.lazyload
		},
		props: {
			fileItem: {
				type: Object,
				required: true
			},
			dialogId: {
				type: String,
				required: true
			},
			// the row carries no date of its own: it lives in the title of the date group above the row
			dateText: {
				type: String,
				required: true
			},
			isTabActive: {
				type: Boolean,
				default: true
			}
		},
		emits: ['contextMenuClick'],
		data() {
			return {
				videoDuration: 0,
				isRowSeen: false
			};
		},
		computed: {
			AvatarSize: () => im_v2_component_elements_avatar.AvatarSize,
			Outline: () => ui_iconSet_api_vue.Outline,
			rowClass: () => VIDEO_NOTE_ROW_CLASS,
			TYPE_ICON_SIZE: () => TYPE_ICON_SIZE,
			PROCESSING_INDICATOR_SIZE: () => PROCESSING_INDICATOR_SIZE,
			sidebarFileItem() {
				return this.fileItem;
			},
			file() {
				return this.$store.getters['files/get'](this.sidebarFileItem.fileId, true);
			},
			isProcessing() {
				return PROCESSING_STATUSES.includes(this.file.status);
			},
			hasPreview() {
				return main_core.Type.isStringFilled(this.file.urlPreview);
			},
			// The length of a note is not what the download policy takes away, and a restricted one comes
			// without urlDownload, so the metadata is read from the address to show the file.
			durationSourceUrl() {
				return this.file.urlShow || this.file.urlDownload;
			},
			// The metadata request is the whole cost of the duration, and the list of the tab is not
			// virtualised: a source handed to the browser right away is a request for every row of the page.
			// So it waits for the row to be seen and leaves once the value is in — the source has nothing
			// more to give.
			hasDurationSource() {
				return this.isRowSeen && this.videoDuration === 0 && !this.isProcessing && main_core.Type.isStringFilled(this.durationSourceUrl);
			},
			fileSize() {
				return im_v2_lib_utils.Utils.file.formatFileSize(this.file.size);
			},
			durationText() {
				return this.videoDuration > 0 ? im_v2_lib_utils.Utils.date.formatMediaDurationTime(this.videoDuration) : '--:--';
			},
			metaInfo() {
				return `${this.fileSize}, ${this.durationText}`;
			},
			captionText() {
				return this.isProcessing ? this.file.authorName : this.metaInfo;
			},
			processingStatusMap() {
				// the row has no cancel action, so the ring shows the record type instead of a cross
				return {
					[this.file.status]: {
						iconClass: ui_iconSet_api_vue.Outline.VIDEO_RECORD
					}
				};
			},
			// the type of the record, the round shape of the preview and the ring of the indicator are all
			// visual: the name of the row is the only channel that carries them to a screen reader
			accessibleName() {
				const phraseCode = this.isProcessing ? 'IM_SIDEBAR_VIDEO_NOTE_ITEM_PROCESSING_ARIA_LABEL' : 'IM_SIDEBAR_VIDEO_NOTE_ITEM_ARIA_LABEL';
				return this.loc(phraseCode, {
					'#AUTHOR_NAME#': this.file.authorName,
					'#DATE#': this.dateText
				});
			}
		},
		watch: {
			// the record finishes processing on its own, with the focus never leaving where it is, so the
			// change has nothing to carry it but an announcement. The tab left for another one keeps its
			// rows mounted under KeepAlive, and what happens there is not on the screen to be announced.
			isProcessing(isProcessing) {
				if (isProcessing || !this.isTabActive) {
					return;
				}
				ui_a11y.LiveAnnouncer.announce(this.accessibleName);
			}
		},
		mounted() {
			this.watchRowVisibility();
		},
		beforeUnmount() {
			this.stopWatchingRowVisibility();
		},
		methods: {
			watchRowVisibility() {
				// without the observer the row behaves as it did before: the source is mounted right away
				if (typeof IntersectionObserver === 'undefined') {
					this.isRowSeen = true;
					return;
				}
				this.rowObserver = new IntersectionObserver(entries => {
					if (!entries.some(entry => entry.isIntersecting)) {
						return;
					}

					// the row is seen once and for good: the duration is read a single time
					this.isRowSeen = true;
					this.stopWatchingRowVisibility();
				});
				this.rowObserver.observe(this.$refs.row);
			},
			stopWatchingRowVisibility() {
				this.rowObserver?.disconnect();
				this.rowObserver = null;
			},
			getProcessingStatuses() {
				return PROCESSING_STATUSES;
			},
			onItemClick() {
				this.getEmitter().emit(im_v2_const.EventType.dialog.goToMessageContext, {
					messageId: this.sidebarFileItem.messageId,
					dialogId: this.dialogId
				});
			},
			onVideoMetadata() {
				const duration = this.$refs.durationSource?.duration;
				if (!Number.isFinite(duration) || duration <= 0) {
					return;
				}
				this.videoDuration = duration;
			},
			onRowKeydown(event) {
				// a div with `role="button"` gets no native activation by Enter and Space
				if (event.key !== 'Enter' && event.key !== ' ') {
					return;
				}

				// Space would otherwise scroll the tab, Enter would otherwise leak into the chat input
				event.preventDefault();
				this.onItemClick();
			},
			onContextMenuClick(event) {
				this.$emit('contextMenuClick', {
					sidebarFile: this.sidebarFileItem,
					file: this.file,
					messageId: this.sidebarFileItem.messageId
				}, event.currentTarget);
			},
			getEmitter() {
				return this.$Bitrix.eventEmitter;
			},
			loc(phraseCode, replacements = {}) {
				return this.$Bitrix.Loc.getMessage(phraseCode, replacements);
			}
		},
		template: `
		<div
			class="bx-im-sidebar-file-video-note-detail-item__container bx-im-sidebar-file-video-note-detail-item__scope"
			data-testid="im-sidebar-video-note-item-row"
		>
			<!-- The menu button is a sibling of the activatable element, not its child: a focusable
					 descendant of role="button" is presentational by ARIA (axe nested-interactive). -->
			<div
				ref="row"
				:class="rowClass"
				class="--focus-visible"
				data-testid="im-sidebar-video-note-item"
				role="button"
				tabindex="-1"
				:aria-label="accessibleName"
				@click.stop="onItemClick"
				@keydown="onRowKeydown"
			>
				<div class="bx-im-sidebar-file-video-note-detail-item__preview-wrap">
					<div class="bx-im-sidebar-file-video-note-detail-item__preview">
						<img
							v-if="hasPreview"
							v-lazyload
							data-lazyload-dont-hide
							:data-lazyload-src="file.urlPreview"
							class="bx-im-sidebar-file-video-note-detail-item__frame"
							data-testid="im-sidebar-video-note-item-preview"
							alt=""
						/>
						<div
							v-else
							class="bx-im-sidebar-file-video-note-detail-item__type-icon"
							data-testid="im-sidebar-video-note-item-type-icon"
						>
							<BIcon :name="Outline.VIDEO_RECORD" :size="TYPE_ICON_SIZE" />
						</div>
					</div>
					<!-- The ring of the indicator is wider than the circle it surrounds, so it lies beside
							 the clipped preview instead of inside it - the way the round message of the chat
							 layers the same indicator over its player. -->
					<div
						v-if="isProcessing"
						class="bx-im-sidebar-file-video-note-detail-item__processing"
						data-testid="im-sidebar-video-note-item-processing"
					>
						<ProgressBar
							:item="file"
							:size="PROCESSING_INDICATOR_SIZE"
							:handleStatus="getProcessingStatuses()"
							:statusMap="processingStatusMap"
						/>
					</div>
					<div class="bx-im-sidebar-file-video-note-detail-item__author-avatar">
						<MessageAvatar
							:messageId="sidebarFileItem.messageId"
							:authorId="sidebarFileItem.authorId"
							:size="AvatarSize.XS"
							aria-hidden="true"
						/>
					</div>
				</div>
				<video
					v-if="hasDurationSource"
					ref="durationSource"
					:src="durationSourceUrl"
					class="bx-im-sidebar-file-video-note-detail-item__duration-source"
					preload="metadata"
					@durationchange="onVideoMetadata"
					@loadeddata="onVideoMetadata"
					@loadedmetadata="onVideoMetadata"
				></video>
				<div class="bx-im-sidebar-file-video-note-detail-item__content">
					<div class="bx-im-sidebar-file-video-note-detail-item__timeline">
						<!-- The waveform is a sprite of five drawings, not the spectrum of this record: the
								 row reads no samples and plays nothing. Being a picture, it stays away from a
								 screen reader, and the processing of the record is drawn on the preview alone,
								 so the shape of the row does not change under it. -->
						<div
							class="bx-im-sidebar-file-video-note-detail-item__waveform"
							data-testid="im-sidebar-video-note-item-waveform"
							aria-hidden="true"
						>
							<Timeline :timeCurrent="0" :timeTotal="0" :withSeeking="false" />
						</div>
						<div
							class="bx-im-sidebar-file-video-note-detail-item__caption-text --ellipsis"
							data-testid="im-sidebar-video-note-item-caption"
						>{{ captionText }}</div>
					</div>
				</div>
			</div>
			<button
				type="button"
				class="bx-im-messenger__context-menu-icon bx-im-sidebar-file-video-note-detail-item__context-menu"
				data-testid="im-sidebar-video-note-item-context-menu"
				:aria-label="loc('IM_SIDEBAR_VIDEO_NOTE_ITEM_MENU_ARIA_LABEL')"
				@click.stop="onContextMenuClick"
			></button>
		</div>
	`
	};

	const DEFAULT_MIN_TOKEN_SIZE$6 = 3;

	// @vue/component
	const AudioTab = {
		name: 'AudioTab',
		components: {
			DetailEmptyState,
			AudioDetailItem,
			VideoNoteDetailItem,
			DateGroup,
			StartState: DetailEmptyState,
			DetailEmptySearchState,
			Loader: im_v2_component_elements_loader.Loader
		},
		props: {
			dialogId: {
				type: String,
				required: true
			},
			searchResult: {
				type: Array,
				required: false,
				default: () => []
			},
			isSearch: {
				type: Boolean,
				required: false
			},
			isLoadingSearch: {
				type: Boolean,
				required: false
			},
			searchQuery: {
				type: String,
				default: ''
			}
		},
		data() {
			return {
				isLoadingFirstPage: false,
				isLoadingNextPage: false,
				minTokenSize: DEFAULT_MIN_TOKEN_SIZE$6,
				isActive: true
			};
		},
		computed: {
			SidebarDetailBlock: () => im_v2_const.SidebarDetailBlock,
			files() {
				const nameGetter = this.isSearch ? 'sidebar/files/getSearchResultCollection' : 'sidebar/files/get';
				const collection = this.$store.getters[nameGetter](this.chatId, im_v2_const.SidebarFileGroups.audio);

				// the record of the panel outlives the Disk object it points at, and both kinds of row read
				// the file itself: the shape of the row comes from there, and so does the url it plays
				return collection.filter(fileItem => {
					return this.$store.getters['files/isInCollection']({
						fileId: fileItem.fileId
					});
				});
			},
			formattedCollection() {
				return this.collectionFormatter.format(this.files);
			},
			isEmptyState() {
				return this.formattedCollection.length === 0;
			},
			dialog() {
				return this.$store.getters['chats/get'](this.dialogId, true);
			},
			chatId() {
				return this.dialog.chatId;
			},
			isSearchQueryMinimumSize() {
				return this.searchQuery.length < this.minTokenSize;
			},
			// the first page and the next one are asked for by different entry points and can be in flight
			// together: on a single flag the one finishing first takes the indicator away from the other
			isLoading() {
				return this.isLoadingFirstPage || this.isLoadingNextPage;
			}
		},
		watch: {
			// the tab lives under KeepAlive and is mounted once, so the first page skipped with the search
			// open has nothing else left to ask for it
			isSearch(isSearch) {
				if (isSearch) {
					return;
				}
				void this.loadFirstPage();
			}
		},
		created() {
			this.initSettings();
			this.service = new File({
				dialogId: this.dialogId
			});
			this.serviceSearch = new FileSearch({
				dialogId: this.dialogId
			});
			this.collectionFormatter = new SidebarCollectionFormatter();
			this.contextMenu = new FileMenu({
				emitter: this.getEmitter()
			});
			this.focusZone = null;
		},
		mounted() {
			this.enableFocusZone();

			// with the search open the list comes from the results of the search, so the main collection
			// the first page would land in is not on the screen
			if (this.isSearch) {
				return;
			}
			void this.loadFirstPage();
		},
		// the panel keeps its tabs alive: a tab left for another one is not unmounted, so it has to give
		// up its tab stop and take it back itself
		activated() {
			this.isActive = true;
			this.enableFocusZone();
		},
		deactivated() {
			this.isActive = false;
			this.disableFocusZone();
		},
		beforeUnmount() {
			this.destroyFocusZone();
			this.collectionFormatter.destroy();
			this.contextMenu.destroy();
		},
		methods: {
			initSettings() {
				const settings = main_core.Extension.getSettings('im.v2.component.sidebar');
				this.minTokenSize = settings.get('minSearchTokenSize', DEFAULT_MIN_TOKEN_SIZE$6);
			},
			onContextMenuClick(event, target) {
				const item = {
					...event,
					dialogId: this.dialogId
				};
				this.contextMenu.openMenu(item, target);
			},
			needToLoadNextPage(event) {
				const target = event.target;
				const isAtThreshold = target.scrollTop + target.clientHeight >= target.scrollHeight - target.clientHeight;
				const nameGetter = this.searchQuery.length > 0 ? 'sidebar/files/hasNextPageSearch' : 'sidebar/files/hasNextPage';
				const hasNextPage = this.$store.getters[nameGetter](this.chatId, im_v2_const.SidebarFileGroups.audio);
				return isAtThreshold && hasNextPage;
			},
			// A list of video note rows holds nothing focusable, which leaves the scrolling container, and
			// the loading of the next page with it, unreachable by keyboard (axe: scrollable-region-focusable).
			// The filter leaves the play button of a voice row and the menu button of a row out of the
			// roving set: both are tab stops of their own.
			enableFocusZone() {
				const container = this.$refs.scrollContainer;
				if (!container) {
					return;
				}
				if (!this.focusZone) {
					this.focusZone = im_v2_lib_a11y.createListFocusZone(container, {
						focusableElementFilter: element => {
							return element.classList.contains(VIDEO_NOTE_ROW_CLASS);
						}
					});
				}
				this.focusZone.activate();
			},
			disableFocusZone() {
				this.focusZone?.deactivate();
			},
			destroyFocusZone() {
				this.disableFocusZone();
				this.focusZone = null;
			},
			// the tab asks the service for its own page: the boundary written by the initial load of the
			// sidebar was counted in another order
			async loadFirstPage() {
				// mounting and the closing of the search both ask for the first page: a second request would
				// go with the cursor of the one still in flight and replace the list twice
				if (this.isLoadingFirstPage) {
					return;
				}
				this.isLoadingFirstPage = true;
				await this.service.loadFirstPage(im_v2_const.SidebarFileGroups.audio);
				this.isLoadingFirstPage = false;

				// the tab is opened by a click and loads its first page right away, so the answer arrives
				// while the user is waiting for it: an empty tab has to say so, not just draw itself
				if (this.isEmptyState) {
					ui_a11y.LiveAnnouncer.announce(this.loc('IM_SIDEBAR_AUDIO_EMPTY_MSGVER_1'));
				}
			},
			async onScroll(event) {
				this.contextMenu.destroy();
				if (this.isLoading || !this.needToLoadNextPage(event)) {
					return;
				}
				this.isLoadingNextPage = true;
				if (this.isSearchQueryMinimumSize) {
					await this.service.loadNextPage(im_v2_const.SidebarFileGroups.audio);
				} else {
					await this.serviceSearch.loadNextPage(im_v2_const.SidebarFileGroups.audio, this.searchQuery);
				}
				this.isLoadingNextPage = false;
			},
			isVideoNote(fileItem) {
				// the shape of the preview follows the file, not the server-side subtype of the record
				return this.$store.getters['files/get'](fileItem.fileId, true).isVideoNote;
			},
			getEmitter() {
				return this.$Bitrix.eventEmitter;
			},
			loc(phraseCode) {
				return this.$Bitrix.Loc.getMessage(phraseCode);
			}
		},
		template: `
		<div
			ref="scrollContainer"
			class="bx-im-sidebar-file-audio-detail__scope bx-im-sidebar-detail__container"
			data-testid="im-sidebar-audio-tab"
			@scroll="onScroll"
		>
			<div
				v-for="dateGroup in formattedCollection"
				:key="dateGroup.dateGroupTitle"
				class="bx-im-sidebar-file-audio-detail__date-group_container"
				data-testid="im-sidebar-audio-tab-date-group"
			>
				<DateGroup :dateText="dateGroup.dateGroupTitle" />
				<template v-for="file in dateGroup.items" :key="file.id">
					<VideoNoteDetailItem
						v-if="isVideoNote(file)"
						:fileItem="file"
						:dialogId="dialogId"
						:dateText="dateGroup.dateGroupTitle"
						:isTabActive="isActive"
						@contextMenuClick="onContextMenuClick"
					/>
					<AudioDetailItem
						v-else
						:fileItem="file"
						@contextMenuClick="onContextMenuClick"
					/>
				</template>
			</div>
			<template v-if="!isLoading && !isLoadingSearch">
				<template v-if="isSearch">
					<StartState
						v-if="searchQuery.length === 0"
						:title="loc('IM_SIDEBAR_SEARCH_RESULT_START_TITLE')"
						:iconType="SidebarDetailBlock.messageSearch"
						data-testid="im-sidebar-audio-tab-search-start"
					/>
					<DetailEmptySearchState
						v-else-if="isEmptyState"
						:title="loc('IM_SIDEBAR_MESSAGE_SEARCH_NOT_FOUND_EXTENDED')"
						:subTitle="loc('IM_SIDEBAR_MESSAGE_SEARCH_NOT_FOUND_DESCRIPTION_EXTENDED')"
						data-testid="im-sidebar-audio-tab-search-empty"
					/>
				</template>
				<DetailEmptyState
					v-else-if="isEmptyState"
					:title="loc('IM_SIDEBAR_AUDIO_EMPTY_MSGVER_1')"
					:iconType="SidebarDetailBlock.audio"
					data-testid="im-sidebar-audio-tab-empty"
				/>
			</template>
			<Loader
				v-if="isLoading || isLoadingSearch"
				class="bx-im-sidebar-detail__loader-container"
				data-testid="im-sidebar-audio-tab-loader"
			/>
		</div>
	`
	};

	// @vue/component
	const BriefItem = {
		name: 'BriefItem',
		components: {
			MessageAvatar: im_v2_component_elements_avatar.MessageAvatar,
			ChatTitle: im_v2_component_elements_chatTitle.ChatTitle
		},
		props: {
			brief: {
				type: Object,
				required: true
			},
			searchQuery: {
				type: String,
				default: '',
				required: false
			}
		},
		emits: ['contextMenuClick'],
		data() {
			return {
				showContextButton: false
			};
		},
		computed: {
			AvatarSize: () => im_v2_component_elements_avatar.AvatarSize,
			sidebarFileItem() {
				return this.brief;
			},
			file() {
				return this.$store.getters['files/get'](this.sidebarFileItem.fileId, true);
			},
			fileShortName() {
				const NAME_MAX_LENGTH = 15;
				const shortName = im_v2_lib_utils.Utils.file.getShortFileName(this.file.name, NAME_MAX_LENGTH);
				if (this.searchQuery.length === 0) {
					return main_core.Text.encode(shortName);
				}
				return im_v2_lib_textHighlighter.highlightText(main_core.Text.encode(shortName), this.searchQuery);
			},
			fileSize() {
				return im_v2_lib_utils.Utils.file.formatFileSize(this.file.size);
			},
			viewerAttributes() {
				return im_v2_lib_utils.Utils.file.getViewerDataAttributes({
					viewerAttributes: this.file.viewerAttrs,
					previewImageSrc: this.file.urlPreview,
					context: im_v2_const.FileViewerContext.sidebarTabBriefs
				});
			},
			isViewerAvailable() {
				return Object.keys(this.viewerAttributes).length > 0;
			}
		},
		methods: {
			download() {
				if (this.isViewerAvailable) {
					return;
				}
				window.open(this.file.urlDownload, '_blank');
			},
			onContextMenuClick(event) {
				this.$emit('contextMenuClick', {
					sidebarFile: this.sidebarFileItem,
					file: this.file,
					messageId: this.sidebarFileItem.messageId
				}, event.currentTarget);
			}
		},
		template: `
		<div 
			class="bx-im-sidebar-brief-item__container bx-im-sidebar-brief-item__scope"
			@mouseover="showContextButton = true"
			@mouseleave="showContextButton = false"
		>
			<div class="bx-im-sidebar-brief-item__icon-container"></div>
			<div class="bx-im-sidebar-brief-item__content-container">
				<div class="bx-im-sidebar-brief-item__content">
					<div class="bx-im-sidebar-brief-item__title" @click="download" v-bind="viewerAttributes">
						<span class="bx-im-sidebar-brief-item__title-text" :title="file.name" v-html="fileShortName"></span>
						<span class="bx-im-sidebar-brief-item__size-text">{{fileSize}}</span>
					</div>
					<div class="bx-im-sidebar-brief-item__author-container">
						<MessageAvatar 
							:messageId="sidebarFileItem.messageId"
							:authorId="sidebarFileItem.authorId"
							:size="AvatarSize.XS"
							class="bx-im-sidebar-brief-item__author-avatar" 
						/>
						<ChatTitle :dialogId="sidebarFileItem.authorId" :showItsYou="false" />
					</div>
				</div>
			</div>
			<button
				v-if="showContextButton"
				class="bx-im-messenger__context-menu-icon bx-im-sidebar-brief-item__context-menu-button"
				@click="onContextMenuClick"
			></button>
		</div>
	`
	};

	const DEFAULT_MIN_TOKEN_SIZE$5 = 3;

	// @vue/component
	const BriefTab = {
		name: 'BriefTab',
		components: {
			DateGroup,
			BriefItem,
			DetailEmptyState,
			StartState: DetailEmptyState,
			DetailEmptySearchState,
			Loader: im_v2_component_elements_loader.Loader
		},
		props: {
			dialogId: {
				type: String,
				required: true
			},
			searchResult: {
				type: Array,
				required: false,
				default: () => []
			},
			isSearch: {
				type: Boolean,
				required: false
			},
			isLoadingSearch: {
				type: Boolean,
				required: false
			},
			searchQuery: {
				type: String,
				default: ''
			}
		},
		data() {
			return {
				isLoading: false,
				minTokenSize: DEFAULT_MIN_TOKEN_SIZE$5
			};
		},
		computed: {
			SidebarDetailBlock: () => im_v2_const.SidebarDetailBlock,
			files() {
				if (this.isSearch) {
					return this.$store.getters['sidebar/files/getSearchResultCollection'](this.chatId, im_v2_const.SidebarFileGroups.brief);
				}
				return this.$store.getters['sidebar/files/get'](this.chatId, im_v2_const.SidebarFileGroups.brief);
			},
			formattedCollection() {
				return this.collectionFormatter.format(this.files);
			},
			isEmptyState() {
				return this.formattedCollection.length === 0;
			},
			dialog() {
				return this.$store.getters['chats/get'](this.dialogId, true);
			},
			chatId() {
				return this.dialog.chatId;
			},
			isSearchQueryMinimumSize() {
				return this.searchQuery.length < this.minTokenSize;
			}
		},
		created() {
			this.initSettings();
			this.service = new File({
				dialogId: this.dialogId
			});
			this.serviceSearch = new FileSearch({
				dialogId: this.dialogId
			});
			this.collectionFormatter = new SidebarCollectionFormatter();
			this.contextMenu = new FileMenu({
				emitter: this.getEmitter()
			});
		},
		beforeUnmount() {
			this.collectionFormatter.destroy();
			this.contextMenu.destroy();
		},
		methods: {
			initSettings() {
				const settings = main_core.Extension.getSettings('im.v2.component.sidebar');
				this.minTokenSize = settings.get('minSearchTokenSize', DEFAULT_MIN_TOKEN_SIZE$5);
			},
			onContextMenuClick(event, target) {
				const item = {
					...event,
					dialogId: this.dialogId
				};
				this.contextMenu.openMenu(item, target);
			},
			needToLoadNextPage(event) {
				const target = event.target;
				const isAtThreshold = target.scrollTop + target.clientHeight >= target.scrollHeight - target.clientHeight;
				const nameGetter = this.searchQuery.length > 0 ? 'sidebar/files/hasNextPageSearch' : 'sidebar/files/hasNextPage';
				const hasNextPage = this.$store.getters[nameGetter](this.chatId, im_v2_const.SidebarFileGroups.brief);
				return isAtThreshold && hasNextPage;
			},
			async onScroll(event) {
				this.contextMenu.destroy();
				if (this.isLoading || !this.needToLoadNextPage(event)) {
					return;
				}
				this.isLoading = true;
				if (this.isSearchQueryMinimumSize) {
					await this.service.loadNextPage(im_v2_const.SidebarFileGroups.brief);
				} else {
					await this.serviceSearch.loadNextPage(im_v2_const.SidebarFileGroups.brief, this.searchQuery);
				}
				this.isLoading = false;
			},
			getEmitter() {
				return this.$Bitrix.eventEmitter;
			},
			loc(phraseCode) {
				return this.$Bitrix.Loc.getMessage(phraseCode);
			}
		},
		template: `
		<div class="bx-im-sidebar-brief-detail__scope bx-im-sidebar-detail__container" @scroll="onScroll">
			<div v-for="dateGroup in formattedCollection" class="bx-im-sidebar-brief-detail__date-group_container">
				<DateGroup :dateText="dateGroup.dateGroupTitle"/>
				<BriefItem
					v-for="file in dateGroup.items"
					:brief="file"
					:searchQuery="searchQuery"
					@contextMenuClick="onContextMenuClick"
				/>
			</div>
			<template v-if="!isLoading && !isLoadingSearch">
				<template v-if="isSearch">
					<StartState
						v-if="searchQuery.length === 0"
						:title="loc('IM_SIDEBAR_SEARCH_RESULT_START_TITLE')"
						:iconType="SidebarDetailBlock.messageSearch"
					/>
					<DetailEmptySearchState
						v-else-if="isEmptyState"
						:title="loc('IM_SIDEBAR_MESSAGE_SEARCH_NOT_FOUND_EXTENDED')"
						:subTitle="loc('IM_SIDEBAR_MESSAGE_SEARCH_NOT_FOUND_DESCRIPTION_EXTENDED')"
					/>
				</template>
				<DetailEmptyState
					v-else-if="isEmptyState"
					:title="loc('IM_SIDEBAR_BRIEFS_EMPTY_MSGVER_2')"
					:iconType="SidebarDetailBlock.document"
				/>
			</template>
			<Loader v-if="isLoading || isLoadingSearch" class="bx-im-sidebar-detail__loader-container" />
		</div>
	`
	};

	// @vue/component
	const FileDetailItem = {
		name: 'FileDetailItem',
		components: {
			MessageAvatar: im_v2_component_elements_avatar.MessageAvatar,
			ChatTitle: im_v2_component_elements_chatTitle.ChatTitle
		},
		props: {
			fileItem: {
				type: Object,
				required: true
			},
			searchQuery: {
				type: String,
				default: '',
				required: false
			},
			viewerContext: {
				type: String,
				default: ''
			}
		},
		emits: ['contextMenuClick'],
		data() {
			return {
				showContextButton: false
			};
		},
		computed: {
			AvatarSize: () => im_v2_component_elements_avatar.AvatarSize,
			sidebarFileItem() {
				return this.fileItem;
			},
			file() {
				return this.$store.getters['files/get'](this.sidebarFileItem.fileId, true);
			},
			fileIconClass() {
				return `ui-icon ui-icon-file-${this.file.icon}`;
			},
			fileShortName() {
				const NAME_MAX_LENGTH = 15;
				const shortName = im_v2_lib_utils.Utils.file.getShortFileName(this.file.name, NAME_MAX_LENGTH);
				if (this.searchQuery.length === 0) {
					return main_core.Text.encode(shortName);
				}
				return im_v2_lib_textHighlighter.highlightText(main_core.Text.encode(shortName), this.searchQuery);
			},
			fileSize() {
				return im_v2_lib_utils.Utils.file.formatFileSize(this.file.size);
			},
			viewerAttributes() {
				return im_v2_lib_utils.Utils.file.getViewerDataAttributes({
					viewerAttributes: this.file.viewerAttrs,
					previewImageSrc: this.file.urlPreview,
					context: this.viewerContext
				});
			},
			isViewerAvailable() {
				return Object.keys(this.viewerAttributes).length > 0;
			},
			authorId() {
				return this.sidebarFileItem.authorId;
			},
			isCopilot() {
				return this.$store.getters['users/bots/isCopilot'](this.authorId);
			}
		},
		methods: {
			download() {
				if (this.isViewerAvailable) {
					return;
				}
				window.open(this.file.urlDownload, '_blank');
			},
			onContextMenuClick(event) {
				this.$emit('contextMenuClick', {
					sidebarFile: this.sidebarFileItem,
					file: this.file,
					messageId: this.sidebarFileItem.messageId
				}, event.currentTarget);
			}
		},
		template: `
		<div 
			class="bx-im-sidebar-file-detail-item__container bx-im-sidebar-file-detail-item__scope"
			data-testid="im-sidebar-file-detail-item"
			@mouseover="showContextButton = true"
			@mouseleave="showContextButton = false"
		>
			<div class="bx-im-sidebar-file-detail-item__icon-container">
				<div :class="fileIconClass"><i></i></div>
			</div>
			<div class="bx-im-sidebar-file-detail-item__content-container" v-bind="viewerAttributes">
				<div class="bx-im-sidebar-file-detail-item__content">
					<div class="bx-im-sidebar-file-detail-item__file-title" @click="download" :title="file.name">
						<span class="bx-im-sidebar-file-detail-item__file-title-text" v-html="fileShortName"></span>
						<span class="bx-im-sidebar-file-detail-item__file-size">{{fileSize}}</span>
					</div>
					<div class="bx-im-sidebar-file-detail-item__author-container">
						<template v-if="authorId > 0">
							<MessageAvatar
								:messageId="sidebarFileItem.messageId"
								:authorId="sidebarFileItem.authorId"
								:size="AvatarSize.XS"
								class="bx-im-sidebar-file-detail-item__author-avatar"
							/>
							<ChatTitle :dialogId="authorId" :showItsYou="false" :withLeftIcon="!isCopilot" />
						</template>
						<span v-else class="bx-im-sidebar-file-detail-item__system-author-text">
							{{ $Bitrix.Loc.getMessage('IM_SIDEBAR_SYSTEM_USER') }}
						</span>
					</div>
				</div>
			</div>
			<button
				v-if="showContextButton"
				class="bx-im-messenger__context-menu-icon" 
				data-testid="im-sidebar-file-detail-item-context-menu"
				@click="onContextMenuClick"
			></button>
		</div>
	`
	};

	const DEFAULT_MIN_TOKEN_SIZE$4 = 3;

	// @vue/component
	const FileTab = {
		name: 'FileTab',
		components: {
			DateGroup,
			FileDetailItem,
			DetailEmptyState,
			StartState: DetailEmptyState,
			DetailEmptySearchState,
			Loader: im_v2_component_elements_loader.Loader
		},
		props: {
			dialogId: {
				type: String,
				required: true
			},
			searchResult: {
				type: Array,
				required: false,
				default: () => []
			},
			isSearch: {
				type: Boolean,
				required: false
			},
			isLoadingSearch: {
				type: Boolean,
				required: false
			},
			searchQuery: {
				type: String,
				default: ''
			}
		},
		data() {
			return {
				isLoading: false,
				minTokenSize: DEFAULT_MIN_TOKEN_SIZE$4
			};
		},
		computed: {
			SidebarDetailBlock: () => im_v2_const.SidebarDetailBlock,
			FileViewerContext: () => im_v2_const.FileViewerContext,
			files() {
				if (this.isSearch) {
					return this.$store.getters['sidebar/files/getSearchResultCollection'](this.chatId, im_v2_const.SidebarFileGroups.file);
				}
				return this.$store.getters['sidebar/files/get'](this.chatId, im_v2_const.SidebarFileGroups.file);
			},
			formattedCollection() {
				return this.collectionFormatter.format(this.files);
			},
			isEmptyState() {
				return this.formattedCollection.length === 0;
			},
			dialog() {
				return this.$store.getters['chats/get'](this.dialogId, true);
			},
			chatId() {
				return this.dialog.chatId;
			},
			isSearchQueryMinimumSize() {
				return this.searchQuery.length < this.minTokenSize;
			}
		},
		created() {
			this.initSettings();
			this.service = new File({
				dialogId: this.dialogId
			});
			this.serviceSearch = new FileSearch({
				dialogId: this.dialogId
			});
			this.collectionFormatter = new SidebarCollectionFormatter();
			this.contextMenu = new FileMenu({
				emitter: this.getEmitter()
			});
		},
		beforeUnmount() {
			this.collectionFormatter.destroy();
			this.contextMenu.destroy();
		},
		methods: {
			initSettings() {
				const settings = main_core.Extension.getSettings('im.v2.component.sidebar');
				this.minTokenSize = settings.get('minSearchTokenSize', DEFAULT_MIN_TOKEN_SIZE$4);
			},
			onContextMenuClick(event, target) {
				const item = {
					...event,
					dialogId: this.dialogId
				};
				this.contextMenu.openMenu(item, target);
			},
			needToLoadNextPage(event) {
				const target = event.target;
				const isAtThreshold = target.scrollTop + target.clientHeight >= target.scrollHeight - target.clientHeight;
				const nameGetter = this.searchQuery.length > 0 ? 'sidebar/files/hasNextPageSearch' : 'sidebar/files/hasNextPage';
				const hasNextPage = this.$store.getters[nameGetter](this.chatId, im_v2_const.SidebarFileGroups.file);
				return isAtThreshold && hasNextPage;
			},
			async onScroll(event) {
				this.contextMenu.destroy();
				if (this.isLoading || !this.needToLoadNextPage(event)) {
					return;
				}
				this.isLoading = true;
				if (this.isSearchQueryMinimumSize) {
					await this.service.loadNextPage(im_v2_const.SidebarFileGroups.file);
				} else {
					await this.serviceSearch.loadNextPage(im_v2_const.SidebarFileGroups.file, this.searchQuery);
				}
				this.isLoading = false;
			},
			getEmitter() {
				return this.$Bitrix.eventEmitter;
			},
			loc(phraseCode, replacements = {}) {
				return this.$Bitrix.Loc.getMessage(phraseCode, replacements);
			}
		},
		template: `
		<div class="bx-im-sidebar-file-detail__scope bx-im-sidebar-detail__container" @scroll="onScroll">
			<div v-for="dateGroup in formattedCollection" class="bx-im-sidebar-file-detail__date-group_container">
				<DateGroup :dateText="dateGroup.dateGroupTitle" />
				<FileDetailItem
					v-for="file in dateGroup.items"
					:fileItem="file"
					:searchQuery="searchQuery"
					:viewerContext="FileViewerContext.sidebarTabFiles"
					@contextMenuClick="onContextMenuClick"
				/>
			</div>
			<template v-if="!isLoading && !isLoadingSearch">
				<template v-if="isSearch">
					<StartState
						v-if="searchQuery.length === 0"
						:title="loc('IM_SIDEBAR_SEARCH_RESULT_START_TITLE')"
						:iconType="SidebarDetailBlock.messageSearch"
					/>
					<DetailEmptySearchState
						v-else-if="isEmptyState"
						:title="loc('IM_SIDEBAR_MESSAGE_SEARCH_NOT_FOUND_EXTENDED')"
						:subTitle="loc('IM_SIDEBAR_MESSAGE_SEARCH_NOT_FOUND_DESCRIPTION_EXTENDED')"
					/>
				</template>
				<DetailEmptyState
					v-else-if="isEmptyState"
					:title="loc('IM_SIDEBAR_FILES_EMPTY')"
					:iconType="SidebarDetailBlock.document"
				/>
			</template>
			<Loader v-if="isLoading || isLoadingSearch" class="bx-im-sidebar-detail__loader-container" />
		</div>
	`
	};

	const DEFAULT_MIN_TOKEN_SIZE$3 = 3;

	// @vue/component
	const FilePanel = {
		name: 'FilePanel',
		components: {
			DetailHeader,
			DetailTabs,
			MediaTab,
			AudioTab,
			FileTab,
			BriefTab,
			Loader: im_v2_component_elements_loader.Loader,
			TariffLimit
		},
		props: {
			dialogId: {
				type: String,
				required: true
			},
			secondLevel: {
				type: Boolean,
				default: false
			}
		},
		data() {
			return {
				tab: im_v2_const.SidebarFileTabGroups.media,
				isSearchHeaderOpened: false,
				searchQuery: '',
				searchResult: [],
				currentServerQueries: 0,
				isLoading: false,
				minTokenSize: DEFAULT_MIN_TOKEN_SIZE$3
			};
		},
		computed: {
			SidebarDetailBlock: () => im_v2_const.SidebarDetailBlock,
			tabComponentName() {
				return `${main_core.Text.capitalize(this.tab)}Tab`;
			},
			tabs() {
				const tabTypes = Object.values(im_v2_const.SidebarFileTabGroups);
				const canShowBriefs = im_v2_lib_feature.FeatureManager.isFeatureAvailable(im_v2_lib_feature.Feature.sidebarBriefs) && im_v2_lib_sidebar.SidebarManager.getInstance().getConfig(this.dialogId).areCallsEnabled();
				if (!canShowBriefs) {
					return tabTypes.filter(tab => tab !== im_v2_const.SidebarDetailBlock.brief);
				}
				return tabTypes;
			},
			preparedQuery() {
				return this.searchQuery.trim().toLowerCase();
			},
			isSearchQueryMinimumSize() {
				return this.preparedQuery.length < this.minTokenSize;
			},
			dialog() {
				return this.$store.getters['chats/get'](this.dialogId, true);
			},
			chatId() {
				return this.dialog.chatId;
			},
			hasHistoryLimit() {
				return this.$store.getters['sidebar/files/isHistoryLimitExceeded'](this.chatId);
			}
		},
		watch: {
			preparedQuery(newQuery, previousQuery) {
				if (newQuery === previousQuery) {
					return;
				}
				this.cleanSearchResult();
				this.startSearch();
			}
		},
		created() {
			this.initSettings();
			this.service = new File({
				dialogId: this.dialogId,
				tab: this.tab
			});
			this.serviceSearch = new FileSearch({
				dialogId: this.dialogId,
				tab: this.tab
			});
			this.searchOnServerDelayed = main_core.Runtime.debounce(this.searchOnServer, 500, this);
		},
		methods: {
			initSettings() {
				const settings = main_core.Extension.getSettings('im.v2.component.sidebar');
				this.minTokenSize = settings.get('minSearchTokenSize', DEFAULT_MIN_TOKEN_SIZE$3);
			},
			searchOnServer(query) {
				this.currentServerQueries++;
				this.serviceSearch.searchOnServer(query, this.tab).then(messageIds => {
					if (query !== this.preparedQuery) {
						this.isLoading = false;
						return;
					}
					this.searchResult = concatAndSortSearchResult(this.searchResult, messageIds);
				}).catch(error => {
					console.error(error);
				}).finally(() => {
					this.currentServerQueries--;
					this.stopLoader();
					if (this.isSearchQueryMinimumSize) {
						this.cleanSearchResult();
					}
				});
			},
			stopLoader() {
				if (this.currentServerQueries > 0) {
					return;
				}
				this.isLoading = false;
			},
			startSearch() {
				if (this.isSearchQueryMinimumSize) {
					this.cleanSearchResult();
				} else {
					this.isLoading = true;
					this.searchOnServerDelayed(this.preparedQuery);
				}
			},
			cleanSearchResult() {
				this.serviceSearch.resetSearchState();
				this.searchResult = [];
			},
			onBackClick() {
				this.getEmitter().emit(im_v2_const.EventType.sidebar.close, {
					panel: im_v2_const.SidebarDetailBlock.file
				});
			},
			onTabSelect(tabName) {
				this.tab = tabName;
				if (!this.isSearchQueryMinimumSize) {
					this.cleanSearchResult();
					this.startSearch();
				}
			},
			onChangeQuery(query) {
				this.searchQuery = query;
			},
			toggleSearchPanelOpened() {
				this.isSearchHeaderOpened = !this.isSearchHeaderOpened;
			},
			getEmitter() {
				return this.$Bitrix.eventEmitter;
			},
			loc(phraseCode, replacements = {}) {
				return this.$Bitrix.Loc.getMessage(phraseCode, replacements);
			}
		},
		template: `
		<div>
			<DetailHeader
				:dialogId="dialogId"
				:title="loc('IM_SIDEBAR_MEDIA_DETAIL_TITLE')"
				:secondLevel="secondLevel"
				:isSearchHeaderOpened="isSearchHeaderOpened"
				:delayForFocusOnStart="0"
				:searchInputTestId="'im-sidebar-file-search-input'"
				@changeQuery="onChangeQuery"
				@toggleSearchPanelOpened="toggleSearchPanelOpened"
				withSearch
				@back="onBackClick"
			/>
			<TariffLimit
				v-if="hasHistoryLimit"
				:dialogId="dialogId"
				:panel="SidebarDetailBlock.file"
				class="bx-im-sidebar-file__tariff-limit-container" 
			/>
			<DetailTabs :tabs="tabs" @tabSelect="onTabSelect" />
			<KeepAlive>
				<component 
					:is="tabComponentName" 
					:dialogId="dialogId" 
					:searchResult="searchResult" 
					:isSearch="isSearchHeaderOpened" 
					:searchQuery="searchQuery" 
					:isLoadingSearch="isLoading"
				/>
			</KeepAlive>
		</div>
	`
	};

	// @vue/component
	const FileUnsortedPanel = {
		name: 'FileUnsortedPanel',
		components: {
			DateGroup,
			FileDetailItem,
			DetailEmptyState,
			DetailHeader,
			Loader: im_v2_component_elements_loader.Loader,
			TariffLimit
		},
		props: {
			dialogId: {
				type: String,
				required: true
			},
			secondLevel: {
				type: Boolean,
				default: false
			}
		},
		data() {
			return {
				isLoading: false
			};
		},
		computed: {
			SidebarDetailBlock: () => im_v2_const.SidebarDetailBlock,
			FileViewerContext: () => im_v2_const.FileViewerContext,
			files() {
				return this.$store.getters['sidebar/files/get'](this.chatId, im_v2_const.SidebarFileGroups.fileUnsorted);
			},
			formattedCollection() {
				return this.collectionFormatter.format(this.files);
			},
			isEmptyState() {
				return this.formattedCollection.length === 0;
			},
			dialog() {
				return this.$store.getters['chats/get'](this.dialogId, true);
			},
			chatId() {
				return this.dialog.chatId;
			},
			hasHistoryLimit() {
				return this.$store.getters['sidebar/files/isHistoryLimitExceeded'](this.chatId);
			}
		},
		created() {
			this.service = new FileUnsorted({
				dialogId: this.dialogId
			});
			this.collectionFormatter = new SidebarCollectionFormatter();
			this.contextMenu = new FileMenu({
				emitter: this.getEmitter()
			});
		},
		beforeUnmount() {
			this.collectionFormatter.destroy();
			this.contextMenu.destroy();
		},
		methods: {
			needToLoadNextPage(event) {
				const target = event.target;
				const isAtThreshold = target.scrollTop + target.clientHeight >= target.scrollHeight - target.clientHeight;
				const hasNextPage = this.$store.getters['sidebar/files/hasNextPage'](this.chatId, im_v2_const.SidebarFileGroups.fileUnsorted);
				return isAtThreshold && hasNextPage;
			},
			async onScroll(event) {
				this.contextMenu.destroy();
				if (this.isLoading || !this.needToLoadNextPage(event)) {
					return;
				}
				this.isLoading = true;
				await this.service.loadNextPage();
				this.isLoading = false;
			},
			onContextMenuClick(event, target) {
				const item = {
					...event,
					dialogId: this.dialogId
				};
				this.contextMenu.openMenu(item, target);
			},
			onBackClick() {
				this.getEmitter().emit(im_v2_const.EventType.sidebar.close, {
					panel: im_v2_const.SidebarDetailBlock.fileUnsorted
				});
			},
			getEmitter() {
				return this.$Bitrix.eventEmitter;
			}
		},
		template: `
		<div class="bx-im-sidebar-file-unsorted-detail__scope">
			<DetailHeader
				:dialogId="dialogId"
				:title="$Bitrix.Loc.getMessage('IM_SIDEBAR_FILEUNSORTED_DETAIL_TITLE')"
				:secondLevel="secondLevel"
				@back="onBackClick"
			/>
			<div class="bx-im-sidebar-file-unsorted-detail__container bx-im-sidebar-detail__container" @scroll="onScroll">
				<div v-for="dateGroup in formattedCollection" class="bx-im-sidebar-file-unsorted-detail__date-group_container">
					<DateGroup :dateText="dateGroup.dateGroupTitle" />
					<FileDetailItem
						v-for="file in dateGroup.items"
						:fileItem="file"
						:viewerContext="FileViewerContext.sidebarTabFileUnsorted"
						@contextMenuClick="onContextMenuClick"
					/>
				</div>
				<TariffLimit
					v-if="hasHistoryLimit"
					:dialogId="dialogId"
					:panel="SidebarDetailBlock.fileUnsorted"
					class="bx-im-sidebar-file-unsorted-detail__tariff-limit-container"
				/>
				<DetailEmptyState
					v-if="!isLoading && isEmptyState"
					:title="$Bitrix.Loc.getMessage('IM_SIDEBAR_FILES_EMPTY')"
					:iconType="SidebarDetailBlock.document"
				/>
				<Loader v-if="isLoading" class="bx-im-sidebar-detail__loader-container" />
			</div>
		</div>
	`
	};

	// @vue/component
	const LinkItem = {
		name: 'LinkItem',
		components: {
			MessageAvatar: im_v2_component_elements_avatar.MessageAvatar,
			ChatTitle: im_v2_component_elements_chatTitle.ChatTitle
		},
		props: {
			link: {
				type: Object,
				required: true
			},
			searchQuery: {
				type: String,
				default: ''
			}
		},
		emits: ['contextMenuClick'],
		data() {
			return {
				showContextButton: false
			};
		},
		computed: {
			AvatarSize: () => im_v2_component_elements_avatar.AvatarSize,
			linkItem() {
				return this.link;
			},
			source() {
				return this.linkItem.source;
			},
			shortDescription() {
				let hostName = '';
				try {
					hostName = new URL(this.source).hostname;
				} catch (error) {
					hostName = this.source;
					console.error(error);
				}
				return hostName;
			},
			description() {
				const {
					name,
					description
				} = this.linkItem.richData;
				const descriptionToShow = description || name || this.source;
				if (this.searchQuery.length === 0) {
					const decodedDescription = im_v2_lib_utils.Utils.text.convertHtmlEntities(descriptionToShow);
					return main_core.Text.encode(decodedDescription);
				}
				return im_v2_lib_textHighlighter.highlightText(main_core.Text.encode(descriptionToShow), this.searchQuery);
			},
			authorDialogId() {
				return this.linkItem.authorId.toString();
			},
			isCopilot() {
				return this.$store.getters['users/bots/isCopilot'](this.linkItem.authorId);
			},
			hasPreview() {
				return Boolean(this.linkItem.richData?.previewUrl);
			},
			previewStyles() {
				return {
					backgroundImage: `url('${this.linkItem.richData?.previewUrl}')`,
					backgroundSize: 'cover',
					backgroundRepeat: 'no-repeat'
				};
			},
			iconTypeClass() {
				switch (this.linkItem.richData?.type) {
					case 'TASKS':
						return '--task';
					case 'LANDING':
						return '--landing';
					case 'POST':
						return '--post';
					case 'CALENDAR':
						return '--calendar';
					default:
						return '--common';
				}
			}
		},
		methods: {
			onContextMenuClick(event) {
				this.$emit('contextMenuClick', {
					id: this.linkItem.id,
					authorId: this.linkItem.authorId,
					messageId: this.linkItem.messageId,
					source: this.source,
					target: event.currentTarget
				});
			}
		},
		template: `
		<div 
			class="bx-im-link-item__container bx-im-link-item__scope"
			data-testid="im-sidebar-link-item"
			@mouseover="showContextButton = true"
			@mouseleave="showContextButton = false"
		>
			<template v-if="hasPreview">
				<div class="bx-im-link-item__icon-container" :style="previewStyles"></div>
			</template>
			<template v-else>
				<div class="bx-im-link-item__icon-container" :class="iconTypeClass">
					<div class="bx-im-link-item__icon" :class="iconTypeClass" ></div>
				</div>
			</template>
			<div class="bx-im-link-item__content">
				<div class="bx-im-link-item__short-description-text">{{ shortDescription }}</div>
				<a :href="source" :title="source" target="_blank" class="bx-im-link-item__description-text" v-html="description"></a>
				<div class="bx-im-link-item__author-container">
					<MessageAvatar 
						:messageId="linkItem.messageId" 
						:authorId="linkItem.authorId"
						:size="AvatarSize.XS"
						class="bx-im-link-item__author-avatar" 
					/>
					<ChatTitle
						:dialogId="authorDialogId"
						:showItsYou="false"
						:withLeftIcon="!isCopilot"
						class="bx-im-link-item__author-text"
					/>
				</div>
			</div>
			<div v-if="showContextButton" class="bx-im-link-item__context-menu">
				<button
					class="bx-im-messenger__context-menu-icon"
					data-testid="im-sidebar-link-item-context-menu"
					@click="onContextMenuClick"
				></button>
			</div>
		</div>
	`
	};

	const REQUEST_ITEMS_LIMIT$4 = 50;
	class LinkSearch {
		hasMoreItemsToLoad = true;
		#query = '';
		constructor({
			dialogId
		}) {
			this.store = im_v2_application_core.Core.getStore();
			this.restClient = im_v2_application_core.Core.getRestClient();
			this.dialogId = dialogId;
			this.chatId = getChatId(dialogId);
			this.userManager = new im_v2_lib_user.UserManager();
		}
		searchOnServer(query) {
			if (this.#query !== query) {
				this.#query = query;
				this.hasMoreItemsToLoad = true;
			}
			return this.request();
		}
		resetSearchState() {
			this.#query = '';
			this.hasMoreItemsToLoad = true;
			void this.store.dispatch('sidebar/links/clearSearch', {});
		}
		async request() {
			const queryParams = this.getQueryParams();
			let responseData = {};
			try {
				const response = await this.restClient.callMethod(im_v2_const.RestMethod.imChatUrlGet, queryParams);
				responseData = response.data();
			} catch (error) {
				console.error('SidebarSearch: Im.imChatUrlGet: page request error', error);
			}
			return this.#processSearchResponse(responseData);
		}
		#processSearchResponse(response) {
			return this.#updateModels(response).then(() => {
				return response.list.map(message => message.messageId);
			});
		}
		#updateModels(resultData) {
			const {
				list,
				users,
				tariffRestrictions = {}
			} = resultData;
			const isHistoryLimitExceeded = Boolean(tariffRestrictions.isHistoryLimitExceeded);
			const addUsersPromise = this.userManager.setUsersToModel(users);
			const setLinksPromise = this.store.dispatch('sidebar/links/setSearch', {
				chatId: this.chatId,
				links: list,
				hasNextPage: list.length === REQUEST_ITEMS_LIMIT$4,
				isHistoryLimitExceeded
			});
			return Promise.all([setLinksPromise, addUsersPromise]);
		}
		getQueryParams() {
			const queryParams = {
				CHAT_ID: this.chatId,
				LIMIT: REQUEST_ITEMS_LIMIT$4,
				SEARCH_URL: this.#query
			};
			const linksCount = this.getLinksCountFromModel();
			if (main_core.Type.isNumber(linksCount) && linksCount > 0) {
				queryParams.OFFSET = linksCount;
			}
			return queryParams;
		}
		getLinksCountFromModel() {
			return this.store.getters['sidebar/links/getSearchResultCollectionSize'](this.chatId);
		}
	}

	class LinkManager {
		constructor() {
			this.store = im_v2_application_core.Core.getStore();
			this.restClient = im_v2_application_core.Core.getRestClient();
		}
		delete(link) {
			this.store.dispatch('sidebar/links/delete', {
				chatId: link.chatId,
				id: link.id
			});
			const queryParams = {
				LINK_ID: link.id
			};
			this.restClient.callMethod(im_v2_const.RestMethod.imChatUrlDelete, queryParams).catch(error => {
				console.error('Im.Sidebar: error deleting link', error);
			});
		}
	}

	class LinkMenu extends SidebarMenu {
		constructor(applicationContext) {
			super(applicationContext);
			this.linkManager = new LinkManager();
		}
		getMenuItems() {
			return [this.getOpenContextMessageItem(), this.getCopyLinkItem(main_core.Loc.getMessage('IM_SIDEBAR_MENU_COPY_LINK')), this.getDeleteLinkItem()];
		}
		getDeleteLinkItem() {
			if (!this.canDeleteOwnItem(this.context.authorId)) {
				return null;
			}
			return {
				title: main_core.Loc.getMessage('IM_SIDEBAR_MENU_DELETE_FROM_LINKS'),
				dataset: {
					testid: 'im-sidebar-menu-delete-link'
				},
				onClick: function () {
					this.linkManager.delete(this.context);
					this.menuInstance.close();
				}.bind(this)
			};
		}
	}

	const DEFAULT_MIN_TOKEN_SIZE$2 = 3;

	// @vue/component
	const LinkPanel = {
		name: 'LinkPanel',
		components: {
			DetailHeader,
			LinkItem,
			DateGroup,
			DetailEmptyState,
			StartState: DetailEmptyState,
			DetailEmptySearchState,
			Loader: im_v2_component_elements_loader.Loader,
			TariffLimit
		},
		props: {
			dialogId: {
				type: String,
				required: true
			},
			secondLevel: {
				type: Boolean,
				default: false
			}
		},
		data() {
			return {
				isLoading: false,
				isSearchHeaderOpened: false,
				searchQuery: '',
				searchResult: [],
				currentServerQueries: 0,
				minTokenSize: DEFAULT_MIN_TOKEN_SIZE$2
			};
		},
		computed: {
			SidebarDetailBlock: () => im_v2_const.SidebarDetailBlock,
			links() {
				if (this.isSearchHeaderOpened) {
					return this.$store.getters['sidebar/links/getSearchResultCollection'](this.chatId);
				}
				return this.$store.getters['sidebar/links/get'](this.chatId);
			},
			formattedCollection() {
				return this.collectionFormatter.format(this.links);
			},
			isEmptyState() {
				return this.formattedCollection.length === 0;
			},
			dialog() {
				return this.$store.getters['chats/get'](this.dialogId, true);
			},
			chatId() {
				return this.dialog.chatId;
			},
			preparedQuery() {
				return this.searchQuery.trim().toLowerCase();
			},
			isSearchQueryMinimumSize() {
				return this.preparedQuery.length < this.minTokenSize;
			},
			hasHistoryLimit() {
				return this.$store.getters['sidebar/links/isHistoryLimitExceeded'](this.chatId);
			}
		},
		watch: {
			preparedQuery(newQuery, previousQuery) {
				if (newQuery === previousQuery) {
					return;
				}
				this.cleanSearchResult();
				this.startSearch();
			}
		},
		created() {
			this.initSettings();
			this.collectionFormatter = new SidebarCollectionFormatter();
			this.contextMenu = new LinkMenu({
				emitter: this.getEmitter()
			});
			this.service = new Link({
				dialogId: this.dialogId
			});
			this.serviceSearch = new LinkSearch({
				dialogId: this.dialogId
			});
			this.searchOnServerDelayed = main_core.Runtime.debounce(this.searchOnServer, 500, this);
		},
		beforeUnmount() {
			this.contextMenu.destroy();
			this.collectionFormatter.destroy();
		},
		methods: {
			initSettings() {
				const settings = main_core.Extension.getSettings('im.v2.component.sidebar');
				this.minTokenSize = settings.get('minSearchTokenSize', DEFAULT_MIN_TOKEN_SIZE$2);
			},
			searchOnServer(query) {
				this.currentServerQueries++;
				this.serviceSearch.searchOnServer(query).then(messageIds => {
					if (query !== this.preparedQuery) {
						this.isLoading = false;
						return;
					}
					this.searchResult = concatAndSortSearchResult(this.searchResult, messageIds);
				}).catch(error => {
					console.error(error);
				}).finally(() => {
					this.currentServerQueries--;
					this.stopLoader();
					if (this.isSearchQueryMinimumSize) {
						this.cleanSearchResult();
					}
				});
			},
			stopLoader() {
				if (this.currentServerQueries > 0) {
					return;
				}
				this.isLoading = false;
			},
			startSearch() {
				if (this.isSearchQueryMinimumSize) {
					this.cleanSearchResult();
				} else {
					this.isLoading = true;
					this.searchOnServerDelayed(this.preparedQuery);
				}
			},
			cleanSearchResult() {
				this.searchResult = [];
				this.serviceSearch.resetSearchState();
			},
			onChangeQuery(query) {
				this.searchQuery = query;
			},
			toggleSearchPanelOpened() {
				this.isSearchHeaderOpened = !this.isSearchHeaderOpened;
			},
			onContextMenuClick(event) {
				const item = {
					id: event.id,
					messageId: event.messageId,
					dialogId: this.dialogId,
					chatId: this.chatId,
					source: event.source,
					authorId: event.authorId
				};
				this.contextMenu.openMenu(item, event.target);
			},
			onBackClick() {
				this.getEmitter().emit(im_v2_const.EventType.sidebar.close, {
					panel: im_v2_const.SidebarDetailBlock.link
				});
			},
			needToLoadNextPage(event) {
				const target = event.target;
				const isAtThreshold = target.scrollTop + target.clientHeight >= target.scrollHeight - target.clientHeight;
				const nameGetter = this.searchQuery.length > 0 ? 'sidebar/links/hasNextPageSearch' : 'sidebar/links/hasNextPage';
				const hasNextPage = this.$store.getters[nameGetter](this.chatId);
				return isAtThreshold && hasNextPage;
			},
			async onScroll(event) {
				this.contextMenu.destroy();
				if (this.isLoading || !this.needToLoadNextPage(event)) {
					return;
				}
				this.isLoading = true;
				if (this.isSearchQueryMinimumSize) {
					await this.service.loadNextPage();
				} else {
					await this.serviceSearch.request();
				}
				this.isLoading = false;
			},
			getEmitter() {
				return this.$Bitrix.eventEmitter;
			},
			loc(phraseCode, replacements = {}) {
				return this.$Bitrix.Loc.getMessage(phraseCode, replacements);
			}
		},
		template: `
		<div class="bx-im-sidebar-link-detail__scope">
			<DetailHeader
				:dialogId="dialogId"
				:title="loc('IM_SIDEBAR_LINK_DETAIL_TITLE')"
				:secondLevel="secondLevel"
				:isSearchHeaderOpened="isSearchHeaderOpened"
				:delayForFocusOnStart="0"
				:searchInputTestId="'im-sidebar-link-search-input'"
				@changeQuery="onChangeQuery"
				@toggleSearchPanelOpened="toggleSearchPanelOpened"
				withSearch
				@back="onBackClick"
			/>
			<div class="bx-im-sidebar-detail__container" @scroll="onScroll">
				<div v-for="dateGroup in formattedCollection" class="bx-im-sidebar-link-detail__date-group_container">
					<DateGroup :dateText="dateGroup.dateGroupTitle" />
					<template v-for="link in dateGroup.items">
						<LinkItem
							:searchQuery="searchQuery"
							:link="link" 
							@contextMenuClick="onContextMenuClick"
						/>
					</template>
				</div>
				<TariffLimit
					v-if="hasHistoryLimit"
					:dialogId="dialogId"
					:panel="SidebarDetailBlock.link"
					class="bx-im-sidebar-link-detail__tariff-limit-container"
				/>
				<template v-if="!isLoading">
					<template v-if="isSearchHeaderOpened">
						<StartState
							v-if="preparedQuery.length === 0"
							:title="loc('IM_SIDEBAR_SEARCH_MESSAGE_START_TITLE')"
							:iconType="SidebarDetailBlock.messageSearch"
						/>
						<DetailEmptySearchState
							v-else-if="isEmptyState"
							:title="loc('IM_SIDEBAR_MESSAGE_SEARCH_NOT_FOUND_EXTENDED')"
							:subTitle="loc('IM_SIDEBAR_MESSAGE_SEARCH_NOT_FOUND_DESCRIPTION_EXTENDED')"
						/>
					</template>
					<DetailEmptyState
						v-else-if="isEmptyState"
						:title="loc('IM_SIDEBAR_LINKS_EMPTY')"
						:iconType="SidebarDetailBlock.link"
					/>
				</template>
				<Loader v-if="isLoading" class="bx-im-sidebar-detail__loader-container" />
			</div>
		</div>
	`
	};

	// @vue/component
	const MarketPanel = {
		name: 'MarketPanel',
		components: {
			Spinner: im_v2_component_elements_loader.Spinner,
			DetailHeader
		},
		props: {
			dialogId: {
				type: String,
				required: true
			},
			entityId: {
				type: String,
				required: true
			},
			secondLevel: {
				type: Boolean,
				default: false
			}
		},
		data() {
			return {
				isLoading: true,
				handleResult: true
			};
		},
		computed: {
			SpinnerSize: () => im_v2_component_elements_loader.SpinnerSize,
			SidebarDetailBlock: () => im_v2_const.SidebarDetailBlock,
			placement() {
				const placementId = Number.parseInt(this.entityId, 10);
				return this.$store.getters['market/getById'](placementId);
			},
			title() {
				if (this.placement && main_core.Type.isStringFilled(this.placement.title)) {
					return this.placement.title;
				}
				return this.$Bitrix.Loc.getMessage('IM_SIDEBAR_MARKET_DETAIL_TITLE');
			}
		},
		watch: {
			// The panel is kept alive and one instance of it serves every application of the sidebar, so a
			// request for another one changes the entity alone and mounted() does not run again. The title
			// follows the entity by itself - the placement has to be loaded again from here to match it.
			entityId(newValue, oldValue) {
				this.unload(oldValue);
				this.isLoading = true;
				this.load(newValue);
			}
		},
		created() {
			this.marketManager = im_v2_lib_market.MarketManager.getInstance();
		},
		mounted() {
			this.load(this.entityId);
		},
		beforeUnmount() {
			this.handleResult = false;
			this.unload(this.entityId);
		},
		methods: {
			load(placementId) {
				// the application left behind goes away with the request, so a load that fails leaves the
				// panel empty instead of leaving it with a body of its own under the title of another one
				main_core.Runtime.html(this.$refs['im-messenger-sidebar-placement'], '');
				const context = {
					dialogId: this.dialogId
				};
				return this.marketManager.loadPlacement(placementId, context).then(response => {
					// the answer of an application left behind must not land in the panel of another one
					if (!this.handleResult || this.entityId !== placementId) {
						return;
					}
					main_core.Runtime.html(this.$refs['im-messenger-sidebar-placement'], response);
				}).catch(error => {
					// a load that fails has nothing to draw, and without this the rejection of the
					// request would leave the panel through an unhandled one
					im_v2_lib_logger.Logger.error('MarketPanel: placement load failed', placementId, error);
				}).finally(() => {
					if (this.entityId === placementId) {
						this.isLoading = false;
					}
				});
			},
			// the layout of an application stays registered in BX.rest with its message handlers until it is
			// destroyed, and one kept-alive panel serves every application of the sidebar - so the one left
			// behind is unloaded here instead of dying with the panel, as it did before
			unload(placementId) {
				this.marketManager.unloadPlacement(placementId, this.dialogId);
			},
			onBackClick() {
				this.getEmitter().emit(im_v2_const.EventType.sidebar.close, {
					panel: im_v2_const.SidebarDetailBlock.market
				});
			},
			getEmitter() {
				return this.$Bitrix.eventEmitter;
			}
		},
		template: `
		<div class="bx-im-sidebar-favorite-detail__scope">
			<DetailHeader
				:dialogId="dialogId"
				:title="title"
				:secondLevel="secondLevel"
				@back="onBackClick"
			/>
			<div class="bx-im-sidebar-market-detail__container">
				<div v-if="isLoading" class="bx-im-sidebar-market-detail__loader-container">
					<Spinner :size="SpinnerSize.S" />
				</div>
				<div 
					class="bx-im-sidebar-market-detail__placement-container" 
					ref="im-messenger-sidebar-placement"
				></div>
			</div>
		</div>
	`
	};

	const REQUEST_ITEMS_LIMIT$3 = 50;
	class MeetingSearch {
		hasMoreItemsToLoad = true;
		#query = '';
		constructor({
			dialogId
		}) {
			this.store = im_v2_application_core.Core.getStore();
			this.restClient = im_v2_application_core.Core.getRestClient();
			this.dialogId = dialogId;
			this.chatId = getChatId(dialogId);
			this.userManager = new im_v2_lib_user.UserManager();
		}
		searchOnServer(query) {
			if (this.#query !== query) {
				this.#query = query;
				this.hasMoreItemsToLoad = true;
			}
			return this.request();
		}
		resetSearchState() {
			this.#query = '';
			this.hasMoreItemsToLoad = true;
			void this.store.dispatch('sidebar/meetings/clearSearch', {});
		}
		async request() {
			const queryParams = this.getQueryParams();
			let responseData = {};
			try {
				const response = await this.restClient.callMethod(im_v2_const.RestMethod.imChatCalendarGet, queryParams);
				responseData = response.data();
			} catch (error) {
				console.error('SidebarSearch: Im.imChatCalendarGet: page request error', error);
			}
			return this.#processSearchResponse(responseData);
		}
		#processSearchResponse(response) {
			return this.updateModels(response).then(() => {
				return response.list.map(message => message.messageId);
			});
		}
		getQueryParams() {
			const queryParams = {
				CHAT_ID: this.chatId,
				LIMIT: REQUEST_ITEMS_LIMIT$3,
				SEARCH_TITLE: this.#query
			};
			const lastId = this.store.getters['sidebar/meetings/getSearchResultCollectionLastId'](this.chatId);
			if (lastId > 0) {
				queryParams.LAST_ID = lastId;
			}
			return queryParams;
		}
		updateModels(resultData) {
			const {
				list,
				users,
				tariffRestrictions = {}
			} = resultData;
			const isHistoryLimitExceeded = Boolean(tariffRestrictions.isHistoryLimitExceeded);
			const hasNextPage = list.length === REQUEST_ITEMS_LIMIT$3;
			const lastId = getLastElementId(list);
			const addUsersPromise = this.userManager.setUsersToModel(users);
			const setMeetingsPromise = this.store.dispatch('sidebar/meetings/setSearch', {
				chatId: this.chatId,
				meetings: list,
				hasNextPage,
				lastId,
				isHistoryLimitExceeded
			});
			return Promise.all([setMeetingsPromise, addUsersPromise]);
		}
	}

	const DEFAULT_MIN_TOKEN_SIZE$1 = 3;

	// @vue/component
	const MeetingPanel = {
		name: 'MeetingPanel',
		components: {
			MeetingItem,
			DateGroup,
			DetailEmptyState,
			StartState: DetailEmptyState,
			DetailHeader,
			DetailEmptySearchState,
			Loader: im_v2_component_elements_loader.Loader,
			TariffLimit
		},
		props: {
			dialogId: {
				type: String,
				required: true
			},
			secondLevel: {
				type: Boolean,
				default: false
			}
		},
		data() {
			return {
				isLoading: false,
				isSearchHeaderOpened: false,
				searchQuery: '',
				searchResult: [],
				currentServerQueries: 0,
				minTokenSize: DEFAULT_MIN_TOKEN_SIZE$1
			};
		},
		computed: {
			SidebarDetailBlock: () => im_v2_const.SidebarDetailBlock,
			meetings() {
				if (this.isSearchHeaderOpened) {
					return this.$store.getters['sidebar/meetings/getSearchResultCollection'](this.chatId);
				}
				return this.$store.getters['sidebar/meetings/get'](this.chatId);
			},
			formattedCollection() {
				return this.collectionFormatter.format(this.meetings);
			},
			isEmptyState() {
				return this.formattedCollection.length === 0;
			},
			showAddButton() {
				return im_v2_lib_entityCreator.EntityCreator.canCreateMeetingForChat(this.dialogId);
			},
			dialog() {
				return this.$store.getters['chats/get'](this.dialogId, true);
			},
			chatId() {
				return this.dialog.chatId;
			},
			preparedQuery() {
				return this.searchQuery.trim().toLowerCase();
			},
			isSearchQueryMinimumSize() {
				return this.preparedQuery.length < this.minTokenSize;
			},
			hasHistoryLimit() {
				return this.$store.getters['sidebar/meetings/isHistoryLimitExceeded'](this.chatId);
			}
		},
		watch: {
			preparedQuery(newQuery, previousQuery) {
				if (newQuery === previousQuery) {
					return;
				}
				this.cleanSearchResult();
				this.startSearch();
			}
		},
		created() {
			this.initSettings();
			this.collectionFormatter = new SidebarCollectionFormatter();
			this.contextMenu = new MeetingMenu({
				emitter: this.getEmitter()
			});
			this.service = new Meeting({
				dialogId: this.dialogId
			});
			this.serviceSearch = new MeetingSearch({
				dialogId: this.dialogId
			});
			this.searchOnServerDelayed = main_core.Runtime.debounce(this.searchOnServer, 500, this);
		},
		beforeUnmount() {
			this.collectionFormatter.destroy();
			this.contextMenu.destroy();
		},
		methods: {
			initSettings() {
				const settings = main_core.Extension.getSettings('im.v2.component.sidebar');
				this.minTokenSize = settings.get('minSearchTokenSize', DEFAULT_MIN_TOKEN_SIZE$1);
			},
			searchOnServer(query) {
				this.currentServerQueries++;
				this.serviceSearch.searchOnServer(query).then(messageIds => {
					if (query !== this.preparedQuery) {
						this.isLoading = false;
						return;
					}
					this.searchResult = concatAndSortSearchResult(this.searchResult, messageIds);
				}).catch(error => {
					console.error(error);
				}).finally(() => {
					this.currentServerQueries--;
					this.stopLoader();
					if (this.isSearchQueryMinimumSize) {
						this.cleanSearchResult();
					}
				});
			},
			stopLoader() {
				if (this.currentServerQueries > 0) {
					return;
				}
				this.isLoading = false;
			},
			startSearch() {
				if (this.isSearchQueryMinimumSize) {
					this.cleanSearchResult();
				} else {
					this.isLoading = true;
					this.searchOnServerDelayed(this.preparedQuery);
				}
			},
			cleanSearchResult() {
				this.serviceSearch.resetSearchState();
				this.searchResult = [];
			},
			onChangeQuery(query) {
				this.searchQuery = query;
			},
			toggleSearchPanelOpened() {
				this.isSearchHeaderOpened = !this.isSearchHeaderOpened;
			},
			onContextMenuClick(event, target) {
				const item = {
					...event,
					dialogId: this.dialogId
				};
				this.contextMenu.openMenu(item, target);
			},
			onBackClick() {
				this.getEmitter().emit(im_v2_const.EventType.sidebar.close, {
					panel: im_v2_const.SidebarDetailBlock.meeting
				});
			},
			needToLoadNextPage(event) {
				const target = event.target;
				const isAtThreshold = target.scrollTop + target.clientHeight >= target.scrollHeight - target.clientHeight;
				const nameGetter = this.searchQuery.length > 0 ? 'sidebar/meetings/hasNextPageSearch' : 'sidebar/meetings/hasNextPage';
				const hasNextPage = this.$store.getters[nameGetter](this.chatId);
				return isAtThreshold && hasNextPage;
			},
			async onScroll(event) {
				this.contextMenu.destroy();
				if (this.isLoading || !this.needToLoadNextPage(event)) {
					return;
				}
				this.isLoading = true;
				if (this.isSearchQueryMinimumSize) {
					await this.service.loadNextPage();
				} else {
					await this.serviceSearch.request();
				}
				this.isLoading = false;
			},
			onAddClick() {
				new im_v2_lib_entityCreator.EntityCreator(this.chatId).createMeetingForChat();
			},
			getEmitter() {
				return this.$Bitrix.eventEmitter;
			},
			loc(phraseCode) {
				return this.$Bitrix.Loc.getMessage(phraseCode);
			}
		},
		template: `
		<div class="bx-im-sidebar-meeting-detail__scope">
			<DetailHeader
				:dialogId="dialogId"
				:title="loc('IM_SIDEBAR_MEETING_DETAIL_TITLE')"
				:secondLevel="secondLevel"
				:withAddButton="showAddButton"
				:isSearchHeaderOpened="isSearchHeaderOpened"
				:delayForFocusOnStart="0"
				withSearch
				@changeQuery="onChangeQuery"
				@toggleSearchPanelOpened="toggleSearchPanelOpened"
				@addClick="onAddClick"
				@back="onBackClick"
			/>
			<div class="bx-im-sidebar-meeting-detail__container bx-im-sidebar-detail__container" @scroll="onScroll">
				<div v-for="dateGroup in formattedCollection" class="bx-im-sidebar-meeting-detail__date-group_container">
					<DateGroup :dateText="dateGroup.dateGroupTitle" />
					<MeetingItem
						v-for="meeting in dateGroup.items"
						:meeting="meeting"
						:searchQuery="searchQuery"
						@contextMenuClick="onContextMenuClick"
					/>
				</div>
				<TariffLimit
					v-if="hasHistoryLimit"
					:dialogId="dialogId"
					:panel="SidebarDetailBlock.meeting"
					class="bx-im-sidebar-meeting-detail__tariff-limit-container"
				/>
				<template v-if="!isLoading">
					<template v-if="isSearchHeaderOpened">
						<StartState
							v-if="preparedQuery.length === 0"
							:title="loc('IM_SIDEBAR_SEARCH_MESSAGE_START_TITLE')"
							:iconType="SidebarDetailBlock.messageSearch"
						/>
						<DetailEmptySearchState
							v-else-if="isEmptyState"
							:title="loc('IM_SIDEBAR_MESSAGE_SEARCH_NOT_FOUND_EXTENDED')"
							:subTitle="loc('IM_SIDEBAR_MESSAGE_SEARCH_NOT_FOUND_DESCRIPTION_EXTENDED')"
						/>
					</template>
					<DetailEmptyState
						v-else-if="isEmptyState"
						:title="loc('IM_SIDEBAR_MEETINGS_EMPTY')"
						:iconType="SidebarDetailBlock.meeting"
					/>
				</template>
				<Loader v-if="isLoading" class="bx-im-sidebar-detail__loader-container" />
			</div>
		</div>
	`
	};

	class MembersMenu extends im_v2_lib_menu.UserMenu {
		constructor(applicationContext) {
			super(applicationContext);
			this.chatService = new im_v2_provider_service_chat.ChatService();
			this.callManager = im_v2_lib_call.CallManager.getInstance();
			this.permissionManager = im_v2_lib_permission.PermissionManager.getInstance();
		}
		getMenuItems() {
			if (this.context.user.id === im_v2_application_core.Core.getUserId()) {
				return [this.getProfileItem(), this.getOpenUserCalendarItem(), this.getLeaveItem()];
			}
			return [this.getMentionItem(), this.getSendItem(), this.getManagerItem(), this.getCallItem(), this.getProfileItem(), this.getOpenUserCalendarItem(), this.getKickItem()];
		}
		getManagerItem() {
			if (this.isGuest()) {
				return null;
			}
			const isOwner = this.context.user.id === this.context.dialog.ownerId;
			const canChangeManagers = im_v2_lib_permission.PermissionManager.getInstance().canPerformActionByRole(im_v2_const.ActionByRole.changeManagers, this.context.dialog.dialogId);
			if (isOwner || !canChangeManagers) {
				return null;
			}
			const isManager = this.context.dialog.managerList.includes(this.context.user.id);
			return {
				title: isManager ? main_core.Loc.getMessage('IM_SIDEBAR_MENU_MANAGER_REMOVE_MSGVER_1') : main_core.Loc.getMessage('IM_SIDEBAR_MENU_MANAGER_ADD_MSGVER_1'),
				onClick: () => {
					if (isManager) {
						this.chatService.removeManager(this.context.dialog.dialogId, this.context.user.id);
					} else {
						this.chatService.addManager(this.context.dialog.dialogId, this.context.user.id);
					}
					this.menuInstance.close();
				}
			};
		}
		getCallItem() {
			const userDialogId = this.context.user.id.toString();
			const chatCanBeCalled = this.callManager.chatCanBeCalled(userDialogId);
			const chatIsAllowedToCall = this.permissionManager.canPerformActionByRole(im_v2_const.ActionByRole.call, userDialogId);
			if (!chatCanBeCalled || !chatIsAllowedToCall) {
				return null;
			}

			// The target here is always an interlocutor, which only the JWT scheme serves for a guest
			if (this.isCurrentUserGuest() && !im_v2_lib_feature.FeatureManager.isFeatureAvailable(im_v2_lib_feature.Feature.isGuestOutgoingPrivateCallAvailable)) {
				return null;
			}
			return {
				title: main_core.Loc.getMessage('IM_LIB_MENU_CALL_2'),
				onClick: () => {
					this.callManager.startCall(userDialogId);
					this.menuInstance.close();
				}
			};
		}
		getOpenUserCalendarItem() {
			if (this.isBot() || this.isGuest() || this.isCurrentUserGuest()) {
				return null;
			}
			const profileUri = im_v2_lib_utils.Utils.user.getCalendarLink(this.context.user.id);
			const isCurrentUser = this.context.user.id === im_v2_application_core.Core.getUserId();
			const phraseCode = isCurrentUser ? 'IM_LIB_MENU_OPEN_OWN_CALENDAR' : 'IM_LIB_MENU_OPEN_CALENDAR_V2';
			return {
				title: main_core.Loc.getMessage(phraseCode),
				onClick: () => {
					BX.SidePanel.Instance.open(profileUri);
					this.menuInstance.close();
				}
			};
		}
		getLeaveItem() {
			if (this.isCollabChat() && !this.canLeaveCollab()) {
				return null;
			}
			const canLeaveChat = this.permissionManager.canPerformActionByRole(im_v2_const.ActionByRole.leave, this.context.dialog.dialogId);
			if (!canLeaveChat) {
				return null;
			}
			return {
				title: main_core.Loc.getMessage('IM_LIB_MENU_LEAVE_MSGVER_1'),
				onClick: async () => {
					this.menuInstance.close();
					const userChoice = await im_v2_lib_confirm.showLeaveChatConfirm(this.context.dialog.dialogId);
					if (!userChoice) {
						return;
					}
					if (this.isCollabChat()) {
						this.chatService.leaveCollab(this.context.dialog.dialogId);
					} else {
						this.chatService.leaveChat(this.context.dialog.dialogId);
					}
				}
			};
		}
		isBot() {
			return this.context.user.type === im_v2_const.UserType.bot;
		}
		canLeaveCollab() {
			return this.permissionManager.canPerformActionByUserType(im_v2_const.ActionByUserType.leaveCollab);
		}
	}

	/**
	 * Client-side members filter. Pure function: keeps the source order (server sort) and
	 * matches the query against both the member name AND the member position, case-insensitively.
	 * An empty query returns the full list unchanged.
	 *
	 * @param {MemberSearchItem[]} members ordered members list (server order)
	 * @param {string} query raw search query
	 * @returns {MemberSearchItem[]} filtered members preserving the source order
	 */
	function filterMembers(members, query) {
		if (!Array.isArray(members)) {
			return [];
		}
		const preparedQuery = (query ?? '').trim().toLowerCase();
		if (preparedQuery.length === 0) {
			return members;
		}
		return members.filter(member => {
			const name = (member?.name ?? '').toLowerCase();
			const position = (member?.position ?? '').toLowerCase();

			// Whole-query substring match, intentionally stricter than the per-word highlighting: a member
			// is kept only when the full query is a substring of the name or the position (so a multi-word
			// query is not split across fields). Keep this in mind if the highlighting ever looks broader.
			return name.includes(preparedQuery) || position.includes(preparedQuery);
		});
	}

	// @vue/component
	const DetailUser = {
		name: 'DetailUser',
		components: {
			ChatAvatar: im_v2_component_elements_avatar.ChatAvatar,
			ChatTitle: im_v2_component_elements_chatTitle.ChatTitle,
			ChatTitleWithHighlighting: im_v2_component_elements_chatTitle.ChatTitleWithHighlighting
		},
		props: {
			dialogId: {
				type: String,
				required: true
			},
			contextDialogId: {
				type: String,
				required: true
			},
			isOwner: {
				type: Boolean,
				default: false
			},
			isManager: {
				type: Boolean,
				default: false
			},
			highlightQuery: {
				type: String,
				default: ''
			}
		},
		data() {
			return {
				showContextButton: false
			};
		},
		computed: {
			AvatarSize: () => im_v2_component_elements_avatar.AvatarSize,
			position() {
				if (this.isCopilot) {
					return new im_v2_lib_copilot.CopilotManager().getAIModelName(this.contextDialogId);
				}
				return this.$store.getters['users/getPosition'](this.dialogId);
			},
			user() {
				return this.$store.getters['users/get'](this.dialogId, true);
			},
			userLink() {
				return im_v2_lib_utils.Utils.user.getProfileLink(this.dialogId);
			},
			needContextMenu() {
				return !this.isAiAssistant && !this.isCopilot;
			},
			isCopilot() {
				const userId = Number.parseInt(this.dialogId, 10);
				return this.$store.getters['users/bots/isCopilot'](userId);
			},
			hasLink() {
				return !this.isCopilot;
			},
			isAiAssistant() {
				return this.$store.getters['users/bots/isAiAssistant'](this.dialogId);
			},
			isHighlighting() {
				return this.highlightQuery.length > 0;
			},
			titleComponent() {
				return this.isHighlighting ? im_v2_component_elements_chatTitle.ChatTitleWithHighlighting : im_v2_component_elements_chatTitle.ChatTitle;
			},
			titleProps() {
				const props = {
					dialogId: this.dialogId,
					withLeftIcon: !this.isCopilot
				};
				if (this.isHighlighting) {
					props.textToHighlight = this.highlightQuery;
				}
				return props;
			},
			highlightedPosition() {
				if (!this.isHighlighting) {
					return null;
				}
				return im_v2_lib_textHighlighter.highlightText(main_core.Text.encode(this.position), this.highlightQuery);
			}
		},
		methods: {
			onClickContextMenu(event) {
				this.$emit('contextMenuClick', {
					userDialogId: this.dialogId,
					target: event.currentTarget
				});
			}
		},
		template: `
		<div
			class="bx-im-sidebar-main-detail__user"
			:data-testid="'im-sidebar-member-' + dialogId"
			@mouseover="showContextButton = true"
			@mouseleave="showContextButton = false"
		>
			<div class="bx-im-sidebar-main-detail__avatar-container">
				<ChatAvatar 
					:size="AvatarSize.L"
					:avatarDialogId="dialogId"
					:contextDialogId="contextDialogId"
				/>
				<span
					v-if="isOwner"
					class="bx-im-sidebar-main-detail__avatar-owner-icon"
					:data-testid="'im-sidebar-member-owner-' + dialogId"
				></span>
				<span
					v-else-if="isManager"
					class="bx-im-sidebar-main-detail__avatar-manager-icon"
					:data-testid="'im-sidebar-member-manager-' + dialogId"
				></span>
			</div>
			<div class="bx-im-sidebar-main-detail__user-info-container">
				<div class="bx-im-sidebar-main-detail__user-title-container">
					<a v-if="hasLink" :href="userLink" target="_blank" class="bx-im-sidebar-main-detail__user-title-link">
						<component :is="titleComponent" v-bind="titleProps" />
					</a>
					<div v-else class="bx-im-sidebar-main-detail__user-title-link">
						<component :is="titleComponent" v-bind="titleProps" />
					</div>
					<div
						v-if="needContextMenu && showContextButton"
						class="bx-im-sidebar-main-detail__context-menu-icon bx-im-messenger__context-menu-icon"
						:data-testid="'im-sidebar-member-menu-' + dialogId"
						@click="onClickContextMenu"
					></div>
				</div>
				<div v-if="isHighlighting" class="bx-im-sidebar-main-detail__position-text" :title="position" v-html="highlightedPosition"></div>
				<div v-else class="bx-im-sidebar-main-detail__position-text" :title="position">
					{{ position }}
				</div>
			</div>
		</div>	
	`
	};

	const MemberTitleByChatType = {
		[im_v2_const.ChatType.channel]: 'IM_SIDEBAR_MEMBERS_CHANNEL_DETAIL_TITLE',
		[im_v2_const.ChatType.openChannel]: 'IM_SIDEBAR_MEMBERS_CHANNEL_DETAIL_TITLE',
		[im_v2_const.ChatType.generalChannel]: 'IM_SIDEBAR_MEMBERS_CHANNEL_DETAIL_TITLE',
		default: 'IM_SIDEBAR_MEMBERS_DETAIL_TITLE'
	};

	// AddToChat/AddToCollab popup content is 400px; the add icon is 22px at the sidebar's right edge.
	// Shifting the popup left by (400 - 22) aligns its right edge to the icon so it opens leftward and
	// never overflows the viewport (Bug fix: add popup widened the page).
	const MEMBERS_ADD_POPUP_OFFSET_LEFT = -378;

	// @vue/component
	const MembersPanel = {
		name: 'MembersPanel',
		components: {
			DetailUser,
			ChatButton: im_v2_component_elements_button.ChatButton,
			DetailHeader,
			DetailEmptyState,
			DetailEmptySearchState,
			Loader: im_v2_component_elements_loader.Loader,
			AddToChat: im_v2_component_entitySelector.AddToChat
		},
		props: {
			dialogId: {
				type: String,
				required: true
			},
			secondLevel: {
				type: Boolean,
				default: false
			}
		},
		data() {
			return {
				isLoading: false,
				isLoadingAllPages: false,
				hasLoadError: false,
				reloadPending: false,
				isReloading: false,
				showAddToChatPopup: false,
				showAddToChatTarget: null,
				isSearchHeaderOpened: false,
				searchQuery: ''
			};
		},
		computed: {
			SidebarDetailBlock: () => im_v2_const.SidebarDetailBlock,
			ButtonSize: () => im_v2_component_elements_button.ButtonSize,
			ButtonColor: () => im_v2_component_elements_button.ButtonColor,
			dialog() {
				return this.$store.getters['chats/get'](this.dialogId, true);
			},
			isCollab() {
				return this.dialog.type === im_v2_const.ChatType.collab;
			},
			userDialogIds() {
				const users = this.$store.getters['sidebar/members/get'](this.chatId);
				return users.map(userId => userId.toString());
			},
			isSearchActive() {
				return this.isSearchHeaderOpened && this.searchQuery.trim().length > 0;
			},
			// Descriptors for the pure filter (name + position). Order follows the loaded (server-sorted)
			// list, so clearing the search restores the full list in the server order.
			searchMembers() {
				return this.userDialogIds.map(userDialogId => {
					const user = this.$store.getters['users/get'](userDialogId, true);
					return {
						id: userDialogId,
						name: user?.name ?? '',
						position: this.$store.getters['users/getPosition'](userDialogId)
					};
				});
			},
			visibleUserDialogIds() {
				if (!this.isSearchActive) {
					return this.userDialogIds;
				}
				return filterMembers(this.searchMembers, this.searchQuery).map(member => member.id);
			},
			showEmptySearchState() {
				// Show the empty state only once the panel is fully loaded (search triggers a full
				// load) and nothing matches; while loading or on error the load/error states take over.
				return this.isSearchActive && !this.isLoading && !this.hasLoadError && !this.hasNextPage && this.visibleUserDialogIds.length === 0;
			},
			hasNextPage() {
				return this.$store.getters['sidebar/members/hasNextPage'](this.chatId);
			},
			panelInited() {
				return this.$store.getters['sidebar/members/getInited'](this.chatId);
			},
			chatId() {
				return this.dialog.chatId;
			},
			title() {
				let usersInChatCount = this.dialog.userCounter;
				if (usersInChatCount >= 1000) {
					usersInChatCount = `${Math.floor(usersInChatCount / 1000)}k`;
				}
				const phrase = MemberTitleByChatType[this.dialog.type] ?? MemberTitleByChatType.default;
				return this.loc(phrase, {
					'#NUMBER#': usersInChatCount
				});
			},
			needAddButton() {
				return im_v2_lib_permission.PermissionManager.getInstance().canManageUsersAdd(this.dialogId);
			},
			needCopyLinkButton() {
				if (im_v2_lib_feature.FeatureManager.isFeatureAvailable(im_v2_lib_feature.Feature.chatSharedLinkAvailable)) {
					return false;
				}
				if (!BX.clipboard.isCopySupported()) {
					return false;
				}
				return !this.isCollab;
			},
			addMembersPopupComponent() {
				return this.isCollab ? im_v2_component_entitySelector.AddToCollab : im_v2_component_entitySelector.AddToChat;
			},
			menuClass() {
				const sidebarConfig = im_v2_lib_sidebar.SidebarManager.getInstance().getConfig(this.dialogId);
				return sidebarConfig.getMembersMenuClass() ?? MembersMenu;
			},
			addPopupConfig() {
				// The add-members icon sits at the right edge of the sidebar; AddToChat/AddToCollab
				// content is ~400px, wider than the 328px sidebar. With offsetLeft 0 the popup would
				// open rightward past the viewport edge and widen the page. Shift it left by ~its width
				// (minus the 22px icon) so its right edge aligns to the icon and it stays inside the
				// viewport, opening into the chat area on the left.
				return {
					offsetTop: 10,
					offsetLeft: MEMBERS_ADD_POPUP_OFFSET_LEFT
				};
			}
		},
		watch: {
			menuClass() {
				this.contextMenu.destroy();
				this.createContextMenu();
			},
			dialogId(dialogId) {
				this.isSearchHeaderOpened = false;
				this.searchQuery = '';
				this.service = new MembersService({
					dialogId
				});
				void this.loadFirstPage();
			},
			async panelInited(inited) {
				// A pull handler can reset the members model (e.g. collab add/leave clears the loaded
				// members so the grouped first page is re-requested). Reset drops `inited`, so while
				// the panel stays open we re-load the first page to reflect the new order.
				// `isReloading` skips the inited transitions our own reset-recovery causes (no loop).
				if (inited || this.isReloading || this.service.chatId !== this.chatId) {
					return;
				}

				// If a page load is in flight, its result (old cursor) will re-populate the model with a
				// partial, mid-list page and flip `inited` back to true - and this watcher will not re-fire.
				// Defer the recovery until the in-flight load settles (see runPendingReload).
				if (this.isLoading) {
					this.reloadPending = true;
					return;
				}

				// The pull handler already reset the model, so the first page is clean.
				await this.reloadAfterReset(false);
			}
		},
		created() {
			this.createContextMenu();
			this.service = new MembersService({
				dialogId: this.dialogId
			});
			void this.loadFirstPage();
		},
		beforeUnmount() {
			this.contextMenu.destroy();
		},
		methods: {
			createContextMenu() {
				const applicationContext = {
					emitter: this.getEmitter()
				};
				const MenuClass = this.menuClass;
				this.contextMenu = new MenuClass(applicationContext);
			},
			async loadFirstPage() {
				if (this.panelInited || this.isLoading) {
					return;
				}
				this.isLoading = true;
				this.hasLoadError = false;
				try {
					this.chats = await this.service.loadFirstPage();
				} catch {
					this.hasLoadError = true;
				} finally {
					this.isLoading = false;
					this.runPendingReload();
				}
			},
			async reloadAfterReset(needsReset) {
				this.isReloading = true;
				try {
					if (needsReset) {
						this.$store.dispatch('sidebar/members/reset', {
							chatId: this.chatId
						});
					}
					await this.loadFirstPage();

					// Re-run the eager full load if the search is open, so the client-side filter sees the
					// whole list. On failure the error state + retry take over.
					if (this.isSearchHeaderOpened && !this.hasLoadError) {
						await this.loadAllPages();
					}
				} finally {
					this.isReloading = false;
				}
			},
			runPendingReload() {
				if (this.reloadPending) {
					this.reloadPending = false;
					void this.reloadAfterReset(true);
				}
			},
			isOwner(userDialogId) {
				const userId = Number.parseInt(userDialogId, 10);
				return this.dialog.ownerId === userId;
			},
			isManager(userDialogId) {
				const userId = Number.parseInt(userDialogId, 10);
				return this.dialog.managerList.includes(userId);
			},
			onContextMenuClick(event) {
				const user = this.$store.getters['users/get'](event.userDialogId, true);
				const item = {
					user,
					dialog: this.dialog
				};
				this.contextMenu.openMenu(item, event.target);
			},
			onCopyInviteClick() {
				const chatLink = im_v2_lib_chat.ChatManager.buildChatLink(this.dialogId);
				if (BX.clipboard.copy(chatLink)) {
					im_v2_lib_notifier.Notifier.onCopyLinkComplete();
				}
				im_v2_lib_analytics.Analytics.getInstance().chatInviteLink.onCopyMembersPanel(this.dialogId);
			},
			onBackClick() {
				this.getEmitter().emit(im_v2_const.EventType.sidebar.close, {
					panel: im_v2_const.SidebarDetailBlock.members
				});
			},
			needToLoadNextPage(event) {
				const target = event.target;
				const isAtThreshold = target.scrollTop + target.clientHeight >= target.scrollHeight - target.clientHeight;
				return isAtThreshold && this.hasNextPage;
			},
			async onScroll(event) {
				this.contextMenu.destroy();
				if (this.isLoading || this.hasLoadError || !this.needToLoadNextPage(event)) {
					return;
				}
				await this.loadNextPage();
			},
			async loadNextPage() {
				this.isLoading = true;
				this.hasLoadError = false;
				try {
					await this.service.loadNextPage();
				} catch {
					this.hasLoadError = true;
				} finally {
					this.isLoading = false;
					this.runPendingReload();
				}
			},
			async onRetryClick() {
				// Retry re-requests the page that failed without reloading the page.
				// The already loaded members stay in the model, so first-page vs next-page is decided
				// by whether the panel is inited: not inited -> the initial page failed.
				// Invariant: panelInited === true means the first page loaded successfully, because
				// `requestPage` throws before `updateModels` (which is what flips inited to true).
				if (this.panelInited) {
					await this.loadNextPage();
				} else {
					await this.loadFirstPage();
				}

				// If the failure happened while eagerly filling the list for search, keep loading the
				// remaining pages after a successful retry so the client-side filter sees everyone.
				if (this.isSearchHeaderOpened && !this.hasLoadError) {
					await this.loadAllPages();
				}
			},
			onChangeQuery(query) {
				this.searchQuery = query;
			},
			async toggleSearchPanelOpened() {
				this.isSearchHeaderOpened = !this.isSearchHeaderOpened;
				if (!this.isSearchHeaderOpened) {
					this.searchQuery = '';
					return;
				}

				// The filter is client-side, so the full member list must be loaded before it can be
				// trusted. Eagerly fetch the remaining pages; on failure the error state + retry
				// take over instead of silently filtering a partial list.
				await this.loadAllPages();
			},
			async loadAllPages() {
				// Guard against two concurrent full-load cycles (e.g. search toggle + reset recovery)
				// issuing loadNextPage with the same cursor - a duplicate request.
				if (this.isLoadingAllPages) {
					return;
				}
				this.isLoadingAllPages = true;
				try {
					while (this.hasNextPage && !this.hasLoadError) {
						// Sequential paging: each page depends on the cursor from the previous response, so awaits run in order.
						// eslint-disable-next-line no-await-in-loop
						await this.loadNextPage();
					}
				} finally {
					this.isLoadingAllPages = false;
				}
			},
			onAddClick(event) {
				im_v2_lib_analytics.Analytics.getInstance().userAdd.onChatSidebarClick(this.dialogId);
				this.showAddToChatPopup = true;
				this.showAddToChatTarget = event.target;
			},
			getEmitter() {
				return this.$Bitrix.eventEmitter;
			},
			loc(phraseCode, replacements = {}) {
				return this.$Bitrix.Loc.getMessage(phraseCode, replacements);
			}
		},
		template: `
		<div class="bx-im-sidebar-main-detail__scope">
			<DetailHeader
				:dialogId="dialogId"
				:title="title"
				:secondLevel="secondLevel"
				:withAddButton="needAddButton"
				:addButtonAsIcon="true"
				:isSearchHeaderOpened="isSearchHeaderOpened"
				:searchPlaceholder="'IM_SIDEBAR_MEMBERS_SEARCH_PLACEHOLDER'"
				:searchInputTestId="'im-sidebar-members-search-input'"
				:delayForFocusOnStart="0"
				withSearch
				@changeQuery="onChangeQuery"
				@toggleSearchPanelOpened="toggleSearchPanelOpened"
				@addClick="onAddClick"
				@back="onBackClick"
			/>
			<div class="bx-im-sidebar-detail__container bx-im-sidebar-main-detail__container" @scroll="onScroll">
				<div v-if="needCopyLinkButton && !isSearchHeaderOpened" class="bx-im-sidebar-main-detail__invitation-button-container">
					<ChatButton
						:text="loc('IM_SIDEBAR_COPY_INVITE_LINK')"
						:size="ButtonSize.M"
						:color="ButtonColor.PrimaryBorder"
						:isRounded="true"
						:isUppercase="false"
						icon="link"
						@click="onCopyInviteClick"
					/>
				</div>
				<DetailUser
					v-for="userDialogId in visibleUserDialogIds"
					:key="userDialogId"
					:dialogId="userDialogId"
					:contextDialogId="dialogId"
					:isOwner="isOwner(userDialogId)"
					:isManager="isManager(userDialogId)"
					:highlightQuery="isSearchActive ? searchQuery.trim() : ''"
					@contextMenuClick="onContextMenuClick"
				/>
				<DetailEmptySearchState
					v-if="showEmptySearchState"
					:title="loc('IM_SIDEBAR_MEMBERS_SEARCH_NOT_FOUND_TITLE')"
					:subTitle="loc('IM_SIDEBAR_MEMBERS_SEARCH_NOT_FOUND_SUBTITLE')"
					role="status"
					aria-live="polite"
					data-testid="im-sidebar-members-search-empty"
				/>
				<Loader v-if="isLoading" class="bx-im-sidebar-detail__loader-container" />
				<div
					v-else-if="hasLoadError"
					class="bx-im-sidebar-main-detail__error-container"
					data-testid="im-sidebar-members-error"
					role="alert"
				>
					<DetailEmptyState
						:title="loc('IM_SIDEBAR_MEMBERS_LOAD_ERROR')"
						:iconType="SidebarDetailBlock.messageSearch"
						data-testid="im-sidebar-members-error-message"
					/>
					<ChatButton
						:text="loc('IM_SIDEBAR_MEMBERS_LOAD_ERROR_RETRY')"
						:size="ButtonSize.M"
						:color="ButtonColor.PrimaryBorder"
						:isRounded="true"
						:isUppercase="false"
						data-testid="im-sidebar-members-retry-btn"
						@click="onRetryClick"
					/>
				</div>
			</div>
			<component
				v-if="showAddToChatPopup"
				:is="addMembersPopupComponent"
				:bindElement="showAddToChatTarget || {}"
				:dialogId="dialogId"
				:popupConfig="addPopupConfig"
				@close="showAddToChatPopup = false"
			/>
		</div>
	`
	};

	class FavoriteMenu extends SidebarMenu {
		constructor(applicationContext) {
			super(applicationContext);
			this.id = 'im-sidebar-context-menu';
		}
		getMenuItems() {
			return [this.getOpenContextMessageItem(), this.getDeleteFromFavoriteItem()];
		}
		getDeleteFromFavoriteItem() {
			return {
				title: main_core.Loc.getMessage('IM_SIDEBAR_MENU_REMOVE_FROM_SAVED_V2'),
				onClick: function () {
					const messageService = new im_v2_provider_service_message.MessageService({
						chatId: this.context.chatId
					});
					messageService.removeMessageFromFavorite(this.context.messageId);
					this.menuInstance.close();
				}.bind(this)
			};
		}
	}

	const REQUEST_ITEMS_LIMIT$2 = 50;
	class FavoriteSearch {
		hasMoreItemsToLoad = true;
		#query = '';
		constructor({
			dialogId
		}) {
			this.store = im_v2_application_core.Core.getStore();
			this.restClient = im_v2_application_core.Core.getRestClient();
			this.dialogId = dialogId;
			this.chatId = getChatId(dialogId);
			this.userManager = new im_v2_lib_user.UserManager();
		}
		searchOnServer(query) {
			if (this.#query !== query) {
				this.#query = query;
				this.hasMoreItemsToLoad = true;
			}
			return this.request();
		}
		resetSearchState() {
			this.#query = '';
			this.hasMoreItemsToLoad = true;
			void this.store.dispatch('sidebar/favorites/clearSearch', {});
		}
		async request() {
			const queryParams = this.getQueryParams();
			let responseData = {};
			try {
				const response = await this.restClient.callMethod(im_v2_const.RestMethod.imChatFavoriteGet, queryParams);
				responseData = response.data();
			} catch (error) {
				console.error('SidebarSearch: Im.imChatFavoriteGet: page request error', error);
			}
			return this.#processSearchResponse(responseData);
		}
		#processSearchResponse(response) {
			return this.updateModels(response).then(() => {
				return response.list.map(message => message.messageId);
			});
		}
		getQueryParams() {
			const queryParams = {
				CHAT_ID: this.chatId,
				LIMIT: REQUEST_ITEMS_LIMIT$2,
				SEARCH_MESSAGE: this.#query
			};
			const lastId = this.store.getters['sidebar/favorites/getSearchResultCollectionLastId'](this.chatId);
			if (lastId > 0) {
				queryParams.LAST_ID = lastId;
			}
			return queryParams;
		}
		updateModels(resultData) {
			const {
				list = [],
				users = [],
				files = [],
				tariffRestrictions = {}
			} = resultData;
			const addUsersPromise = this.userManager.setUsersToModel(users);
			const isHistoryLimitExceeded = Boolean(tariffRestrictions.isHistoryLimitExceeded);
			const rawMessages = list.map(favorite => favorite.message);
			const hasNextPage = list.length === REQUEST_ITEMS_LIMIT$2;
			const lastId = getLastElementId(list);
			const setFilesPromise = this.store.dispatch('files/set', files);
			const storeMessagesPromise = this.store.dispatch('messages/store', rawMessages);
			const setFavoritesPromise = this.store.dispatch('sidebar/favorites/setSearch', {
				chatId: this.chatId,
				favorites: list,
				hasNextPage,
				lastId,
				isHistoryLimitExceeded
			});
			return Promise.all([setFilesPromise, storeMessagesPromise, setFavoritesPromise, addUsersPromise]);
		}
	}

	// @vue/component
	const FavoriteItem = {
		name: 'FavoriteItem',
		components: {
			MessageAvatar: im_v2_component_elements_avatar.MessageAvatar,
			MessageAuthorTitle: im_v2_component_elements_chatTitle.MessageAuthorTitle
		},
		props: {
			favorite: {
				type: Object,
				required: true
			},
			chatId: {
				type: Number,
				required: true
			},
			dialogId: {
				type: String,
				required: true
			},
			searchQuery: {
				type: String,
				default: ''
			}
		},
		emits: ['contextMenuClick'],
		data() {
			return {
				showContextButton: false
			};
		},
		computed: {
			AvatarSize: () => im_v2_component_elements_avatar.AvatarSize,
			favoriteItem() {
				return this.favorite;
			},
			favoriteMessage() {
				return this.$store.getters['messages/getById'](this.favoriteItem.messageId);
			},
			authorDialogId() {
				return this.favoriteMessage.authorId.toString();
			},
			messageText() {
				const purifiedMessage = im_v2_lib_parser.Parser.purifyMessage(this.favoriteMessage);
				const textToShow = main_core.Text.encode(purifiedMessage);
				if (this.searchQuery.length === 0) {
					return textToShow;
				}
				return im_v2_lib_textHighlighter.highlightText(textToShow, this.searchQuery);
			},
			isCopilot() {
				return this.$store.getters['users/bots/isCopilot'](this.favoriteMessage.authorId);
			}
		},
		methods: {
			onContextMenuClick(event) {
				this.$emit('contextMenuClick', {
					id: this.favoriteItem.id,
					messageId: this.favorite.messageId,
					target: event.currentTarget
				});
			},
			onItemClick() {
				this.getEmitter().emit(im_v2_const.EventType.dialog.goToMessageContext, {
					messageId: this.favorite.messageId,
					dialogId: this.dialogId
				});
			},
			getEmitter() {
				return this.$Bitrix.eventEmitter;
			}
		},
		template: `
		<div 
			class="bx-im-favorite-item__container bx-im-favorite-item__scope" 
			@click.stop="onItemClick"
			@mouseover="showContextButton = true"
			@mouseleave="showContextButton = false"
		>
			<div class="bx-im-favorite-item__header-container">
				<div class="bx-im-favorite-item__author-container">
					<MessageAvatar
						:messageId="favoriteItem.messageId"
						:authorId="authorDialogId"
						:size="AvatarSize.XS"
						class="bx-im-favorite-item__author-avatar"
					/>
					<MessageAuthorTitle 
						:dialogId="authorDialogId"
						:messageId="favoriteItem.messageId"
						:withLeftIcon="!isCopilot"
						:showItsYou="false" 
						class="bx-im-favorite-item__author-text"
					/>
				</div>
				<button 
					v-if="showContextButton"
					class="bx-im-messenger__context-menu-icon"
					@click.stop="onContextMenuClick"
				></button>
			</div>
			<div class="bx-im-favorite-item__message-text" v-html="messageText"></div>
		</div>
	`
	};

	const DEFAULT_MIN_TOKEN_SIZE = 3;

	// @vue/component
	const FavoritePanel = {
		name: 'FavoritePanel',
		components: {
			FavoriteItem,
			DateGroup,
			StartState: DetailEmptyState,
			DetailEmptyState,
			DetailHeader,
			DetailEmptySearchState,
			Loader: im_v2_component_elements_loader.Loader,
			TariffLimit
		},
		props: {
			dialogId: {
				type: String,
				required: true
			},
			secondLevel: {
				type: Boolean,
				default: false
			}
		},
		data() {
			return {
				isLoading: false,
				isSearchHeaderOpened: false,
				searchQuery: '',
				searchResult: [],
				currentServerQueries: 0,
				minTokenSize: DEFAULT_MIN_TOKEN_SIZE
			};
		},
		computed: {
			SidebarDetailBlock: () => im_v2_const.SidebarDetailBlock,
			favorites() {
				if (this.isSearchHeaderOpened) {
					return this.$store.getters['sidebar/favorites/getSearchResultCollection'](this.chatId);
				}
				return this.$store.getters['sidebar/favorites/get'](this.chatId);
			},
			formattedCollection() {
				return this.collectionFormatter.format(this.favorites);
			},
			isEmptyState() {
				return this.formattedCollection.length === 0;
			},
			dialog() {
				return this.$store.getters['chats/get'](this.dialogId, true);
			},
			chatId() {
				return this.dialog.chatId;
			},
			preparedQuery() {
				return this.searchQuery.trim().toLowerCase();
			},
			isSearchQueryMinimumSize() {
				return this.preparedQuery.length < this.minTokenSize;
			},
			hasHistoryLimit() {
				return this.$store.getters['sidebar/favorites/isHistoryLimitExceeded'](this.chatId);
			}
		},
		watch: {
			preparedQuery(newQuery, previousQuery) {
				if (newQuery === previousQuery) {
					return;
				}
				this.cleanSearchResult();
				this.startSearch();
			}
		},
		created() {
			this.initSettings();
			this.collectionFormatter = new SidebarCollectionFormatter();
			this.contextMenu = new FavoriteMenu({
				emitter: this.getEmitter()
			});
			this.service = new Favorite({
				dialogId: this.dialogId
			});
			this.serviceSearch = new FavoriteSearch({
				dialogId: this.dialogId
			});
			this.searchOnServerDelayed = main_core.Runtime.debounce(this.searchOnServer, 500, this);
		},
		beforeUnmount() {
			this.contextMenu.destroy();
			this.collectionFormatter.destroy();
		},
		methods: {
			initSettings() {
				const settings = main_core.Extension.getSettings('im.v2.component.sidebar');
				this.minTokenSize = settings.get('minSearchTokenSize', DEFAULT_MIN_TOKEN_SIZE);
			},
			searchOnServer(query) {
				this.currentServerQueries++;
				this.serviceSearch.searchOnServer(query).then(() => {
					if (query !== this.preparedQuery) {
						this.isLoading = false;
					}
				}).catch(error => {
					console.error(error);
				}).finally(() => {
					this.currentServerQueries--;
					this.stopLoader();
					if (this.isSearchQueryMinimumSize) {
						this.cleanSearchResult();
					}
				});
			},
			stopLoader() {
				if (this.currentServerQueries > 0) {
					return;
				}
				this.isLoading = false;
			},
			startSearch() {
				if (this.isSearchQueryMinimumSize) {
					this.cleanSearchResult();
				} else {
					this.isLoading = true;
					this.searchOnServerDelayed(this.preparedQuery);
				}
			},
			cleanSearchResult() {
				this.searchResult = [];
				this.serviceSearch.resetSearchState();
			},
			onChangeQuery(query) {
				this.searchQuery = query;
			},
			toggleSearchPanelOpened() {
				this.isSearchHeaderOpened = !this.isSearchHeaderOpened;
			},
			onContextMenuClick(event) {
				const item = {
					id: event.id,
					messageId: event.messageId,
					dialogId: this.dialogId,
					chatId: this.chatId
				};
				this.contextMenu.openMenu(item, event.target);
			},
			onBackClick() {
				this.getEmitter().emit(im_v2_const.EventType.sidebar.close, {
					panel: im_v2_const.SidebarDetailBlock.favorite
				});
			},
			needToLoadNextPage(event) {
				const target = event.target;
				const isAtThreshold = target.scrollTop + target.clientHeight >= target.scrollHeight - target.clientHeight;
				const nameGetter = this.searchQuery.length > 0 ? 'sidebar/favorites/hasNextPageSearch' : 'sidebar/favorites/hasNextPage';
				const hasNextPage = this.$store.getters[nameGetter](this.chatId);
				return isAtThreshold && hasNextPage;
			},
			async onScroll(event) {
				this.contextMenu.destroy();
				if (this.isLoading || !this.needToLoadNextPage(event)) {
					return;
				}
				this.isLoading = true;
				if (this.isSearchQueryMinimumSize) {
					await this.service.loadNextPage();
				} else {
					await this.serviceSearch.request();
				}
				this.isLoading = false;
			},
			getEmitter() {
				return this.$Bitrix.eventEmitter;
			},
			loc(phraseCode, replacements = {}) {
				return this.$Bitrix.Loc.getMessage(phraseCode, replacements);
			}
		},
		template: `
		<div class="bx-im-sidebar-favorite-detail__scope">
			<DetailHeader
				:dialogId="dialogId"
				:title="loc('IM_SIDEBAR_FAVORITE_DETAIL_TITLE')"
				:secondLevel="secondLevel"
				:isSearchHeaderOpened="isSearchHeaderOpened"
				:delayForFocusOnStart="0"
				@changeQuery="onChangeQuery"
				@toggleSearchPanelOpened="toggleSearchPanelOpened"
				withSearch
				@back="onBackClick"
			/>
			<div class="bx-im-sidebar-favorite-detail__container bx-im-sidebar-detail__container" @scroll="onScroll">
				<div
					v-for="dateGroup in formattedCollection"
					class="bx-im-sidebar-favorite-detail__date-group_container"
				>
					<DateGroup :dateText="dateGroup.dateGroupTitle" />
					<FavoriteItem
						v-for="favorite in dateGroup.items"
						:favorite="favorite"
						:chatId="chatId"
						:dialogId="dialogId"
						:searchQuery="searchQuery"
						@contextMenuClick="onContextMenuClick"
					/>
				</div>
				<TariffLimit
					v-if="hasHistoryLimit"
					:dialogId="dialogId"
					:panel="SidebarDetailBlock.favorite"
					class="bx-im-sidebar-favorite-detail__tariff-limit-container"
				/>
				<template v-if="!isLoading">
					<template v-if="isSearchHeaderOpened">
						<StartState
							v-if="preparedQuery.length === 0"
							:title="loc('IM_SIDEBAR_SEARCH_MESSAGE_START_TITLE')"
							:iconType="SidebarDetailBlock.messageSearch"
						/>
						<DetailEmptySearchState
							v-else-if="isEmptyState"
							:title="loc('IM_SIDEBAR_MESSAGE_SEARCH_NOT_FOUND_EXTENDED')"
							:subTitle="loc('IM_SIDEBAR_MESSAGE_SEARCH_NOT_FOUND_DESCRIPTION_EXTENDED')"
						/>
					</template>
					<DetailEmptyState
						v-else-if="isEmptyState"
						:title="loc('IM_SIDEBAR_FAVORITES_EMPTY')"
						:iconType="SidebarDetailBlock.favorite"
					/>
				</template>
				<Loader v-if="isLoading" class="bx-im-sidebar-detail__loader-container" />
			</div>
		</div>
	`
	};

	const REQUEST_ITEMS_LIMIT$1 = 50;
	class MessageSearch {
		// eslint-disable-next-line no-unused-private-class-members
		hasMoreItemsToLoad = true;
		#lastMessageId = 0;
		#query = '';
		// A response belongs to the search it was asked for. A cleanup or a new query resets the search
		// while a request is on its way, and its response would still move the cursor and write the
		// messages it found - the cleared ones included - into the models, so it is told apart on arrival.
		#generation = 0;
		constructor({
			dialogId
		}) {
			this.store = im_v2_application_core.Core.getStore();
			this.restClient = im_v2_application_core.Core.getRestClient();
			this.dialogId = dialogId;
			this.chatId = getChatId(dialogId);
			this.userManager = new im_v2_lib_user.UserManager();
		}
		searchOnServer(query) {
			if (this.#query !== query) {
				this.#query = query;
				this.hasMoreItemsToLoad = true;
				this.#lastMessageId = 0;
				this.#generation++;
			}
			return this.#request();
		}
		loadNextPage() {
			return this.#request();
		}
		#request() {
			const config = {
				SEARCH_MESSAGE: this.#query,
				CHAT_ID: this.chatId
			};
			if (this.#lastMessageId > 0) {
				config.LAST_ID = this.#lastMessageId;
			}
			const generation = this.#generation;
			return new Promise((resolve, reject) => {
				this.restClient.callMethod(im_v2_const.RestMethod.imDialogMessagesSearch, config).then(response => {
					// the search this request was made for is gone: nothing of the answer is kept
					if (generation !== this.#generation) {
						resolve([]);
						return;
					}
					const responseData = response.data();
					resolve(this.#processSearchResponse(responseData));
				}).catch(error => reject(error));
			});
		}
		loadFirstPage() {
			return Promise.resolve();
		}
		resetSearchState() {
			this.#lastMessageId = 0;
			this.#query = '';
			this.hasMoreItemsToLoad = true;
			this.#generation++;
		}
		#processSearchResponse(response) {
			this.#lastMessageId = getLastElementId(response.messages);
			if (response.messages.length < REQUEST_ITEMS_LIMIT$1) {
				this.hasMoreItemsToLoad = false;
			}
			return this.#updateModels(response).then(() => {
				return response.messages.map(message => message.id);
			});
		}
		#updateModels(rawData) {
			const {
				files,
				users,
				usersShort,
				reactions,
				additionalMessages,
				messages,
				tariffRestrictions = {}
			} = rawData;
			const isHistoryLimitExceeded = Boolean(tariffRestrictions.isHistoryLimitExceeded);
			const historyLimitPromise = this.store.dispatch('sidebar/messageSearch/setHistoryLimitExceeded', {
				chatId: this.chatId,
				isHistoryLimitExceeded
			});
			const usersPromise = Promise.all([this.userManager.setUsersToModel(users), this.userManager.addUsersToModel(usersShort)]);
			const filesPromise = this.store.dispatch('files/set', files);
			const reactionsPromise = this.store.dispatch('messages/reactions/set', reactions);
			const additionalMessagesPromise = this.store.dispatch('messages/store', additionalMessages);
			const messagesPromise = this.store.dispatch('messages/store', messages);
			return Promise.all([filesPromise, usersPromise, reactionsPromise, additionalMessagesPromise, messagesPromise, historyLimitPromise]);
		}
	}

	// @vue/component
	const SearchItem = {
		name: 'SearchItem',
		components: {
			ChatAvatar: im_v2_component_elements_avatar.ChatAvatar,
			ChatTitle: im_v2_component_elements_chatTitle.ChatTitle
		},
		props: {
			messageId: {
				type: [String, Number],
				required: true
			},
			dialogId: {
				type: String,
				required: true
			},
			query: {
				type: String,
				default: ''
			}
		},
		computed: {
			AvatarSize: () => im_v2_component_elements_avatar.AvatarSize,
			message() {
				return this.$store.getters['messages/getById'](this.messageId);
			},
			authorDialogId() {
				return this.message.authorId.toString();
			},
			isSystem() {
				return this.message.authorId === 0;
			},
			messageText() {
				const purifiedMessage = im_v2_lib_parser.Parser.purifyMessage(this.message);
				return im_v2_lib_textHighlighter.highlightText(main_core.Text.encode(purifiedMessage), this.query);
			}
		},
		methods: {
			onItemClick() {
				this.getEmitter().emit(im_v2_const.EventType.dialog.goToMessageContext, {
					messageId: this.messageId,
					dialogId: this.dialogId
				});
				im_v2_lib_analytics.Analytics.getInstance().messageSearch.onSearchResultClick(this.dialogId, this.message.date);
			},
			onMessageBodyClick(event) {
				if (event.target.tagName === 'A') {
					event.stopPropagation();
				}
			},
			getEmitter() {
				return this.$Bitrix.eventEmitter;
			}
		},
		template: `
		<div 
			class="bx-im-message-search-item__container bx-im-message-search-item__scope" 
			@click.stop="onItemClick"
		>
			<div class="bx-im-message-search-item__header-container">
				<div class="bx-im-message-search-item__author-container">
					<template v-if="!isSystem">
						<ChatAvatar
							:size="AvatarSize.XS"
							:avatarDialogId="authorDialogId"
							class="bx-im-message-search-item__author-avatar"
						/>
						<ChatTitle 
							:dialogId="authorDialogId" 
							:showItsYou="false" 
							class="bx-im-message-search-item__author-text" 
						/>
					</template>
					<template v-else>
						<span class="bx-im-message-search-item__system-author">
							{{ $Bitrix.Loc.getMessage('IM_SIDEBAR_SYSTEM_MESSAGE') }}
						</span>
					</template>
				</div>
			</div>
			<div class="bx-im-message-search-item__message-text" v-html="messageText" @click="onMessageBodyClick"></div>
		</div>
	`
	};

	const ICON_SIZE$2 = 24;

	// One opening: the handler of a picked day is also what names the entry to the analytics.

	// @vue/component
	const DateNavigationButton = {
		name: 'DateNavigationButton',
		directives: {
			hint: ui_vue3_directives_hint.hint
		},
		components: {
			BIcon: ui_iconSet_api_vue.BIcon
		},
		props: {
			dialogId: {
				type: String,
				required: true
			}
		},
		emits: ['open'],
		data() {
			return {
				isCalendarOpened: false
			};
		},
		computed: {
			Outline: () => ui_iconSet_api_vue.Outline,
			ICON_SIZE: () => ICON_SIZE$2,
			isDateNavigationAvailable() {
				return im_v2_lib_feature.FeatureManager.isFeatureAvailable(im_v2_lib_feature.Feature.isMessageDateNavigationAvailable);
			},
			dateNavigationTitle() {
				return this.$Bitrix.Loc.getMessage('IM_SIDEBAR_SEARCH_MESSAGE_DATE_NAVIGATION_TITLE');
			},
			dialog() {
				return this.$store.getters['chats/get'](this.dialogId, true);
			}
		},
		created() {
			// not in data(): a reactive proxy breaks the private fields the calendar reads in destroy()
			this.calendar = null;
		},
		// The panel is kept alive between showings (KeepAlive in sidebar-panel.js), so these hooks run on
		// the first showing too: subscribing in mounted as well would register the handler twice.
		activated() {
			if (!this.isDateNavigationAvailable) {
				return;
			}
			this.getEmitter().subscribe(im_v2_const.EventType.sidebar.openDateNavigationCalendar, this.onOpenCalendarRequest);
		},
		deactivated() {
			// unconditionally, unlike the subscription: the feature may have been switched off meanwhile
			this.getEmitter().unsubscribe(im_v2_const.EventType.sidebar.openDateNavigationCalendar, this.onOpenCalendarRequest);
			this.destroyCalendar();
		},
		beforeUnmount() {
			this.destroyCalendar();
		},
		methods: {
			onButtonClick() {
				this.openCalendar({
					selectedDate: '',
					viewDate: this.getLastMessageDate(),
					onDaySelect: this.onSearchPanelDaySelect
				});
			},
			onOpenCalendarRequest(event) {
				const {
					dialogId,
					date
				} = event.getData();
				if (dialogId !== this.dialogId) {
					return;
				}
				this.openCalendar({
					selectedDate: date,
					viewDate: '',
					onDaySelect: this.onDateDividerDaySelect
				});
			},
			// aria-expanded speaks for the popup of the calendar, so the flag follows it being shown
			openCalendar(opening) {
				const {
					selectedDate,
					viewDate,
					onDaySelect
				} = opening;
				this.$emit('open');
				this.destroyCalendar();
				this.calendar = new im_v2_lib_dateNavigation.DateCalendar({
					bindElement: this.$refs.button,
					dialogId: this.dialogId,
					selectedDate,
					viewDate,
					onDaySelect,
					onClose: this.destroyCalendar
				});
				this.calendar.show();
				this.isCalendarOpened = true;
			},
			// the popup lives on the page and not inside the button, so nobody else would take it down
			destroyCalendar() {
				this.calendar?.destroy();
				this.calendar = null;
				this.isCalendarOpened = false;
			},
			// the month the history ends in; without a last message the calendar just opens on the current one
			getLastMessageDate() {
				const {
					lastMessageId
				} = this.dialog;
				if (!lastMessageId) {
					return '';
				}
				const message = this.$store.getters['messages/getById'](lastMessageId);
				if (!message) {
					return '';
				}
				return im_v2_lib_dateFormatter.DateFormatter.formatDay(message.date);
			},
			onSearchPanelDaySelect({
				date
			}) {
				im_v2_lib_analytics.Analytics.getInstance().messageSearch.onGoToDateFromSearchPanel({
					dialogId: this.dialogId,
					date: im_v2_lib_dateNavigation.parseCalendarDay(date)
				});
				this.goToMessageByDate(date);
			},
			onDateDividerDaySelect({
				date
			}) {
				im_v2_lib_analytics.Analytics.getInstance().messageSearch.onGoToDateFromDateDivider({
					dialogId: this.dialogId,
					date: im_v2_lib_dateNavigation.parseCalendarDay(date)
				});
				this.goToMessageByDate(date);
			},
			// The same action as the event it sends, seen from the side of this component: the day is handed
			// over to the chat and no answer is read back.
			goToMessageByDate(date) {
				this.getEmitter().emit(im_v2_const.EventType.dialog.goToMessageByDate, {
					dialogId: this.dialogId,
					date
				});
			},
			getEmitter() {
				return this.$Bitrix.eventEmitter;
			}
		},
		template: `
		<button
			v-if="isDateNavigationAvailable"
			ref="button"
			type="button"
			class="bx-im-sidebar-search-header__ds-icon"
			:aria-label="dateNavigationTitle"
			aria-haspopup="dialog"
			:aria-expanded="isCalendarOpened ? 'true' : 'false'"
			v-hint="dateNavigationTitle"
			@click="onButtonClick"
			data-testid="im-sidebar-search-header-date-navigation-button"
		>
			<BIcon :name="Outline.CALENDAR" :size="ICON_SIZE" />
		</button>
	`
	};

	const ICON_SIZE$1 = 24;

	// @vue/component
	const SearchHeader = {
		name: 'SearchHeader',
		components: {
			SearchInput: im_v2_component_elements_searchInput.SearchInput,
			BIcon: ui_iconSet_api_vue.BIcon,
			DateNavigationButton
		},
		props: {
			dialogId: {
				type: String,
				required: true
			},
			secondLevel: {
				type: Boolean,
				default: false
			}
		},
		emits: ['back', 'changeQuery'],
		computed: {
			Outline: () => ui_iconSet_api_vue.Outline,
			ICON_SIZE: () => ICON_SIZE$1,
			// The leading button carries an icon alone, and the same button leaves the second level of the
			// panel and closes the panel on the first one: a screen reader has to tell those two apart.
			backTitle() {
				return this.$Bitrix.Loc.getMessage('IM_SIDEBAR_SEARCH_MESSAGE_BACK_ARIA');
			},
			closeTitle() {
				return this.$Bitrix.Loc.getMessage('IM_SIDEBAR_SEARCH_MESSAGE_CLOSE_ARIA');
			}
		},
		methods: {
			// the field focuses itself with a delay, and the calendar is a dialog that takes the focus on
			// open: the delayed focus is called off before the dialog appears
			onDateNavigationOpen() {
				this.$refs.searchInput.cancelFocusOnStart();
			}
		},
		template: `
		<div class="bx-im-sidebar-search-header__container bx-im-sidebar-search-header__scope">
			<div class="bx-im-sidebar-search-header__title-container">
				<button
					v-if="secondLevel"
					type="button"
					class="bx-im-sidebar-search-header__ds-icon"
					:aria-label="backTitle"
					@click="$emit('back')"
					data-testid="im-sidebar-search-header-back-button"
				>
					<BIcon :name="Outline.CHEVRON_LEFT_L" :size="ICON_SIZE" />
				</button>
				<button
					v-else
					type="button"
					class="bx-im-sidebar-search-header__ds-icon"
					:aria-label="closeTitle"
					@click="$emit('back')"
					data-testid="im-sidebar-search-header-close-button"
				>
					<BIcon :name="Outline.CROSS_L" :size="ICON_SIZE" />
				</button>
				<SearchInput
					ref="searchInput"
					:placeholder="$Bitrix.Loc.getMessage('IM_SIDEBAR_SEARCH_MESSAGE_PLACEHOLDER')"
					:withIcon="false"
					:delayForFocusOnStart="300"
					@queryChange="$emit('changeQuery', $event)"
					@closeByEsc="$emit('back')"
					class="bx-im-sidebar-search-header__input"
				/>
			</div>
			<DateNavigationButton :dialogId="dialogId" @open="onDateNavigationOpen" />
		</div>
	`
	};

	// @vue/component
	const MessageSearchPanel = {
		name: 'MessageSearchPanel',
		components: {
			DateGroup,
			SearchItem,
			Loader: im_v2_component_elements_loader.Loader,
			StartState: DetailEmptyState,
			SearchHeader,
			DetailEmptySearchState,
			TariffLimit
		},
		props: {
			dialogId: {
				type: String,
				required: true
			},
			secondLevel: {
				type: Boolean,
				default: false
			}
		},
		data() {
			return {
				searchQuery: '',
				isLoading: false,
				searchResult: [],
				currentServerQueries: 0,
				wasSearchStarted: false
			};
		},
		computed: {
			SidebarDetailBlock: () => im_v2_const.SidebarDetailBlock,
			formattedCollection() {
				const messages = this.searchResult.map(messageId => {
					return this.$store.getters['messages/getById'](messageId);
				}).filter(item => Boolean(item));
				return this.collectionFormatter.format(messages);
			},
			isEmptyState() {
				return this.preparedQuery.length > 0 && this.formattedCollection.length === 0;
			},
			preparedQuery() {
				return this.searchQuery.trim().toLowerCase();
			},
			dialog() {
				return this.$store.getters['chats/get'](this.dialogId, true);
			},
			chatId() {
				return this.dialog.chatId;
			},
			hasHistoryLimit() {
				return this.$store.getters['sidebar/messageSearch/isHistoryLimitExceeded'](this.chatId);
			}
		},
		watch: {
			preparedQuery(newQuery, previousQuery) {
				if (newQuery === previousQuery) {
					return;
				}
				this.dropRequestsInFlight();
				this.service.resetSearchState();
				this.searchResult = [];
				this.startSearch(newQuery);
			}
		},
		created() {
			this.service = new MessageSearch({
				dialogId: this.dialogId
			});
			// The panel keeps its results outside the store, so a response that left before a cleanup or a
			// query change has to be recognised on arrival: it belongs to the generation it was started in.
			this.searchGeneration = 0;
			this.collectionFormatter = new SidebarCollectionFormatter();
			this.searchOnServerDelayed = main_core.Runtime.debounce(this.searchOnServer, 500, this);
			main_core_events.EventEmitter.subscribe(im_v2_const.EventType.dialog.onHistoryCleared, this.onHistoryCleared);
		},
		beforeUnmount() {
			main_core_events.EventEmitter.unsubscribe(im_v2_const.EventType.dialog.onHistoryCleared, this.onHistoryCleared);
			this.collectionFormatter.destroy();
		},
		methods: {
			searchOnServer(query) {
				this.currentServerQueries++;
				const generation = this.searchGeneration;
				this.service.searchOnServer(query).then(messageIds => {
					if (generation !== this.searchGeneration || query !== this.preparedQuery) {
						return;
					}
					this.searchResult = this.mergeResult(messageIds);
					im_v2_lib_analytics.Analytics.getInstance().messageSearch.onGetSearchResult(this.dialogId, this.searchResult);
				}).catch(error => {
					console.error(error);
				}).finally(() => {
					if (generation !== this.searchGeneration) {
						return;
					}
					this.currentServerQueries--;
					this.stopLoader();
				});
			},
			startSearch(query) {
				if (!this.wasSearchStarted) {
					im_v2_lib_analytics.Analytics.getInstance().messageSearch.onStartSearch(this.dialogId);
					this.wasSearchStarted = true;
				}
				if (query.length < 3) {
					return;
				}
				if (query.length >= 3) {
					this.isLoading = true;
					this.searchOnServerDelayed(query);
				}
				if (query.length === 0) {
					this.cleanSearchResult();
				}
			},
			stopLoader() {
				if (this.currentServerQueries > 0) {
					return;
				}
				this.isLoading = false;
			},
			cleanSearchResult() {
				this.searchResult = [];
			},
			// the results found so far name messages the cleanup has deleted, and the panel keeps them in
			// its own state, out of reach of the collections the cleanup emptied - so the query is asked
			// again and the server answers with what is left of the chat. The requests already in flight
			// answer with the deleted messages themselves and are dropped rather than merged in.
			onHistoryCleared(event) {
				const {
					chatId
				} = event.getData();
				if (this.chatId !== chatId || this.preparedQuery.length === 0) {
					return;
				}
				this.dropRequestsInFlight();
				this.service.resetSearchState();
				this.searchResult = [];
				this.startSearch(this.preparedQuery);
			},
			// A response of an earlier generation answers with what the panel has already thrown away, so it
			// is dropped on arrival instead of being merged in. The loader belongs to the caller from here
			// on: the dropped responses no longer stop it, and startSearch turns it back on for its own.
			dropRequestsInFlight() {
				this.searchGeneration++;
				this.currentServerQueries = 0;
				this.isLoading = false;
			},
			needToLoadNextPage(event) {
				const target = event.target;
				return target.scrollTop + target.clientHeight >= target.scrollHeight - target.clientHeight;
			},
			onScroll(event) {
				if (this.isLoading || this.preparedQuery.length === 0) {
					return;
				}
				if (!this.needToLoadNextPage(event) || !this.service.hasMoreItemsToLoad) {
					return;
				}
				this.isLoading = true;
				const generation = this.searchGeneration;
				this.service.loadNextPage().then(messageIds => {
					if (generation !== this.searchGeneration) {
						return;
					}
					this.searchResult = this.mergeResult(messageIds);
					this.isLoading = false;
				}).catch(error => {
					im_v2_lib_logger.Logger.warn('Message Search: loadNextPage error', error);
				});
			},
			mergeResult(messageIds) {
				return [...this.searchResult, ...messageIds].sort((a, z) => z - a);
			},
			onChangeQuery(query) {
				this.searchQuery = query;
			},
			onClickBack() {
				this.getEmitter().emit(im_v2_const.EventType.sidebar.close, {
					panel: im_v2_const.SidebarDetailBlock.messageSearch
				});
			},
			getEmitter() {
				return this.$Bitrix.eventEmitter;
			},
			loc(phraseCode, replacements = {}) {
				return this.$Bitrix.Loc.getMessage(phraseCode, replacements);
			}
		},
		template: `
		<div class="bx-im-message-search-detail__scope" data-testid="im-sidebar-search-panel">
			<SearchHeader
				:dialogId="dialogId"
				:secondLevel="secondLevel"
				@changeQuery="onChangeQuery"
				@back="onClickBack"
			/>
			<div class="bx-im-message-search-detail__container bx-im-sidebar-detail__container" @scroll="onScroll">
				<StartState
					v-if="!isLoading && preparedQuery.length === 0"
					:title="loc('IM_SIDEBAR_SEARCH_MESSAGE_START_TITLE')"
					:iconType="SidebarDetailBlock.messageSearch"
				/>
				<DetailEmptySearchState
					v-if="!isLoading && isEmptyState"
					:title="loc('IM_SIDEBAR_MESSAGE_SEARCH_NOT_FOUND')"
					:subTitle="loc('IM_SIDEBAR_MESSAGE_SEARCH_NOT_FOUND_DESCRIPTION')"
				/>
				<Loader v-if="isLoading && isEmptyState" class="bx-im-message-search-detail__loader" />
				<div v-for="dateGroup in formattedCollection" class="bx-im-message-search-detail__date-group_container">
					<DateGroup :dateText="dateGroup.dateGroupTitle" />
					<SearchItem
						v-for="item in dateGroup.items"
						:messageId="item.id"
						:dialogId="dialogId"
						:query="preparedQuery"
					/>
				</div>
				<TariffLimit
					v-if="hasHistoryLimit"
					:dialogId="dialogId"
					:panel="SidebarDetailBlock.messageSearch"
					class="bx-im-message-search-detail__tariff-limit-container"
				/>
			</div>
		</div>
	`
	};

	const ItemTextByChatType = {
		[im_v2_const.ChatType.channel]: () => main_core.Loc.getMessage('IM_SIDEBAR_CHAT_TYPE_CHANNEL'),
		[im_v2_const.ChatType.openChannel]: () => main_core.Loc.getMessage('IM_SIDEBAR_CHAT_TYPE_CHANNEL'),
		[im_v2_const.ChatType.generalChannel]: () => main_core.Loc.getMessage('IM_SIDEBAR_CHAT_TYPE_CHANNEL'),
		[im_v2_const.ChatType.collab]: () => im_v2_lib_collab.CollabManager.getSidebarChatTypeText(),
		default: () => main_core.Loc.getMessage('IM_SIDEBAR_CHAT_TYPE_GROUP_V2')
	};

	// @vue/component
	const ChatItem = {
		name: 'ChatItem',
		components: {
			ChatAvatar: im_v2_component_elements_avatar.ChatAvatar,
			ChatTitle: im_v2_component_elements_chatTitle.ChatTitle
		},
		props: {
			dialogId: {
				type: String,
				required: true
			},
			dateMessage: {
				type: String,
				default: ''
			}
		},
		emits: ['clickItem'],
		computed: {
			AvatarSize: () => im_v2_component_elements_avatar.AvatarSize,
			dialog() {
				return this.$store.getters['chats/get'](this.dialogId, true);
			},
			chatItemText() {
				const handler = ItemTextByChatType[this.dialog.type] ?? ItemTextByChatType.default;
				return handler();
			},
			formattedDate() {
				if (!this.dateMessage) {
					return '';
				}
				const date = im_v2_lib_utils.Utils.date.cast(this.dateMessage);
				return this.formatDate(date);
			}
		},
		methods: {
			onClick(event) {
				this.$emit('clickItem', {
					dialogId: this.dialogId,
					nativeEvent: event
				});
			},
			formatDate(date) {
				return im_v2_lib_dateFormatter.DateFormatter.formatByTemplate(date, im_v2_lib_dateFormatter.DateTemplate.recent);
			}
		},
		template: `
		<div 
			@click="onClick"
			class="bx-im-chat-with-user-item__container bx-im-chat-with-user-item__scope"
		>
			<div class="bx-im-chat-with-user-item__avatar-container">
				<ChatAvatar :avatarDialogId="dialogId" :size="AvatarSize.XL" />
			</div>
			<div class="bx-im-chat-with-user-item__content-container">
				<div class="bx-im-chat-with-user-item__content_header">
					<ChatTitle :dialogId="dialogId" />
					<div v-if="formattedDate.length > 0" class="bx-im-chat-with-user-item__date">
						<span>{{ formattedDate }}</span>
					</div>
				</div>
				<div class="bx-im-chat-with-user-item__item-text" :title="chatItemText">
					{{ chatItemText }}
				</div>
			</div>
		</div>
	`
	};

	const REQUEST_ITEMS_LIMIT = 50;
	class ChatsWithUser {
		hasMoreItemsToLoad = true;
		#chatsCount = 0;
		constructor({
			dialogId
		}) {
			this.store = im_v2_application_core.Core.getStore();
			this.restClient = im_v2_application_core.Core.getRestClient();
			this.dialogId = dialogId;
			this.userManager = new im_v2_lib_user.UserManager();
		}
		loadFirstPage() {
			return this.#requestPage();
		}
		loadNextPage() {
			return this.#requestPage();
		}
		#getRequestParams() {
			const userId = Number.parseInt(this.dialogId, 10);
			const requestParams = {
				filter: {
					userId
				},
				limit: REQUEST_ITEMS_LIMIT
			};
			if (this.#chatsCount > 0) {
				requestParams.offset = this.#chatsCount;
			}
			return requestParams;
		}
		async #requestPage() {
			const requestParams = this.#getRequestParams();
			const response = await this.restClient.callMethod(im_v2_const.RestMethod.imV2ChatListShared, requestParams);
			return this.#handleResponse(response.data());
		}
		async #handleResponse(response) {
			const {
				chats
			} = response;
			this.#chatsCount += chats.length;
			if (chats.length < REQUEST_ITEMS_LIMIT) {
				this.hasMoreItemsToLoad = false;
			}
			await this.#updateModels(chats);
			return chats.map(chat => {
				return {
					dialogId: chat.dialogId,
					dateMessage: chat.dateMessage
				};
			});
		}
		#updateModels(chats) {
			return this.#setDialoguesPromise(chats);
		}
		#setDialoguesPromise(chats) {
			return this.store.dispatch('chats/set', chats);
		}
	}

	// @vue/component
	const ChatsWithUserPanel = {
		name: 'ChatsWithUserPanel',
		components: {
			DetailHeader,
			ChatItem,
			DetailEmptyState,
			Loader: im_v2_component_elements_loader.Loader
		},
		props: {
			dialogId: {
				type: String,
				required: true
			},
			secondLevel: {
				type: Boolean,
				default: false
			}
		},
		data() {
			return {
				isLoading: false,
				chats: []
			};
		},
		computed: {
			SidebarDetailBlock: () => im_v2_const.SidebarDetailBlock,
			isEmptyState() {
				return !this.isLoading && this.chats.length === 0;
			},
			dialog() {
				return this.$store.getters['chats/get'](this.dialogId, true);
			},
			chatId() {
				return this.dialog.chatId;
			}
		},
		watch: {
			dialogId() {
				this.chats = [];
				this.service = new ChatsWithUser({
					dialogId: this.dialogId
				});
				void this.loadFirstPage();
			}
		},
		created() {
			this.service = new ChatsWithUser({
				dialogId: this.dialogId
			});
			void this.loadFirstPage();
		},
		methods: {
			onClick(event) {
				const {
					dialogId
				} = event;
				void im_public.Messenger.openChat(dialogId);
			},
			async loadFirstPage() {
				this.isLoading = true;
				this.chats = await this.service.loadFirstPage();
				this.isLoading = false;
			},
			needToLoadNextPage(event) {
				const target = event.target;
				return target.scrollTop + target.clientHeight >= target.scrollHeight - target.clientHeight;
			},
			async onScroll(event) {
				if (this.isLoading) {
					return;
				}
				if (!this.needToLoadNextPage(event) || !this.service.hasMoreItemsToLoad) {
					return;
				}
				this.isLoading = true;
				const nextPageChats = await this.service.loadNextPage();
				this.chats = [...this.chats, ...nextPageChats];
				this.isLoading = false;
			},
			onBackClick() {
				this.getEmitter().emit(im_v2_const.EventType.sidebar.close, {
					panel: im_v2_const.SidebarDetailBlock.chatsWithUser
				});
			},
			getEmitter() {
				return this.$Bitrix.eventEmitter;
			},
			loc(phrase) {
				return this.$Bitrix.Loc.getMessage(phrase);
			}
		},
		template: `
		<div class="bx-im-sidebar-chats-with-user-detail__scope">
			<DetailHeader
				:dialogId="dialogId"
				:title="loc('IM_SIDEBAR_SHARED_CHAT_DETAIL_TITLE')"
				:secondLevel="secondLevel"
				@back="onBackClick"
			/>
			<div 
				class="bx-im-sidebar-chats-with-user-detail__container" 
				@scroll="onScroll"
			>
				<ChatItem
					v-for="chat in chats"
					:dialogId="chat.dialogId"
					:dateMessage="chat.dateMessage"
					@clickItem="onClick"
				/>
				<DetailEmptyState
					v-if="!isLoading && isEmptyState"
					:title="loc('IM_SIDEBAR_CHATS_WITH_USER_EMPTY')"
					:iconType="SidebarDetailBlock.messageSearch"
				/>
				<Loader v-if="isLoading" class="bx-im-sidebar-chats-with-user-detail__loader-container" />
			</div>
		</div>
	`
	};

	// @vue/component
	const MultidialogItem = {
		name: 'MultidialogItem',
		props: {
			item: {
				type: Object,
				required: true
			}
		},
		computed: {
			multidialogItem() {
				return this.item;
			},
			dialogId() {
				return this.multidialogItem.dialogId;
			},
			chatId() {
				return this.multidialogItem.chatId;
			},
			title() {
				const chat = this.$store.getters['chats/get'](this.dialogId);
				return chat.name;
			},
			status() {
				return this.multidialogItem.status;
			},
			transferredStatus() {
				const code = `IM_SIDEBAR_SUPPORT_TICKET_STATUS_${this.status.toUpperCase()}`;
				return this.loc(code);
			},
			containerClasses() {
				const status = `--${this.status}`;
				const chatIsOpened = this.$store.getters['application/isChatOpen'](this.dialogId);
				return [status, {
					'--selected': chatIsOpened
				}];
			},
			counter() {
				const counter = this.$store.getters['counters/getCounterByChatId'](this.chatId);
				return im_v2_lib_counter.CounterManager.formatCounter(counter);
			},
			formatDate() {
				const date = this.multidialogItem.date;
				return im_v2_lib_dateFormatter.DateFormatter.formatByTemplate(date, im_v2_lib_dateFormatter.DateTemplate.recent);
			}
		},
		methods: {
			loc(phraseCode) {
				return this.$Bitrix.Loc.getMessage(phraseCode);
			}
		},
		template: `
		<div
			class="bx-im-multidialog-item__container bx-im-sidebar-multidialog-preview__scope"
		 	:class="containerClasses"
			:title="title"
		>
			<span class="bx-im-multidialog-item__title">{{ title }}</span>
			<span class="bx-im-multidialog-item__date">
				{{ formatDate }}
			</span>
			<div class="bx-im-multidialog-item__status">
				{{ transferredStatus }}
			</div>
			<div v-show="counter" class="bx-im-multidialog-item__count bx-im-sidebar-multidialog-preview__new-message-counter">
				{{ counter }}
			</div>
		</div>
	`
	};

	// @vue/component
	const MultidialogPanel = {
		name: 'MultidialogPanel',
		components: {
			DetailHeader,
			MultidialogItem,
			ChatButton: im_v2_component_elements_button.ChatButton,
			Loader: im_v2_component_elements_loader.Loader
		},
		props: {
			dialogId: {
				type: String,
				required: true
			},
			secondLevel: {
				type: Boolean,
				default: false
			}
		},
		data() {
			return {
				isLoading: false,
				isCreating: false
			};
		},
		computed: {
			ButtonSize: () => im_v2_component_elements_button.ButtonSize,
			ButtonColor: () => im_v2_component_elements_button.ButtonColor,
			SidebarDetailBlock: () => im_v2_const.SidebarDetailBlock,
			activeMultidialogs() {
				const multidialogs = this.$store.getters['sidebar/multidialog/getMultidialogsByStatus']([im_v2_const.MultidialogStatus.new, im_v2_const.MultidialogStatus.open]);
				return multidialogs.sort((a, b) => b.date - a.date);
			},
			closedMultidialogs() {
				const multidialogs = this.$store.getters['sidebar/multidialog/getMultidialogsByStatus']([im_v2_const.MultidialogStatus.close]);
				return multidialogs.sort((a, b) => b.date - a.date);
			},
			limitReached() {
				const openMultidialogs = this.$store.getters['sidebar/multidialog/getMultidialogsByStatus']([im_v2_const.MultidialogStatus.open]);
				const openSessionsLimit = this.$store.getters['sidebar/multidialog/getOpenSessionsLimit'];
				return openSessionsLimit <= openMultidialogs.length;
			},
			isInitedDetail() {
				return this.$store.getters['sidebar/multidialog/isInitedDetail'];
			},
			isDisabledButtonCreate() {
				return this.limitReached || !this.isInitedDetail;
			},
			buttonCreateTitle() {
				if (!this.limitReached || !this.isInitedDetail) {
					return '';
				}
				return this.loc('IM_SIDEBAR_SUPPORT_TICKET_LIMIT');
			}
		},
		created() {
			this.service = new Multidialog();
		},
		mounted() {
			void this.loadFirstPage();
		},
		methods: {
			loc(phraseCode) {
				return this.$Bitrix.Loc.getMessage(phraseCode);
			},
			onBackClick() {
				this.getEmitter().emit(im_v2_const.EventType.sidebar.close, {
					panel: im_v2_const.SidebarDetailBlock.multidialog
				});
			},
			needToLoadNextPage(event) {
				const target = event.target;
				const isAtThreshold = target.scrollTop + target.clientHeight >= target.scrollHeight - target.clientHeight;
				const hasNextPage = this.$store.getters['sidebar/multidialog/hasNextPage'];
				return isAtThreshold && hasNextPage;
			},
			async loadFirstPage() {
				if (this.isLoading) {
					return;
				}
				this.isLoading = true;
				await this.service.loadFirstPage();
				this.isLoading = false;
			},
			async onScroll(event) {
				if (this.isLoading || !this.needToLoadNextPage(event)) {
					return;
				}
				this.isLoading = true;
				await this.service.loadNextPage();
				this.isLoading = false;
			},
			async onAddSupport() {
				if (this.isCreating) {
					return;
				}
				this.isCreating = true;
				const newDialogId = await this.service.createSupportChat();
				if (newDialogId) {
					this.openChat(newDialogId);
				}
				this.isCreating = false;
			},
			openChat(dialogId) {
				void im_public.Messenger.openChat(dialogId);
			},
			getEmitter() {
				return this.$Bitrix.eventEmitter;
			}
		},
		template: `
		<div class="bx-im-sidebar-multidialog-detail__scope">
			<DetailHeader
				:dialogId="dialogId"
				:title="loc('IM_SIDEBAR_SUPPORT_TICKET_DETAIL_TITLE')"
				:secondLevel="true"
				@back="onBackClick"
			>
				<template #action>
					<div :title="buttonCreateTitle" class="bx-im-sidebar-detail-header__add-button">
						<ChatButton
							:text="loc('IM_SIDEBAR_SUPPORT_TICKET_ADD_BUTTON_TEXT')"
							:size="ButtonSize.S"
							:color="ButtonColor.PrimaryLight"
							:isLoading="isCreating"
							:isDisabled="isDisabledButtonCreate"
							:isRounded="true"
							:isUppercase="false"
							icon="plus"
							@click="onAddSupport"
						/>
					</div>
				</template>
			</DetailHeader>
			<div class="bx-im-sidebar-multidialog-detail__container bx-im-sidebar-detail__container" @scroll="onScroll">
				<MultidialogItem
					v-for="multidialog in activeMultidialogs"
					:key="multidialog.chatId"
					:item="multidialog"
					@click="openChat(multidialog.dialogId)"
				/>
				<MultidialogItem
					v-for="multidialog in closedMultidialogs"
					:key="multidialog.chatId"
					:item="multidialog"
					@click="openChat(multidialog.dialogId)"
				/>
				<Loader v-if="isLoading" class="bx-im-sidebar-detail__loader-container" />
			</div>
		</div>
	`
	};

	const ILLUSTRATION_SIZE$1 = 120;

	// @vue/component
	const ScheduledEmptyState = {
		name: 'ScheduledEmptyState',
		components: {
			HeadlineXs: ui_system_typography_vue.HeadlineXs,
			TextXs: ui_system_typography_vue.TextXs,
			UiIllustration: ui_system_illustration_vue.Illustration
		},
		setup() {
			return {
				ILLUSTRATION_SIZE: ILLUSTRATION_SIZE$1,
				IllustrationName: ui_system_illustration_vue.IllustrationName
			};
		},
		methods: {
			loc(phraseCode) {
				return this.$Bitrix.Loc.getMessage(phraseCode);
			}
		},
		template: `
		<div class="bx-im-sidebar-scheduled-empty-state__container" data-testid="im-sidebar-scheduled-empty">
			<UiIllustration :name="IllustrationName.EMAIL_SCHEDULED" :size="ILLUSTRATION_SIZE" />
			<div class="bx-im-sidebar-scheduled-empty-state__text">
				<HeadlineXs align="center">
					{{ loc('IM_SIDEBAR_SCHEDULED_DETAIL_EMPTY_TITLE') }}
				</HeadlineXs>
				<TextXs align="center" className="bx-im-sidebar-scheduled-empty-state__description">
					{{ loc('IM_SIDEBAR_SCHEDULED_DETAIL_EMPTY_TEXT') }}
				</TextXs>
			</div>
		</div>
	`
	};

	const ILLUSTRATION_SIZE = 120;

	// @vue/component
	const ScheduledErrorState = {
		name: 'ScheduledErrorState',
		components: {
			HeadlineXs: ui_system_typography_vue.HeadlineXs,
			TextXs: ui_system_typography_vue.TextXs,
			UiButton: ui_vue3_components_button.Button,
			UiIllustration: ui_system_illustration_vue.Illustration
		},
		emits: ['retry'],
		setup() {
			return {
				AirButtonStyle: ui_vue3_components_button.AirButtonStyle,
				ButtonSize: ui_vue3_components_button.ButtonSize,
				ILLUSTRATION_SIZE,
				IllustrationName: ui_system_illustration_vue.IllustrationName
			};
		},
		methods: {
			loc(phraseCode) {
				return this.$Bitrix.Loc.getMessage(phraseCode);
			}
		},
		template: `
		<div
			class="bx-im-sidebar-scheduled-error-state__container"
			role="alert"
			data-testid="im-sidebar-scheduled-error"
		>
			<UiIllustration :name="IllustrationName.CONNECTION_ERROR" :size="ILLUSTRATION_SIZE" />
			<div class="bx-im-sidebar-scheduled-error-state__text">
				<HeadlineXs align="center">
					{{ loc('IM_SIDEBAR_SCHEDULED_DETAIL_ERROR_TITLE') }}
				</HeadlineXs>
				<TextXs align="center" className="bx-im-sidebar-scheduled-error-state__description">
					{{ loc('IM_SIDEBAR_SCHEDULED_DETAIL_ERROR_TEXT') }}
				</TextXs>
			</div>
			<div data-testid="im-sidebar-scheduled-retry-btn">
				<UiButton
					:text="loc('IM_SIDEBAR_SCHEDULED_DETAIL_ERROR_RETRY')"
					:size="ButtonSize.MEDIUM"
					:style="AirButtonStyle.OUTLINE"
					@click="$emit('retry')"
				/>
			</div>
		</div>
	`
	};

	class ScheduledItemMenu extends im_v2_lib_menu.BaseMenu {
		#actions;
		constructor(actions) {
			super();
			this.id = 'im-sidebar-scheduled-item-menu';
			this.#actions = actions;
		}
		getMenuItems() {
			return [this.getSendNowItem(), this.getRescheduleItem(), this.getCopyItem(), this.getDeleteItem()];
		}
		getSendNowItem() {
			return {
				id: 'im-sidebar-scheduled-item-menu-send-now',
				title: main_core.Loc.getMessage('IM_SIDEBAR_SCHEDULED_ITEM_MENU_SEND_NOW'),
				icon: ui_iconSet_api_core.Outline.SEND,
				onClick: () => this.#actions.sendNow()
			};
		}
		getRescheduleItem() {
			return {
				id: 'im-sidebar-scheduled-item-menu-reschedule',
				title: main_core.Loc.getMessage('IM_SIDEBAR_SCHEDULED_ITEM_MENU_RESCHEDULE'),
				icon: ui_iconSet_api_core.Outline.CALENDAR_EMPTY,
				onClick: () => this.#actions.reschedule()
			};
		}
		getCopyItem() {
			return {
				id: 'im-sidebar-scheduled-item-menu-copy',
				title: main_core.Loc.getMessage('IM_SIDEBAR_SCHEDULED_ITEM_MENU_COPY'),
				icon: ui_iconSet_api_core.Outline.COPY,
				onClick: () => this.#actions.copy()
			};
		}
		getDeleteItem() {
			return {
				id: 'im-sidebar-scheduled-item-menu-delete',
				title: main_core.Loc.getMessage('IM_SIDEBAR_SCHEDULED_ITEM_MENU_DELETE'),
				icon: ui_iconSet_api_core.Outline.TRASHCAN,
				design: ui_system_menu.MenuItemDesign.Alert,
				onClick: () => this.#actions.delete()
			};
		}
	}

	const MILLISECONDS_IN_SECOND = 1000;
	const MAX_TIMEOUT_MS = 2_147_483_647;
	const MENU_TRIGGER_SELECTOR = '.bx-im-sidebar-scheduled-item__menu-trigger';
	const inPortalTimezone = date => im_v2_lib_scheduledMessage.toPickerDate(date.getTime() / MILLISECONDS_IN_SECOND);
	const formatSendAt = sendAt => {
		return im_v2_lib_dateFormatter.DateFormatter.formatByTemplate(im_v2_lib_scheduledMessage.toPickerDate(sendAt), im_v2_lib_dateFormatter.DateTemplate.scheduledMessage, inPortalTimezone(new Date()));
	};
	const formatSendAtDay = sendAt => {
		return im_v2_lib_dateFormatter.DateFormatter.formatByTemplate(im_v2_lib_scheduledMessage.toPickerDate(sendAt), im_v2_lib_dateFormatter.DateTemplate.scheduledMessageDay, inPortalTimezone(new Date()));
	};
	const formatSendAtTime = sendAt => {
		return im_v2_lib_dateFormatter.DateFormatter.formatByCode(im_v2_lib_scheduledMessage.toPickerDate(sendAt), im_v2_lib_dateFormatter.DateCode.shortTimeFormat);
	};

	// @vue/component
	const ScheduledItem = {
		name: 'ScheduledItem',
		components: {
			ChatAvatar: im_v2_component_elements_avatar.ChatAvatar,
			ChatTitle: im_v2_component_elements_chatTitle.ChatTitle,
			ScheduledMessagePicker: im_v2_component_elements_scheduledMessagePicker.ScheduledMessagePicker,
			TextContent: im_v2_component_message_elements.TextContent
		},
		props: {
			scheduledMessage: {
				/** @type ImModelScheduledMessage */
				type: Object,
				required: true
			},
			scheduledMessageService: {
				type: Object,
				required: true
			}
		},
		data() {
			return {
				isPickerShown: false,
				isOperationRunning: false,
				hasReachedSendAt: false
			};
		},
		computed: {
			AvatarSize: () => im_v2_component_elements_avatar.AvatarSize,
			dialogId() {
				return this.$store.getters['chats/getByChatId'](this.scheduledMessage.chatId, true).dialogId;
			},
			authorDialogId() {
				return String(this.scheduledMessage.authorId);
			},
			containerTestId() {
				return `im-sidebar-scheduled-item-${this.scheduledMessage.id}`;
			},
			formattedText() {
				return im_v2_lib_parser.Parser.decodeText(this.scheduledMessage.message);
			},
			hasFailed() {
				return this.scheduledMessage.status === im_v2_const.ScheduledMessageStatus.failed;
			},
			isBeingSent() {
				return !this.hasFailed && this.hasReachedSendAt;
			},
			sendAtSeconds() {
				return this.scheduledMessage.sendAt.getTime() / MILLISECONDS_IN_SECOND;
			},
			sendAtDayText() {
				return formatSendAtDay(this.sendAtSeconds);
			},
			sendAtTimeText() {
				return formatSendAtTime(this.sendAtSeconds);
			},
			statusText() {
				if (this.hasFailed) {
					return this.loc('IM_SIDEBAR_SCHEDULED_ITEM_FAILED');
				}
				if (this.isBeingSent) {
					return this.loc('IM_SIDEBAR_SCHEDULED_ITEM_SENDING');
				}
				return this.loc('IM_SIDEBAR_SCHEDULED_ITEM_SEND_AT', {
					'#DAY#': this.sendAtDayText,
					'#TIME#': this.sendAtTimeText
				});
			}
		},
		watch: {
			scheduledMessage() {
				this.trackSendAt();
			}
		},
		created() {
			this.sendAtTimer = null;
			this.trackSendAt();
			this.menu = new ScheduledItemMenu({
				sendNow: this.onSendNow,
				reschedule: this.onReschedule,
				copy: this.onCopy,
				delete: this.onDelete
			});
			this.menu.subscribe(im_v2_lib_menu.BaseMenu.events.close, this.onMenuClose);
		},
		beforeUnmount() {
			clearTimeout(this.sendAtTimer);
			this.menu.destroy();
		},
		methods: {
			// the moment of the send arrives while the panel stays open: without a timer the card would keep
			// promising a future send until something else made it redraw
			trackSendAt() {
				clearTimeout(this.sendAtTimer);
				const msLeft = this.scheduledMessage.sendAt.getTime() - Date.now();
				this.hasReachedSendAt = msLeft <= 0;
				if (this.hasReachedSendAt) {
					return;
				}

				// a record a year away overflows the timer, so the wait is taken in stints
				this.sendAtTimer = setTimeout(this.trackSendAt, Math.min(msLeft, MAX_TIMEOUT_MS));
			},
			showMenu(target) {
				this.menu.openMenu(this.scheduledMessage, target);
				main_core.Event.bind(window, 'scroll', this.destroyMenu, true);
			},
			destroyMenu() {
				this.menu.destroy();
			},
			onMenuTriggerClick(event) {
				this.showMenu(event.currentTarget);
			},
			onTextClick(event) {
				if (!(event.target instanceof HTMLElement) || !event.target.closest('.bx-im-message-quote__toggle')) {
					return;
				}
				im_v2_lib_parser.Parser.executeClickEvent(event, {
					emitter: this.$Bitrix.eventEmitter
				});
			},
			onContextMenu(event) {
				this.showMenu({
					left: event.pageX,
					top: event.pageY
				});
			},
			onMenuClose() {
				main_core.Event.unbind(window, 'scroll', this.destroyMenu, true);
			},
			async onSendNow() {
				const {
					chatId,
					id
				} = this.scheduledMessage;
				const analytics = im_v2_lib_analytics.Analytics.getInstance().scheduledMessages;
				const neighbourTrigger = this.getNeighbourMenuTrigger();
				await this.runOperation(async () => {
					await this.scheduledMessageService.sendNow(chatId, id);
					neighbourTrigger?.focus();
					analytics.onSendNowComplete(this.dialogId);
					im_v2_lib_notifier.Notifier.scheduledMessage.onSendNowComplete();
				}, errorCode => analytics.onSendNowError(this.dialogId, errorCode));
			},
			onReschedule() {
				im_v2_lib_analytics.Analytics.getInstance().scheduledMessages.onClickChangeTime(this.dialogId);
				this.isPickerShown = true;
			},
			async onCopy() {
				im_v2_lib_analytics.Analytics.getInstance().scheduledMessages.onClickCopy(this.dialogId);
				await im_v2_lib_utils.Utils.text.copyToClipboard(im_v2_lib_parser.Parser.prepareCopy({
					text: this.scheduledMessage.message
				}));
				im_v2_lib_notifier.Notifier.onCopyTextComplete();
			},
			async onDelete() {
				const {
					chatId,
					id
				} = this.scheduledMessage;
				const neighbourTrigger = this.getNeighbourMenuTrigger();
				im_v2_lib_analytics.Analytics.getInstance().scheduledMessages.onClickDelete(this.dialogId);
				await this.runOperation(async () => {
					await this.scheduledMessageService.delete(chatId, id);
					neighbourTrigger?.focus();
					im_v2_lib_notifier.Notifier.scheduledMessage.onDeleteComplete();
				});
			},
			async onPickerSelect(sendAt) {
				const {
					chatId,
					id
				} = this.scheduledMessage;
				await this.runOperation(async () => {
					await this.scheduledMessageService.reschedule(chatId, id, sendAt);
					this.closePicker();
					im_v2_lib_notifier.Notifier.scheduledMessage.onRescheduleComplete(formatSendAt(sendAt));
				});
			},
			closePicker() {
				this.isPickerShown = false;
				this.$nextTick(() => this.$refs.menuTrigger?.focus());
			},
			getNeighbourMenuTrigger() {
				const card = this.$el;
				return card?.nextElementSibling?.querySelector(MENU_TRIGGER_SELECTOR) ?? card?.previousElementSibling?.querySelector(MENU_TRIGGER_SELECTOR) ?? card?.parentElement;
			},
			async runOperation(operation, reportFailure = () => {}) {
				if (this.isOperationRunning) {
					return;
				}
				this.isOperationRunning = true;
				try {
					await operation();
				} catch (error) {
					reportFailure(error.code);
					im_v2_lib_notifier.Notifier.scheduledMessage.onError(error.code);
				} finally {
					this.isOperationRunning = false;
				}
			},
			loc(phraseCode, replacements = {}) {
				return this.$Bitrix.Loc.getMessage(phraseCode, replacements);
			}
		},
		template: `
		<div
			class="bx-im-sidebar-scheduled-item__container"
			:class="{ '--failed': hasFailed }"
			:data-testid="containerTestId"
			@contextmenu.prevent="onContextMenu"
		>
			<div class="bx-im-sidebar-scheduled-item__status" data-testid="im-sidebar-scheduled-item-status">
				{{ statusText }}
			</div>
			<div class="bx-im-sidebar-scheduled-item__card">
				<div class="bx-im-sidebar-scheduled-item__header">
					<div class="bx-im-sidebar-scheduled-item__author">
						<ChatAvatar
							:avatarDialogId="authorDialogId"
							:size="AvatarSize.XS"
							class="bx-im-sidebar-scheduled-item__author-avatar"
						/>
						<ChatTitle
							:dialogId="authorDialogId"
							:showItsYou="false"
							class="bx-im-sidebar-scheduled-item__author-text"
						/>
					</div>
					<button
						ref="menuTrigger"
						type="button"
						tabindex="0"
						class="bx-im-sidebar-scheduled-item__menu-trigger bx-im-messenger__context-menu-icon --focus-visible"
						:aria-label="loc('IM_SIDEBAR_SCHEDULED_ITEM_MENU_ARIA')"
						:title="loc('IM_SIDEBAR_SCHEDULED_ITEM_MENU_ARIA')"
						data-testid="im-sidebar-scheduled-item-menu-trigger"
						@click.stop="onMenuTriggerClick"
					></button>
				</div>
				<TextContent :text="formattedText" @click="onTextClick" />
			</div>
			<ScheduledMessagePicker
				v-if="isPickerShown"
				:dialogId="dialogId"
				:initialSendAt="sendAtSeconds"
				:isSubmitting="isOperationRunning"
				@select="onPickerSelect"
				@close="closePicker"
			/>
		</div>
	`
	};

	// @vue/component
	const ScheduledList = {
		name: 'ScheduledList',
		components: {
			Loader: im_v2_component_elements_loader.Loader,
			ScheduledEmptyState,
			ScheduledErrorState,
			ScheduledItem
		},
		props: {
			chatId: {
				type: Number,
				required: true
			},
			scheduledMessageService: {
				type: Object,
				required: true
			},
			isLoading: {
				type: Boolean,
				default: false
			},
			hasError: {
				type: Boolean,
				default: false
			}
		},
		emits: ['retry'],
		data() {
			return {
				isLoadingNextPage: false
			};
		},
		computed: {
			scheduledMessages() {
				return this.$store.getters['scheduledMessages/get'](this.chatId);
			},
			isEmptyState() {
				return !this.isLoading && this.scheduledMessages.length === 0;
			}
		},
		methods: {
			needToLoadNextPage(event) {
				const {
					scrollTop,
					clientHeight,
					scrollHeight
				} = event.target;
				const isAtThreshold = scrollTop + clientHeight >= scrollHeight - clientHeight;
				return isAtThreshold && this.scheduledMessageService.hasNextPage(this.chatId);
			},
			async onScroll(event) {
				if (this.isLoadingNextPage || !this.needToLoadNextPage(event)) {
					return;
				}
				this.isLoadingNextPage = true;
				try {
					await this.scheduledMessageService.loadNextPage(this.chatId);
				} catch (error) {
					im_v2_lib_logger.Logger.error('ScheduledList: loading the next page failed', error);
				}
				this.isLoadingNextPage = false;
			}
		},
		template: `
		<div
			class="bx-im-sidebar-scheduled-detail__container bx-im-sidebar-detail__container"
			tabindex="-1"
			data-testid="im-sidebar-scheduled-list"
			@scroll="onScroll"
		>
			<ScheduledItem
				v-for="scheduledMessage in scheduledMessages"
				:key="scheduledMessage.id"
				:scheduledMessage="scheduledMessage"
				:scheduledMessageService="scheduledMessageService"
			/>
			<ScheduledErrorState v-if="hasError" @retry="$emit('retry')" />
			<ScheduledEmptyState v-else-if="isEmptyState" />
			<Loader
				v-if="isLoading || isLoadingNextPage"
				class="bx-im-sidebar-detail__loader-container"
				data-testid="im-sidebar-scheduled-loader"
			/>
		</div>
	`
	};

	// @vue/component
	const ScheduledPanel = {
		name: 'ScheduledPanel',
		components: {
			DetailHeader,
			ScheduledList
		},
		props: {
			dialogId: {
				type: String,
				required: true
			},
			secondLevel: {
				type: Boolean,
				default: false
			}
		},
		data() {
			return {
				isLoading: false,
				hasError: false
			};
		},
		computed: {
			dialog() {
				return this.$store.getters['chats/get'](this.dialogId, true);
			},
			chatId() {
				return this.dialog.chatId;
			}
		},
		watch: {
			dialogId() {
				if (this.isPanelShown) {
					this.close();
				}
			}
		},
		created() {
			this.isPanelShown = false;
			this.scheduledMessageService = new im_v2_provider_service_scheduledMessage.ScheduledMessageService();
		},
		activated() {
			this.isPanelShown = true;
			this.openSection();
			im_v2_lib_analytics.Analytics.getInstance().scheduledMessages.onOpenSection(this.dialogId);
			void this.loadFirstPage();
		},
		deactivated() {
			this.isPanelShown = false;
			this.closeSection();
		},
		beforeUnmount() {
			this.isPanelShown = false;
			this.closeSection();
		},
		methods: {
			openSection() {
				void this.$store.dispatch('scheduledMessages/openSection', {
					chatId: this.chatId
				});
			},
			closeSection() {
				void this.$store.dispatch('scheduledMessages/closeSection');
			},
			async loadFirstPage() {
				this.isLoading = true;
				this.hasError = false;
				try {
					await this.getScheduledMessageService().loadFirstPage(this.chatId);
				} catch (error) {
					im_v2_lib_logger.Logger.error('ScheduledPanel: loading the scheduled messages failed', error);
					this.hasError = true;
				}
				this.isLoading = false;
			},
			onBackClick() {
				this.close();
			},
			close() {
				this.getEmitter().emit(im_v2_const.EventType.sidebar.close, {
					panel: im_v2_const.SidebarDetailBlock.scheduled
				});
			},
			getScheduledMessageService() {
				return this.scheduledMessageService;
			},
			getEmitter() {
				return this.$Bitrix.eventEmitter;
			},
			loc(phraseCode) {
				return this.$Bitrix.Loc.getMessage(phraseCode);
			}
		},
		template: `
		<div class="bx-im-sidebar-scheduled-detail__scope" data-testid="im-sidebar-scheduled-panel">
			<DetailHeader
				:dialogId="dialogId"
				:title="loc('IM_SIDEBAR_SCHEDULED_DETAIL_TITLE')"
				:secondLevel="secondLevel"
				@back="onBackClick"
			/>
			<ScheduledList
				:chatId="chatId"
				:scheduledMessageService="getScheduledMessageService()"
				:isLoading="isLoading"
				:hasError="hasError"
				@retry="loadFirstPage"
			/>
		</div>
	`
	};

	const ICON_SIZE = 24;
	const COUNTER_FADE_DURATION = 200;

	// @vue/component
	const ThreadItem = {
		name: 'ThreadItem',
		components: {
			BIcon: ui_iconSet_api_vue.BIcon,
			FadeAnimation: im_v2_component_animation.FadeAnimation
		},
		props: {
			item: {
				/** @type ImModelSidebarThreadItem */
				type: Object,
				required: true
			}
		},
		setup() {
			return {
				Outline: ui_iconSet_api_vue.Outline,
				ICON_SIZE,
				COUNTER_FADE_DURATION
			};
		},
		computed: {
			thread() {
				return this.item;
			},
			rootMessage() {
				return this.$store.getters['messages/getById'](this.thread.parentMessageId);
			},
			authorName() {
				if (!this.rootMessage) {
					return '';
				}
				const author = this.$store.getters['users/get'](this.rootMessage.authorId, true);
				return author.name;
			},
			// The root post arrives in the popup block of the same response; while it is missing the cell
			// keeps its date and shows no preview instead of an empty quote.
			messageText() {
				if (!this.rootMessage) {
					return '';
				}
				return im_v2_lib_parser.Parser.purifyMessage(this.rootMessage);
			},
			formattedDate() {
				return im_v2_lib_dateFormatter.DateFormatter.formatByTemplate(this.thread.lastMessageDate, im_v2_lib_dateFormatter.DateTemplate.recent);
			},
			counter() {
				return this.$store.getters['counters/getCounterByChatId'](this.thread.chatId);
			},
			counterText() {
				return im_v2_lib_counter.CounterManager.formatCounter(this.counter);
			},
			hasUnread() {
				return this.counter > 0;
			},
			// The badge shows a capped number, the name of the cell spells out the real one
			unreadText() {
				return main_core.Loc.getMessagePlural('IM_SIDEBAR_THREAD_UNREAD_COUNT', this.counter, {
					'#COUNT#': String(this.counter)
				}) ?? '';
			}
		},
		// The cell opens the thread, so it is a button; the click listener of the list lands on it and
		// Enter and Space reach the same handler through it. The name is assembled from what the cell
		// already shows - author, the beginning of the post, the date and the unread badge.
		//
		// The order of the lines is the one of the mockup: the message the thread hangs on above, who
		// started it below. The last reply is not in the cell - the server sends the item without it.
		template: `
		<button type="button" class="bx-im-sidebar-thread-item__container" data-testid="im-sidebar-thread-item">
			<span class="bx-im-sidebar-thread-item__icon" :class="{ '--unread': hasUnread }">
				<BIcon :name="Outline.THREADS" :size="ICON_SIZE" />
			</span>
			<span class="bx-im-sidebar-thread-item__content">
				<span class="bx-im-sidebar-thread-item__title">{{ messageText }}</span>
				<span v-if="authorName" class="bx-im-sidebar-thread-item__preview">
					<span class="bx-im-sidebar-thread-item__author">{{ authorName }}</span>
				</span>
			</span>
			<span class="bx-im-sidebar-thread-item__meta">
				<span class="bx-im-sidebar-thread-item__date">{{ formattedDate }}</span>
				<FadeAnimation :duration="COUNTER_FADE_DURATION">
					<span
						v-if="hasUnread"
						class="bx-im-sidebar-thread-item__counter"
						data-testid="im-sidebar-thread-item-counter"
					>
						<span aria-hidden="true">{{ counterText }}</span>
						<span class="bx-im-sidebar__sr-only">{{ unreadText }}</span>
					</span>
				</FadeAnimation>
			</span>
		</button>
	`
	};

	const EMPTY_STATE_ILLUSTRATION_SIZE = 96;
	const ACTION_ICON_SIZE = 24;
	// How long the check mark of the success phase holds before the button settles into its disabled look
	const READ_ALL_SUCCESS_DURATION = 1200;
	const READ_ALL_FADE_DURATION = 200;
	const LIVE_REFRESH_DELAY = 300;

	// @vue/component
	const ThreadPanel = {
		name: 'SidebarThreadPanel',
		components: {
			BIcon: ui_iconSet_api_vue.BIcon,
			ChatButton: im_v2_component_elements_button.ChatButton,
			DetailEmptyState,
			DetailHeader,
			FadeAnimation: im_v2_component_animation.FadeAnimation,
			Loader: im_v2_component_elements_loader.Loader,
			Spinner: im_v2_component_elements_loader.Spinner,
			ThreadItem,
			UiIllustration: ui_system_illustration_vue.Illustration
		},
		props: {
			dialogId: {
				type: String,
				required: true
			},
			secondLevel: {
				type: Boolean,
				default: false
			}
		},
		data() {
			return {
				isLoading: false,
				hasLoadError: false,
				isReadingAll: false,
				readAllSucceeded: false
			};
		},
		setup() {
			return {
				ButtonColor: im_v2_component_elements_button.ButtonColor,
				ButtonSize: im_v2_component_elements_button.ButtonSize,
				IllustrationName: ui_system_illustration_vue.IllustrationName,
				Outline: ui_iconSet_api_vue.Outline,
				SidebarDetailBlock: im_v2_const.SidebarDetailBlock,
				SpinnerSize: im_v2_component_elements_loader.SpinnerSize,
				EMPTY_STATE_ILLUSTRATION_SIZE,
				ACTION_ICON_SIZE,
				READ_ALL_FADE_DURATION
			};
		},
		computed: {
			dialog() {
				return this.$store.getters['chats/get'](this.dialogId, true);
			},
			chatId() {
				return this.dialog.chatId;
			},
			threads() {
				return this.$store.getters['sidebar/threads/get'](this.chatId);
			},
			hasNextPage() {
				return this.$store.getters['sidebar/threads/hasNextPage'](this.chatId);
			},
			panelInited() {
				return this.$store.getters['sidebar/threads/isInited'](this.chatId);
			},
			hasUnreadThreads() {
				const threadChatIds = this.$store.getters['counters/getThreadChildrenIds'](this.chatId);
				return threadChatIds.some(chatId => {
					return this.$store.getters['counters/getCounterByChatId'](chatId) > 0 || this.$store.getters['counters/getUnreadStatus'](chatId);
				});
			},
			// AC-025: the empty state replaces the list, so it waits for the first page to land
			showEmptyState() {
				return this.panelInited && !this.hasLoadError && this.threads.length === 0;
			},
			// AC-027: no action over an empty list, and none to perform when nothing is unread
			showReadAll() {
				return this.threads.length > 0;
			},
			isReadAllDisabled() {
				return this.isReadingAll || !this.hasUnreadThreads;
			}
		},
		watch: {
			dialogId() {
				this.resetLiveRefreshState();
				this.service = new im_v2_provider_service_threadList.ThreadListService({
					dialogId: this.dialogId
				});
				void this.refresh();
			}
		},
		created() {
			this.service = new im_v2_provider_service_threadList.ThreadListService({
				dialogId: this.dialogId
			});
			this.unsubscribeStore = null;
			this.liveRefreshTimer = null;
			this.liveRefreshInProgress = false;
			this.liveRefreshPending = false;
			this.liveRefreshGeneration = 0;
			this.liveUpdatesActive = false;
		},
		// The panel is kept alive by the sidebar, so a re-entry runs no created(): every entry refreshes here
		// instead. Both mount and re-entry pass through, so the first page is requested exactly once.
		activated() {
			this.startLiveUpdates();
			void this.refresh();
		},
		deactivated() {
			this.stopLiveUpdates();
		},
		beforeUnmount() {
			this.stopLiveUpdates();
			clearTimeout(this.successTimeout);
		},
		methods: {
			async refresh() {
				this.hasLoadError = false;
				this.isReadingAll = false;
				this.stopSuccessPhase();
				await this.loadPage(() => this.service.reloadFirstPage());
			},
			async loadFirstPage() {
				if (this.panelInited || this.isLoading) {
					return;
				}
				await this.loadPage(() => this.service.loadFirstPage());
			},
			async loadNextPage() {
				await this.loadPage(() => this.service.loadNextPage());
			},
			async loadPage(request) {
				this.isLoading = true;
				this.hasLoadError = false;
				try {
					await request();
				} catch (error) {
					im_v2_lib_logger.Logger.warn('SidebarThreadPanel: thread list request error', error);
					this.hasLoadError = true;
				} finally {
					this.isLoading = false;
				}
			},
			startLiveUpdates() {
				if (this.liveUpdatesActive) {
					return;
				}
				this.liveUpdatesActive = true;
				this.liveRefreshGeneration++;
				this.unsubscribeStore = this.$store.subscribe(this.onStoreMutation);
			},
			stopLiveUpdates() {
				this.liveUpdatesActive = false;
				this.unsubscribeStore?.();
				this.unsubscribeStore = null;
				this.resetLiveRefreshState();
			},
			resetLiveRefreshState() {
				clearTimeout(this.liveRefreshTimer);
				this.liveRefreshTimer = null;
				this.liveRefreshPending = false;
				this.liveRefreshInProgress = false;
				this.liveRefreshGeneration++;
			},
			onStoreMutation(mutation) {
				if (this.isLiveUpdateMutation(mutation)) {
					this.scheduleLiveRefresh();
				}
			},
			isLiveUpdateMutation({
				type,
				payload
			}) {
				if (type === 'messages/comments/set') {
					const comments = Array.isArray(payload) ? payload : [payload];
					return comments.some(({
						chatId,
						messageId
					}) => {
						const rootMessage = this.$store.getters['messages/getById'](messageId);
						return this.isThreadChat(chatId) || rootMessage?.chatId === this.chatId;
					});
				}
				if (type === 'counters/setCounters') {
					return payload.some(({
						chatId
					}) => this.isThreadChat(chatId));
				}
				if (['counters/setCounter', 'counters/setUnreadStatus', 'counters/setMuteStatus'].includes(type)) {
					return this.isThreadChat(payload.chatId);
				}
				if (type === 'counters/delete') {
					return this.isThreadChat(payload);
				}
				return false;
			},
			isThreadChat(chatId) {
				const threadChat = this.$store.getters['chats/getByChatId'](chatId);
				const threadChatIds = this.$store.getters['counters/getThreadChildrenIds'](this.chatId);
				return threadChat?.parentChatId === this.chatId || threadChatIds.includes(chatId) || this.threads.some(thread => thread.chatId === chatId);
			},
			scheduleLiveRefresh() {
				if (!this.liveUpdatesActive) {
					return;
				}
				if (this.liveRefreshInProgress) {
					this.liveRefreshPending = true;
					return;
				}
				clearTimeout(this.liveRefreshTimer);
				this.liveRefreshTimer = setTimeout(() => {
					this.liveRefreshTimer = null;
					void this.refreshFromLiveUpdate();
				}, LIVE_REFRESH_DELAY);
			},
			async refreshFromLiveUpdate() {
				if (!this.liveUpdatesActive || this.liveRefreshInProgress) {
					this.liveRefreshPending = this.liveUpdatesActive;
					return;
				}
				const generation = this.liveRefreshGeneration;
				this.liveRefreshInProgress = true;
				try {
					await this.service.refreshLoadedPages();
				} catch (error) {
					if (generation === this.liveRefreshGeneration) {
						im_v2_lib_logger.Logger.warn('SidebarThreadPanel: live thread list refresh error', error);
					}
				} finally {
					if (generation === this.liveRefreshGeneration) {
						this.liveRefreshInProgress = false;
						if (this.liveRefreshPending) {
							this.liveRefreshPending = false;
							this.scheduleLiveRefresh();
						}
					}
				}
			},
			// Retry re-requests the page that failed: an inited panel means the first page did land, so
			// only a next page could have failed after it.
			async onRetryClick() {
				if (this.panelInited) {
					await this.loadNextPage();
					return;
				}
				await this.loadPage(() => this.service.loadFirstPage());
			},
			needToLoadNextPage(event) {
				const target = event.target;
				const isAtThreshold = target.scrollTop + target.clientHeight >= target.scrollHeight - target.clientHeight;
				return isAtThreshold && this.hasNextPage;
			},
			async onScroll(event) {
				if (this.isLoading || this.hasLoadError || !this.needToLoadNextPage(event)) {
					return;
				}
				await this.loadNextPage();
			},
			async onReadAllClick() {
				if (this.isReadAllDisabled) {
					return;
				}
				this.isReadingAll = true;
				try {
					await this.service.readAll();
					this.startSuccessPhase();
				} catch (error) {
					// The service has already rolled the counters back, so the indicators return by themselves
					im_v2_lib_logger.Logger.warn('SidebarThreadPanel: read all threads error', error);
					im_v2_lib_notifier.Notifier.onDefaultError();
				} finally {
					this.isReadingAll = false;
				}
			},
			// The counters are already at zero by the time the check mark appears, so the button is disabled
			// underneath it: dropping the mark cross-fades it into the dimmed glyph of that state.
			startSuccessPhase() {
				clearTimeout(this.successTimeout);
				this.readAllSucceeded = true;
				this.successTimeout = setTimeout(() => {
					this.readAllSucceeded = false;
				}, READ_ALL_SUCCESS_DURATION);
			},
			stopSuccessPhase() {
				clearTimeout(this.successTimeout);
				this.readAllSucceeded = false;
			},
			// AC-027a: the thread opens inside the sidebar, as the next panel of the same second level. Coming
			// back re-enters this panel, and the list is asked for again - reading the thread has just changed
			// the order the server keeps it in.
			onThreadClick(thread) {
				im_v2_lib_analytics.Analytics.getInstance().thread.onOpenFromThreadList();

				// the list stays underneath: it is where the chevron of the thread goes back to. Every other
				// way into a thread takes the sidebar over instead and closes it by the cross
				this.getEmitter().emit(im_v2_const.EventType.sidebar.open, {
					panel: im_v2_const.SidebarDetailBlock.threadDetail,
					dialogId: this.dialogId,
					entityId: String(thread.parentMessageId),
					overCurrentPanel: true
				});
			},
			onBackClick() {
				this.getEmitter().emit(im_v2_const.EventType.sidebar.close, {
					panel: im_v2_const.SidebarDetailBlock.thread
				});
			},
			getEmitter() {
				return this.$Bitrix.eventEmitter;
			},
			loc(phraseCode) {
				return this.$Bitrix.Loc.getMessage(phraseCode);
			}
		},
		template: `
		<div class="bx-im-sidebar-thread-detail__scope" data-testid="im-sidebar-thread-panel">
			<DetailHeader
				:dialogId="dialogId"
				:title="loc('IM_SIDEBAR_THREAD_LIST_DETAIL_TITLE')"
				:secondLevel="secondLevel"
				@back="onBackClick"
			>
				<template #action>
					<button
						v-if="showReadAll"
						class="bx-im-sidebar-thread-detail__read-all"
						:class="{ '--disabled': isReadAllDisabled }"
						:title="loc('IM_SIDEBAR_THREAD_LIST_READ_ALL')"
						:disabled="isReadAllDisabled"
						data-testid="im-sidebar-thread-read-all-btn"
						@click="onReadAllClick"
					>
						<FadeAnimation :duration="READ_ALL_FADE_DURATION">
							<Spinner
								v-if="isReadingAll"
								class="bx-im-sidebar-thread-detail__read-all-face"
								:size="SpinnerSize.XS"
							/>
							<BIcon
								v-else-if="readAllSucceeded"
								class="bx-im-sidebar-thread-detail__read-all-face --success"
								:name="Outline.CHECK_L"
								:size="ACTION_ICON_SIZE"
							/>
							<BIcon
								v-else
								class="bx-im-sidebar-thread-detail__read-all-face"
								:name="Outline.CHATS_WITH_CHECK"
								:size="ACTION_ICON_SIZE"
							/>
						</FadeAnimation>
					</button>
				</template>
			</DetailHeader>
			<div class="bx-im-sidebar-detail__container bx-im-sidebar-thread-detail__container" @scroll="onScroll">
				<ThreadItem
					v-for="thread in threads"
					:key="thread.chatId"
					:item="thread"
					@click="onThreadClick(thread)"
				/>
				<div
					v-if="showEmptyState"
					class="bx-im-sidebar-thread-detail__empty-state"
					data-testid="im-sidebar-thread-empty-state"
				>
					<UiIllustration :name="IllustrationName.SEARCH" :size="EMPTY_STATE_ILLUSTRATION_SIZE" />
					<div class="bx-im-sidebar-thread-detail__empty-text-group">
						<div class="bx-im-sidebar-thread-detail__empty-title">
							{{ loc('IM_SIDEBAR_THREAD_LIST_EMPTY_TITLE') }}
						</div>
						<div class="bx-im-sidebar-thread-detail__empty-text">
							{{ loc('IM_SIDEBAR_THREAD_LIST_EMPTY_TEXT') }}
						</div>
					</div>
				</div>
				<Loader v-if="isLoading" class="bx-im-sidebar-detail__loader-container" />
				<div
					v-else-if="hasLoadError"
					class="bx-im-sidebar-thread-detail__error"
					data-testid="im-sidebar-thread-error"
					role="alert"
				>
					<DetailEmptyState
						:title="loc('IM_SIDEBAR_THREAD_LIST_LOAD_ERROR')"
						:iconType="SidebarDetailBlock.messageSearch"
					/>
					<ChatButton
						:text="loc('IM_SIDEBAR_THREAD_LIST_LOAD_ERROR_RETRY')"
						:size="ButtonSize.M"
						:color="ButtonColor.PrimaryBorder"
						:isRounded="true"
						:isUppercase="false"
						data-testid="im-sidebar-thread-retry-btn"
						@click="onRetryClick"
					/>
				</div>
			</div>
		</div>
	`
	};

	// The rows repeat the layout of the feed of a thread: an avatar, the gap to the bubble and the share
	// of the remaining width the bubble takes. `startsGroup` marks the first row of a group of one author -
	// only there is the avatar visible, the rest keep its place empty, exactly as the feed does.
	const ROWS = [{
		width: 1,
		height: 44,
		startsGroup: true
	}, {
		width: 0.62,
		height: 30,
		startsGroup: false
	}, {
		width: 0.84,
		height: 58,
		startsGroup: true
	}, {
		width: 0.5,
		height: 30,
		startsGroup: true
	}, {
		width: 0.94,
		height: 44,
		startsGroup: false
	}, {
		width: 0.7,
		height: 30,
		startsGroup: false
	}];

	// @vue/component
	const ThreadSkeleton = {
		name: 'ThreadSkeleton',
		setup() {
			return {
				rows: ROWS
			};
		},
		// The wait is shown by the feed itself: the placeholders stand where the replies will. It is a
		// picture of loading and no message, so a screen reader is not given it - the panel speaks instead.
		template: `
		<div class="bx-im-sidebar-thread-skeleton__container" aria-hidden="true">
			<div
				v-for="(row, index) in rows"
				:key="index"
				class="bx-im-sidebar-thread-skeleton__row"
				:style="{ '--im-sidebar-thread-skeleton__index': index }"
			>
				<div
					class="bx-im-sidebar-thread-skeleton__avatar"
					:class="{ '--hidden': !row.startsGroup }"
				></div>
				<div
					class="bx-im-sidebar-thread-skeleton__bubble"
					:style="{
						'--im-sidebar-thread-skeleton__width': row.width,
						height: row.height + 'px',
					}"
				></div>
			</div>
			<div class="bx-im-sidebar-thread-skeleton__gleam"></div>
		</div>
	`
	};

	/**
	 * The one surface of a thread. It is a panel of the sidebar of the parent chat and it has two widths:
	 * the ordinary one of the sidebar, and the whole content area of the chat, which it takes by pushing
	 * the feed of the parent shut. Both are the same mounted panel - the chat of the thread is loaded once
	 * and lives on across the change of width.
	 */
	// @vue/component
	const ThreadDetailPanel = {
		name: 'SidebarThreadDetailPanel',
		components: {
			ChatButton: im_v2_component_elements_button.ChatButton,
			ChatTextarea: im_v2_component_textarea.ChatTextarea,
			DetailEmptyState,
			ThreadSkeleton,
			ThreadDialog: im_v2_component_content_thread.ThreadDialog,
			ThreadDisabledPanel: im_v2_component_content_thread.ThreadDisabledPanel,
			ThreadHeader: im_v2_component_content_thread.ThreadHeader,
			ThreadSubscribePanel: im_v2_component_content_thread.ThreadSubscribePanel
		},
		inject: {
			bulkActionsPanel: {
				from: 'im.v2.chat.bulkActionsPanel',
				default: null
			}
		},
		props: {
			dialogId: {
				type: String,
				required: true
			},
			entityId: {
				type: String,
				default: ''
			},
			secondLevel: {
				type: Boolean,
				default: false
			}
		},
		setup() {
			return {
				ButtonColor: im_v2_component_elements_button.ButtonColor,
				ButtonSize: im_v2_component_elements_button.ButtonSize,
				SidebarDetailBlock: im_v2_const.SidebarDetailBlock
			};
		},
		data() {
			return {
				isLoading: false,
				hasLoadError: false,
				// the panel of every mounted chat needs a heading id of its own to be named by
				titleId: `bx-im-sidebar-thread-detail-title-${main_core.Text.getRandom()}`,
				// a request to close that comes from the store is answered only while the panel is on screen:
				// the store is cleared by the panel itself on the way out, and that must not be read as one
				isOnScreen: false
			};
		},
		computed: {
			// The root post is the only identifier the panel needs: the chat of the thread is discovered
			// from the plate the load fills in, exactly as the docked panel of phase 1 does it.
			postId() {
				return Number.parseInt(this.entityId, 10) || 0;
			},
			commentInfo() {
				return this.$store.getters['messages/comments/getByMessageId'](this.postId);
			},
			threadChat() {
				return this.$store.getters['chats/getByChatId'](this.commentInfo.chatId);
			},
			threadDialogId() {
				return this.threadChat?.dialogId ?? '';
			},
			isReady() {
				return !this.isLoading && !this.hasLoadError && this.threadDialogId !== '';
			},
			/**
			 * The width of the panel, kept where both the sidebar and the layout of the chat can read it:
			 * the feed of the parent has to give its column away for the wide state.
			 */
			isExpanded() {
				return this.$store.getters['messages/comments/isThreadPanelExpandedForParent'](this.dialogId);
			},
			isThreadPanelOpened() {
				return this.$store.getters['messages/comments/isThreadPanelOpened'];
			},
			canSend() {
				if (!this.threadChat?.isTextareaEnabled) {
					return false;
				}

				// AC-045: the rules of the discussion live on the parent, and the reply field must go away
				// with them - the send filter of the server answers THREADS_DISABLED otherwise
				if (!im_v2_lib_channel.ThreadManager.canPostInThread(this.dialogId)) {
					return false;
				}
				return im_v2_lib_permission.PermissionManager.getInstance().canPerformActionByRole(im_v2_const.ActionByRole.send, this.threadDialogId);
			},
			isGuest() {
				return this.threadChat?.role === im_v2_const.UserRole.guest;
			},
			// ERR-002: the thread stays open for reading after the owner turns threads off, and the reason
			// the reply field is gone takes its place. Asked of the parent, which keeps the switch.
			areThreadsTurnedOff() {
				return im_v2_lib_channel.ThreadManager.areThreadsTurnedOff(this.dialogId);
			},
			isBulkActionsMode() {
				return this.threadDialogId !== '' && this.$store.getters['messages/select/isBulkActionsModeActive'](this.threadDialogId);
			},
			/**
			 * The thread is a continuation of the parent feed, so its replies lie on the same ground: the
			 * background of the parent chat, asked for exactly the way that feed asks for it in
			 * BaseChatContent.
			 *
			 * The ground runs under the whole panel and not only under the replies: the mockup draws the
			 * reply card floating on the wallpaper, and with the white of the sidebar behind it the white
			 * card had nothing to read against. The style therefore sits on the root, and the header paints
			 * its own white over it (`thread-detail-panel.css`).
			 */
			feedBackgroundStyle() {
				return im_v2_lib_theme.ThemeManager.getCurrentBackgroundStyle(this.dialogId);
			}
		},
		watch: {
			postId() {
				this.registerOpenedThread();
				void this.loadThread();
			},
			// the thread is also taken away from outside - Escape, a deleted root post, a change of layout -
			// and all of them speak through the store
			isThreadPanelOpened(opened) {
				if (opened || !this.isOnScreen) {
					return;
				}
				this.closePanel();
			}
		},
		created() {
			this.chatService = new im_v2_provider_service_chat.ChatService();
			void this.loadThread();
		},
		mounted() {
			this.isOnScreen = true;
			this.registerOpenedThread();
		},
		// the panel of the sidebar is kept alive when another one takes its place, so the two hooks below
		// are the ones that fire on the way back and on the way out of the cache
		activated() {
			this.isOnScreen = true;
			this.registerOpenedThread();
		},
		deactivated() {
			this.releasePanel();
		},
		beforeUnmount() {
			this.releasePanel({
				leavingTheDom: true
			});
		},
		methods: {
			async loadThread() {
				if (this.postId === 0) {
					return;
				}
				this.hasLoadError = false;
				// the panel is mounted once and outlives every change of its width, so a chat already loaded
				// is loaded for good - only a thread this panel has not shown yet needs a page of messages
				if (this.threadChat?.inited) {
					return;
				}
				this.isLoading = true;
				try {
					await this.chatService.loadComments(this.postId);
				} catch (error) {
					im_v2_lib_logger.Logger.warn('SidebarThreadDetailPanel: thread load failed', this.postId, error);
					this.hasLoadError = true;
				} finally {
					this.isLoading = false;
				}
			},
			/**
			 * The open thread is written to the store because things outside the sidebar have to know about
			 * it: Escape closes it, a deleted root post takes it away, and the layout of the chat gives its
			 * column to the wide state.
			 */
			registerOpenedThread() {
				if (this.postId === 0) {
					return;
				}
				const store = this.$store;
				const alreadyRegistered = store.getters['messages/comments/isThreadPanelOpenedForParent'](this.dialogId) && store.getters['messages/comments/getOpenedThreadPostId'] === this.postId;
				if (alreadyRegistered) {
					return;
				}
				void store.dispatch('messages/comments/setThreadPanelOpened', {
					parentDialogId: this.dialogId,
					postId: this.postId
				});
			},
			releasePanel(options = {}) {
				this.isOnScreen = false;
				this.releaseFocus(options);
				void this.$store.dispatch('messages/comments/setThreadPanelClosed');
			},
			/**
			 * The header of the second level offers a chevron and the one of the top level a cross, and
			 * both of them come here. A thread reached through the list of threads goes back to that list;
			 * one opened straight from a message plate is the whole sidebar and closes it.
			 */
			onBackClick() {
				if (!this.secondLevel) {
					this.closePanel();
					return;
				}
				this.getEmitter().emit(im_v2_const.EventType.sidebar.open, {
					panel: im_v2_const.SidebarDetailBlock.thread,
					dialogId: this.dialogId
				});
			},
			closePanel() {
				this.getEmitter().emit(im_v2_const.EventType.sidebar.close, {
					panel: im_v2_const.SidebarDetailBlock.threadDetail
				});
			},
			// the same panel at another width: nothing is mounted or unmounted, the feed of the parent
			// gives its column away and takes it back
			onToggleExpand() {
				const expanded = !this.isExpanded;

				// the parent chat is what the label is asked of: the button is on screen before the chat of
				// the thread is loaded, and both chats resolve to the same category
				const threadAnalytics = im_v2_lib_analytics.Analytics.getInstance().thread;
				if (expanded) {
					threadAnalytics.onExpandPanel(this.dialogId);
				} else {
					threadAnalytics.onCollapsePanel(this.dialogId);
				}
				void this.$store.dispatch('messages/comments/setThreadPanelExpanded', expanded);
			},
			/**
			 * The panel goes away while the focus may still be inside it - the reply field, an action of the
			 * header - and a focus dropped on <body> is lost for the keyboard. The chat the thread belongs to
			 * is the only honest place left, and a nameless container says nothing on its own.
			 *
			 * A panel that leaves the DOM takes its own container with it: that container carries the leave
			 * transition, and a focus handed to it lands on <body> once the ride is over. The area of the
			 * chat outlives the ride and is the target there. A panel that only goes into the cache leaves
			 * its container standing, and the focus is kept as close to the panel taking its place as it can.
			 */
			releaseFocus({
				leavingTheDom = false
			} = {}) {
				const panel = this.$el;
				if (!panel?.contains?.(document.activeElement)) {
					return;
				}
				const target = leavingTheDom ? panel.closest?.('.bx-im-content-chat__container') : panel.parentElement;
				if (target) {
					ui_a11y.FocusNavigator.focusContainer(target, {
						preventScroll: true
					});
				}
				ui_a11y.LiveAnnouncer.announce(this.loc('IM_CONTENT_THREAD_CLOSED_ANNOUNCEMENT'));
			},
			getEmitter() {
				return this.$Bitrix.eventEmitter;
			},
			loc(phraseCode) {
				return this.$Bitrix.Loc.getMessage(phraseCode);
			}
		},
		template: `
		<div
			class="bx-im-sidebar-thread-detail__scope"
			:style="feedBackgroundStyle"
			role="region"
			:aria-labelledby="titleId"
			data-testid="im-sidebar-thread-detail-panel"
		>
			<ThreadHeader
				:parentDialogId="dialogId"
				:dialogId="threadDialogId"
				:postId="postId"
				:titleId="titleId"
				:secondLevel="secondLevel"
				:isExpanded="isExpanded"
				@back="onBackClick"
				@toggleExpand="onToggleExpand"
			/>
			<div class="bx-im-sidebar-thread-detail__body">
				<ThreadSkeleton v-if="isLoading" />
				<div
					v-else-if="hasLoadError"
					class="bx-im-sidebar-thread-detail__error"
					data-testid="im-sidebar-thread-detail-error"
					role="alert"
				>
					<DetailEmptyState
						:title="loc('IM_SIDEBAR_THREAD_DETAIL_LOAD_ERROR')"
						:iconType="SidebarDetailBlock.messageSearch"
					/>
					<ChatButton
						:text="loc('IM_SIDEBAR_THREAD_DETAIL_LOAD_ERROR_RETRY')"
						:size="ButtonSize.M"
						:color="ButtonColor.PrimaryBorder"
						:isRounded="true"
						:isUppercase="false"
						data-testid="im-sidebar-thread-detail-retry-btn"
						@click="loadThread"
					/>
				</div>
				<ThreadDialog
					v-else-if="isReady"
					:key="threadDialogId"
					:dialogId="threadDialogId"
					:postId="postId"
				/>
			</div>
			<!-- While the feed loads the reply field already stands in its place, as a placeholder of the
				 same height and seating: otherwise the card would appear only after the load and
				 everything would shift at once. -->
			<div v-if="isLoading" class="bx-im-sidebar-thread-detail__textarea" aria-hidden="true">
				<div class="bx-im-sidebar-thread-detail__textarea-placeholder"></div>
			</div>
			<template v-if="isReady">
				<component
					v-if="bulkActionsPanel && isBulkActionsMode"
					:is="bulkActionsPanel"
					:key="threadDialogId"
					:dialogId="threadDialogId"
					class="bx-im-sidebar-thread-detail__bulk-actions-panel"
					compactMode
				/>
				<div
					v-else-if="canSend"
					class="bx-im-sidebar-thread-detail__textarea"
					data-testid="im-sidebar-thread-detail-textarea"
				>
					<!-- The same set of buttons as in an ordinary chat: the market icon is not turned off. -->
					<ChatTextarea
						:key="threadDialogId"
						:dialogId="threadDialogId"
						:placeholder="loc('IM_SIDEBAR_THREAD_DETAIL_TEXTAREA_PLACEHOLDER')"
						:withKeyboardNavigation="true"
					/>
				</div>
				<!-- Ahead of the guest branch on purpose: with threads turned off, joining the discussion
					 would no longer give the guest a reply field. -->
				<ThreadDisabledPanel v-else-if="areThreadsTurnedOff" />
				<ThreadSubscribePanel v-else-if="isGuest" :dialogId="threadDialogId" />
			</template>
		</div>
	`
	};

	// @vue/component
	const SidebarPanel = {
		name: 'SidebarPanel',
		components: {
			MainPanel,
			ChatsWithUserPanel,
			MembersPanel,
			FavoritePanel,
			LinkPanel,
			FilePanel,
			TaskPanel,
			MeetingPanel,
			MarketPanel,
			MessageSearchPanel,
			FileUnsortedPanel,
			MultidialogPanel,
			ScheduledPanel,
			ThreadPanel,
			ThreadDetailPanel
		},
		props: {
			dialogId: {
				type: String,
				required: true
			},
			panel: {
				type: String,
				required: true
			},
			secondLevel: {
				type: Boolean,
				default: false
			},
			entityId: {
				type: String,
				default: ''
			},
			/**
			 * The transition between two panels of one slot. A slot keeps its own element across the change
			 * of panel - only the component inside it is swapped - so the transition of the slot itself says
			 * nothing about that change, and without one here the panel that leaves is gone in the very frame
			 * the next one appears. Named by the sidebar, which is the one that knows which change deserves
			 * movement; empty means the swap is instant, as it was.
			 */
			innerTransition: {
				type: String,
				default: ''
			}
		},
		computed: {
			panelComponentName() {
				return `${main_core.Text.capitalize(this.panel)}Panel`;
			},
			/**
			 * The panel of a thread is the one laid out of the flow: it travels over the feed to take the
			 * width of the whole content area. The rest of the panels keep their column, and the modifier is
			 * what separates them - without it the layout of the thread reached the panel underneath it, and
			 * that panel jerked sideways when the thread left.
			 */
			isThreadDetail() {
				return this.panel === im_v2_const.SidebarDetailBlock.threadDetail;
			},
			/**
			 * A swap with no transition named still goes through one: with an empty name the classes match
			 * no rule, the panel that leaves waits a frame for a duration nobody gave it, and the cache is
			 * deactivated over that wait. Turned off, the transition removes the leaving panel at once. The
			 * element itself stays mounted across the change - a slot that appears and disappears would take
			 * the cache of the panels down with it, and the arriving panel would then never animate.
			 */
			hasInnerTransition() {
				return this.innerTransition.length > 0;
			}
		},
		template: `
		<div class="bx-im-sidebar-panel__container" :class="{'--second-level': secondLevel, '--thread': isThreadDetail}">
			<Transition :name="innerTransition" :css="hasInnerTransition">
				<KeepAlive>
					<component
						:is="panelComponentName"
						:dialogId="dialogId"
						:entityId="entityId"
						:secondLevel="secondLevel"
						class="bx-im-sidebar-panel__component"
					/>
				</KeepAlive>
			</Transition>
		</div>
	`
	};

	const LocalStorageKeyByChatType = {
		[im_v2_const.ChatType.taskComments]: im_v2_const.LocalStorageKey.taskCommentsSidebarOpened,
		default: im_v2_const.LocalStorageKey.sidebarOpened
	};

	// @vue/component
	const ChatSidebar = {
		name: 'ChatSidebar',
		components: {
			SidebarPanel
		},
		props: {
			originDialogId: {
				type: String,
				required: true
			},
			isActive: {
				type: Boolean,
				default: true
			}
		},
		emits: ['changePanel'],
		data() {
			return {
				needTopLevelTransition: true,
				needSecondLevelTransition: true,
				threadOpensColumn: false,
				secondLevelInnerTransition: '',
				threadLeaveHeld: false,
				threadLeaveHeldWide: false,
				topLevelPanelType: '',
				topLevelPanelDialogId: '',
				topLevelPanelEntityId: '',
				topLevelPanelStandalone: false,
				secondLevelPanelType: '',
				secondLevelPanelDialogId: '',
				secondLevelPanelEntityId: '',
				secondLevelPanelStandalone: false
			};
		},
		computed: {
			SidebarDetailBlock: () => im_v2_const.SidebarDetailBlock,
			dialog() {
				return this.$store.getters['chats/get'](this.originDialogId, true);
			},
			sidebarOpenedStorageKey() {
				return LocalStorageKeyByChatType[this.dialog.type] ?? LocalStorageKeyByChatType.default;
			},
			topLevelTransitionName() {
				return this.needTopLevelTransition ? 'top-level-panel' : '';
			},
			secondLevelTransitionName() {
				return this.needSecondLevelTransition ? 'second-level-panel' : '';
			},
			canShowTopPanel() {
				const membersPanel = this.topLevelPanelType === im_v2_const.SidebarDetailBlock.members;
				const personalChat = !this.originDialogId.startsWith(im_v2_const.DialogIdChatPrefix);
				if (membersPanel && personalChat) {
					return false;
				}
				const messageSearchPanel = this.topLevelPanelType === im_v2_const.SidebarDetailBlock.messageSearch;
				return !messageSearchPanel;
			},
			sidebarOpened() {
				return this.topLevelPanelType || this.secondLevelPanelType;
			},
			isMessageSearchOpened() {
				return this.topLevelPanelType === im_v2_const.SidebarDetailBlock.messageSearch || this.secondLevelPanelType === im_v2_const.SidebarDetailBlock.messageSearch;
			},
			// the panel the user is actually looking at: the second level covers the first one whole
			topmostPanelType() {
				return this.secondLevelPanelType || this.topLevelPanelType;
			},
			/**
			 * The panel of a thread has a second width - the whole content area of the chat - and it takes it
			 * by travelling over the feed, not by widening its own column: the row of the chat stays as it
			 * is, so no message of the feed is rewrapped while the width changes. The panel says so through
			 * the store, because the layout of the chat marks its row by the same state.
			 */
			threadExpanded() {
				return this.$store.getters['messages/comments/isThreadPanelExpandedForParent'](this.originDialogId);
			},
			/**
			 * Whether the panel on top is the panel of a thread. Only that panel travels over the feed, and
			 * it is laid out for the trip from the moment it opens - both widths of it are positions of one
			 * box, so the way between them is a transition and not a remount.
			 */
			threadPanelShown() {
				return this.topmostPanelType === im_v2_const.SidebarDetailBlock.threadDetail;
			},
			// the panel of a thread is on its way out of a sidebar that closes with it; a panel that arrives
			// before the ride is over takes the column, and the hold ends with it
			threadPanelLeaving() {
				return this.threadLeaveHeld && !this.sidebarOpened;
			},
			// the layout of the trip belongs both to the thread on top and to the thread riding out
			threadPanelLaidOut() {
				return this.threadPanelShown || this.threadPanelLeaving;
			},
			threadPanelWide() {
				return this.threadExpanded || this.threadPanelLeaving && this.threadLeaveHeldWide;
			},
			/**
			 * A thread that came into an empty sidebar brings the column with it: the column unfolds with its
			 * arrival, so the seam of the sidebar has to travel with the panel instead of waiting for it at
			 * the edge (`css/sidebar.css`). Over a panel already standing the seam belongs to that panel and
			 * stays where it is. The ride out counts as the same case - the column leaves with the thread.
			 */
			threadOwnsColumn() {
				return this.topLevelPanelType === im_v2_const.SidebarDetailBlock.threadDetail || this.threadPanelLeaving;
			}
		},
		watch: {
			originDialogId(newValue, oldValue) {
				const chatSwitched = Boolean(newValue && oldValue);
				if (chatSwitched) {
					this.needTopLevelTransition = false;
				}

				// the panel of the second level is bound to the chat it was opened from, and it goes before
				// the thread below: a thread leaving the top level would otherwise leave it standing alone,
				// with the data of the chat that is gone and nothing under it to go back to
				const isSecondLevelPanelOpened = this.secondLevelPanelType.length > 0;
				if (isSecondLevelPanelOpened && !this.secondLevelPanelStandalone) {
					this.closeSecondLevelPanel();
				}

				// A thread hangs on a message of its own chat and cannot travel to another one. The second
				// level above closes for the same reason; a thread on the top level is closed here because
				// the panels of the top level otherwise follow the chat.
				if (chatSwitched && this.topLevelPanelType === im_v2_const.SidebarDetailBlock.threadDetail) {
					this.closeTopPanel();
					return;
				}
				if (!this.topLevelPanelStandalone) {
					this.updateTopPanelOriginDialogId(newValue);
				}
				if (!this.canShowTopPanel) {
					this.closeTopPanel();
				}
			},
			topLevelPanelType(newValue, oldValue) {
				this.needTopLevelTransition = oldValue.length === 0 || newValue.length === 0;
				this.updateSidebarOpenedState(newValue, oldValue);
				this.updateThreadColumnOpening(newValue, oldValue);
			},
			secondLevelPanelType(newValue, oldValue) {
				this.needSecondLevelTransition = !(newValue && oldValue);
				this.updateSecondLevelInnerTransition(newValue, oldValue);
			},
			// no panel but the one of a thread has a second width, so a thread that stops being the panel
			// on top gives the extra column back to the feed before anything is drawn over it
			topmostPanelType(newValue) {
				if (newValue === im_v2_const.SidebarDetailBlock.threadDetail || !this.threadExpanded) {
					return;
				}
				void this.$store.dispatch('messages/comments/setThreadPanelExpanded', false);
			}
		},
		created() {
			im_v2_lib_logger.Logger.warn('ChatSidebar: created');
			this.restoreOpenState();
		},
		mounted() {
			this.getEmitter().subscribe(im_v2_const.EventType.sidebar.open, this.onSidebarOpen);
			this.getEmitter().subscribe(im_v2_const.EventType.sidebar.close, this.onSidebarClose);
			this.getEmitter().subscribe(im_v2_const.EventType.sidebar.openDateNavigation, this.onDateNavigationRequest);
		},
		beforeUnmount() {
			clearTimeout(this.threadColumnOpenTimeout);
			clearTimeout(this.threadLeaveTimeout);
			this.getEmitter().unsubscribe(im_v2_const.EventType.sidebar.open, this.onSidebarOpen);
			this.getEmitter().unsubscribe(im_v2_const.EventType.sidebar.close, this.onSidebarClose);
			this.getEmitter().unsubscribe(im_v2_const.EventType.sidebar.openDateNavigation, this.onDateNavigationRequest);
		},
		methods: {
			onSidebarOpen(event) {
				if (!this.isActive) {
					return;
				}
				const {
					panel = '',
					standalone = false,
					dialogId,
					entityId = '',
					overCurrentPanel = false
				} = event.getData();

				// The entity is part of the address of a panel: the panels of the threads all share a type
				// and differ by the post they show, so a request naming another one switches the panel
				// instead of closing it.
				const needToCloseSecondLevelPanel = !standalone && panel && this.secondLevelPanelType === panel && this.secondLevelPanelEntityId === entityId;
				if (needToCloseSecondLevelPanel) {
					this.closeSecondLevelPanel();
					return;
				}

				// A thread opened from a message, from the menu of one or by a link is the sidebar itself: it
				// takes the column whatever stood there, and the cross of its header closes the sidebar with
				// it. Only the list of threads opens a thread over a panel that stays underneath - that panel
				// is where the chevron of such a thread goes back to - and only the list asks for it.
				const threadTakesSidebar = panel === im_v2_const.SidebarDetailBlock.threadDetail && !overCurrentPanel;
				if (threadTakesSidebar) {
					// the panel of the second level belongs to the sidebar being replaced: left standing it
					// would cover the thread that has just arrived
					if (this.secondLevelPanelType) {
						this.closeSecondLevelPanel();
					}
					this.openTopPanel(panel, dialogId, standalone, entityId);
					return;
				}
				const needToOpenSecondLevelPanel = this.topLevelPanelType && this.topLevelPanelType !== panel;
				if (needToOpenSecondLevelPanel) {
					this.openSecondLevelPanel(panel, dialogId, standalone, entityId);
				} else {
					this.openTopPanel(panel, dialogId, standalone, entityId);
				}
			},
			onSidebarClose(event) {
				if (!this.isActive) {
					return;
				}
				const {
					panel = ''
				} = event.getData();
				this.needTopLevelTransition = true;
				const needToCloseSecondLevelPanel = panel && this.secondLevelPanelType === panel;
				if (needToCloseSecondLevelPanel) {
					this.closeSecondLevelPanel();
				} else {
					this.holdThreadLeave();
					this.closeSecondLevelPanel();
					this.closeTopPanel();
				}
			},
			// A path of its own instead of the usual request to open a panel: that request closes a search
			// already standing on the second level, and this entry never closes anything.
			async onDateNavigationRequest(event) {
				if (!this.isActive) {
					return;
				}
				const {
					dialogId,
					date
				} = event.getData();
				if (this.isMessageSearchOpened) {
					this.openDateNavigationCalendar(dialogId, date);
					return;
				}
				if (this.topLevelPanelType) {
					this.openSecondLevelPanel(im_v2_const.SidebarDetailBlock.messageSearch, dialogId);
				} else {
					this.openTopPanel(im_v2_const.SidebarDetailBlock.messageSearch, dialogId);
				}
				await this.$nextTick();
				this.openDateNavigationCalendar(dialogId, date);
			},
			openDateNavigationCalendar(dialogId, date) {
				this.getEmitter().emit(im_v2_const.EventType.sidebar.openDateNavigationCalendar, {
					dialogId,
					date
				});
			},
			restoreOpenState() {
				const sidebarOpenState = im_v2_lib_localStorage.LocalStorageManager.getInstance().get(this.sidebarOpenedStorageKey);
				if (!sidebarOpenState) {
					return;
				}
				this.openTopPanel(im_v2_const.SidebarDetailBlock.main, this.originDialogId, false);
			},
			/**
			 * The stored state belongs to the sidebar itself - the one the user opens and closes and
			 * expects back in the next chat - and not to the panel that happens to be on top. A thread
			 * takes the column for as long as it is read and gives it back, so neither its arrival nor its
			 * leave is an answer about the sidebar: told from the type of the top panel alone, one look
			 * into a thread turned the setting off for every chat.
			 */
			updateSidebarOpenedState(newPanel, previousPanel) {
				const threadOnEitherSide = newPanel === im_v2_const.SidebarDetailBlock.threadDetail || previousPanel === im_v2_const.SidebarDetailBlock.threadDetail;
				if (threadOnEitherSide) {
					return;
				}
				this.saveSidebarOpenedState(newPanel === im_v2_const.SidebarDetailBlock.main);
			},
			saveSidebarOpenedState(sidebarOpened) {
				const WRITE_TO_STORAGE_TIMEOUT = 200;
				clearTimeout(this.saveSidebarStateTimeout);
				this.saveSidebarStateTimeout = setTimeout(() => {
					im_v2_lib_localStorage.LocalStorageManager.getInstance().set(this.sidebarOpenedStorageKey, sidebarOpened);
				}, WRITE_TO_STORAGE_TIMEOUT);
			},
			openTopPanel(type, dialogId, standalone = false, entityId = '') {
				this.releaseThreadLeaveHold();
				this.topLevelPanelType = type;
				this.topLevelPanelDialogId = dialogId;
				this.topLevelPanelEntityId = entityId;
				this.topLevelPanelStandalone = standalone;
				this.$emit('changePanel', {
					panel: this.topLevelPanelType
				});
			},
			updateTopPanelOriginDialogId(dialogId) {
				this.topLevelPanelDialogId = dialogId;
			},
			openSecondLevelPanel(type, dialogId, standalone = false, entityId = '') {
				this.releaseThreadLeaveHold();
				this.secondLevelPanelType = type;
				this.secondLevelPanelDialogId = dialogId;
				this.secondLevelPanelStandalone = standalone;
				this.secondLevelPanelEntityId = entityId;
				this.$emit('changePanel', {
					panel: this.secondLevelPanelType
				});
			},
			closeTopPanel() {
				this.topLevelPanelType = '';
				this.topLevelPanelDialogId = '';
				this.topLevelPanelEntityId = '';
				this.topLevelPanelStandalone = false;
				this.$emit('changePanel', {
					panel: ''
				});
			},
			closeSecondLevelPanel() {
				this.secondLevelPanelType = '';
				this.secondLevelPanelDialogId = '';
				this.secondLevelPanelEntityId = '';
				this.secondLevelPanelStandalone = false;
				this.$emit('changePanel', {
					panel: this.topLevelPanelType
				});
			},
			/**
			 * The panel of a thread rides out laid out the way it lived: out of the flow, at the width it
			 * has. Told from the state of the panels alone that layout was dropped in the very frame the
			 * leave transition started - a wide panel snapped from the content area to the column of the
			 * sidebar, its content caught up with the new width for the rest of the ride, and only then did
			 * it leave. So the modifiers of the thread are held for the length of the ride, and the column
			 * they hold is given back to the feed by a transition of the container (`css/sidebar.css`).
			 * Only the ride that empties the sidebar is held: a thread of the second level leaves a panel
			 * standing below, and the column of that panel stays where it is.
			 */
			holdThreadLeave() {
				if (!this.threadPanelShown) {
					return;
				}

				// the ride of the panel (`css/sidebar.css`) with a frame to spare: the layout must not be
				// dropped while the panel is still on screen
				const LEAVE_HOLD_DURATION = 350;
				clearTimeout(this.threadLeaveTimeout);
				this.threadLeaveHeld = true;
				this.threadLeaveHeldWide = this.threadExpanded;
				this.threadLeaveTimeout = setTimeout(() => {
					this.threadLeaveHeld = false;
					this.threadLeaveHeldWide = false;
				}, LEAVE_HOLD_DURATION);
			},
			/**
			 * The hold belongs to the ride it was raised for, and a panel that arrives ends it: the column
			 * is taken by that panel. Left standing, the flag outlives its ride and lays the trip of a
			 * thread out over the next, ordinary leave - the container of the sidebar would then go from
			 * `auto` to nothing in a single frame instead of the transition it was given.
			 */
			releaseThreadLeaveHold() {
				clearTimeout(this.threadLeaveTimeout);
				this.threadLeaveHeld = false;
				this.threadLeaveHeldWide = false;
			},
			/**
			 * The column of a thread opens once, at the moment the panel arrives into an empty sidebar: the
			 * panel lies out of the flow and cannot widen anything, so the column unfolds by an animation of
			 * its own. Read off the state of the panels instead, the flag went off and on again on every
			 * change of that state - closing a panel of the second level over the thread replayed the
			 * keyframes and collapsed the standing column to nothing before unfolding it again, dragging the
			 * feed of the parent with it. A thread that comes over a panel already there needs no opening at
			 * all: its column stands.
			 */
			updateThreadColumnOpening(newPanel, previousPanel) {
				// the duration of the keyframes of the column (`css/sidebar.css`)
				const COLUMN_OPEN_DURATION = 300;
				clearTimeout(this.threadColumnOpenTimeout);
				const threadArrives = newPanel === im_v2_const.SidebarDetailBlock.threadDetail && previousPanel.length === 0 && this.secondLevelPanelType.length === 0;
				if (!threadArrives) {
					this.threadOpensColumn = false;
					return;
				}
				this.threadOpensColumn = true;
				this.threadColumnOpenTimeout = setTimeout(() => {
					this.threadOpensColumn = false;
				}, COLUMN_OPEN_DURATION);
			},
			/**
			 * A thread reached through the list of threads takes the place of that list, and the list has to
			 * stay under it for the length of the ride: dropped in the frame the thread starts moving, it
			 * leaves the thread arriving over the panel of the top level, which the user did not ask for and
			 * which reads as the list disappearing from under them.
			 *
			 * The slot of the second level cannot carry that: both panels are one element with the component
			 * swapped inside, so the transition of the slot never runs. It is the swap itself that is given a
			 * transition (`components/sidebar-panel.js`), and the two panels then live side by side while it
			 * lasts. Only the ride between a thread and the panel it came from is worth the movement - the
			 * rest of the swaps stay instant, as they were.
			 */
			updateSecondLevelInnerTransition(newPanel, previousPanel) {
				const swapInsideTheSlot = newPanel.length > 0 && previousPanel.length > 0;
				const threadOnEitherSide = newPanel === im_v2_const.SidebarDetailBlock.threadDetail || previousPanel === im_v2_const.SidebarDetailBlock.threadDetail;
				this.secondLevelInnerTransition = swapInsideTheSlot && threadOnEitherSide ? 'thread-layer' : '';
			},
			getEmitter() {
				return this.$Bitrix.eventEmitter;
			}
		},
		template: `
		<div
			class="bx-im-sidebar__container"
			:class="{
				'--opened': sidebarOpened,
				'--active': isActive,
				'--thread-panel': threadPanelLaidOut,
				'--thread-opens-column': threadOpensColumn,
				'--thread-owns-column': threadOwnsColumn,
				'--thread-leaving': threadPanelLeaving,
				'--thread-expanded': threadPanelWide,
			}"
		>
			<Transition :name="topLevelTransitionName">
				<SidebarPanel
					v-if="topLevelPanelType"
					:dialogId="topLevelPanelDialogId"
					:panel="topLevelPanelType"
					:entityId="topLevelPanelEntityId"
				/>
			</Transition>
			<Transition :name="secondLevelTransitionName">
				<SidebarPanel
					v-if="secondLevelPanelType"
					:dialogId="secondLevelPanelDialogId" 
					:panel="secondLevelPanelType"
					:entityId="secondLevelPanelEntityId"
					:secondLevel="true"
					:innerTransition="secondLevelInnerTransition"
				/>
			</Transition>
		</div>
	`
	};

	exports.ChatSidebar = ChatSidebar;
	exports.MainMenu = MainMenu;
	exports.MembersMenu = MembersMenu;

})(this.BX.Messenger.v2.Component = this.BX.Messenger.v2.Component || {}, BX.Messenger.v2.Const, BX.Messenger.v2.Lib, BX.Messenger.v2.Lib, BX, BX.Messenger.v2.Lib, BX.Messenger.v2.Application, BX.Messenger.v2.Lib, BX.Messenger.v2.Lib, BX.Messenger.v2.Lib, BX.Messenger.v2.Lib, BX.Messenger.v2.Lib, BX.UI.IconSet, BX.Messenger.v2.Component.EntitySelector, BX.Event, BX.UI, BX.UI.System, BX.Messenger.v2.Service, BX.UI.System, BX.Messenger.v2.Lib, BX.Messenger.v2.Lib, BX.Messenger.v2.Lib, BX.Messenger.v2.Lib, BX.Messenger.v2.Lib, BX.Messenger.v2.Lib, BX.Messenger.v2.Lib, BX.Messenger.v2.Lib, BX.Messenger.v2.Lib, BX.Vue3.Directives, BX.Messenger.v2.Lib, BX.Messenger.v2.Lib, BX.Messenger.v2.Lib, window, BX, BX.UI.Viewer, BX.Vue3.Directives, BX.Messenger.v2.Lib, BX.Messenger.v2.Component.Elements, BX.UI, BX.Messenger.v2.Component.Elements, BX.Messenger.v2.Lib, BX.Messenger.v2.Lib, BX.Main, BX.Messenger.v2.Lib, BX.Messenger.v2.Component.Elements, BX.Messenger.v2.Component.Elements, BX.Messenger.v2.Component.Elements, BX.Messenger.v2.Lib, BX.Messenger.v2.Service, BX.UI.IconSet, BX.Messenger.v2.Component.Elements, BX.Messenger.v2.Lib, BX.UI, BX.Messenger.v2.Component.Elements, BX.Messenger.v2.Lib, BX.UI.Manual, BX.UI.System.Typography.Vue, BX.UI.System.Illustration.Vue, window, BX.Messenger.v2.Lib, BX.Messenger.v2.Component.Elements, BX.Messenger.v2.Component.Elements, BX.Messenger.v2.Lib, BX.Messenger.v2.Service, BX.UI.Accessibility, BX.Messenger.v2.Lib, BX.Messenger.v2.Component.Elements, BX.Messenger.v2.Component.Elements, BX.Messenger.v2.Css, BX.Messenger.v2.Css, BX.Messenger.v2.Lib, BX.Messenger.v2.Service, BX.Messenger.v2.Lib, BX.Messenger.v2.Lib, BX.Messenger.v2.Service, BX.Vue3.Components, BX.Messenger.v2.Component.Elements, BX.Messenger.v2.Component.Message, BX.Messenger.v2.Lib, BX.Messenger.v2.Component.Animation, BX.Messenger.v2.Service, BX.Messenger.v2.Component.Content, BX.Messenger.v2.Component, BX.Messenger.v2.Lib);
//# sourceMappingURL=sidebar.bundle.js.map
