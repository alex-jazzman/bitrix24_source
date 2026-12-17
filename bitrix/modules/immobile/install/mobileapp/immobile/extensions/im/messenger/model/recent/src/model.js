/* eslint-disable no-param-reassign */
/**
 * @module im/messenger/model/recent/model
 */
jn.define('im/messenger/model/recent/model', (require, exports, module) => {
	const { Type } = require('type');
	const { uniqBy } = require('utils/array');
	const { Uuid } = require('utils/uuid');

	const {
		DialogType,
		RecentTab,
		RecentSectionCode,
		ChatsTabExceptDialogTypes,
		RecentTabByNavigationTab,
		NavigationTabByRecentTab,
		NavigationTabId,
		ROOT_PARENT_CHAT_ID,
		SUBTREE_MAX_DEPTH,
		UserRole,
		MessageStatus,
	} = require('im/messenger/const');
	const { DateFormatter } = require('im/messenger/lib/date-formatter');
	const { Feature } = require('im/messenger/lib/feature');
	const { DialogHelper } = require('im/messenger/lib/helper');
	const { ModelUtils, ObjectUtils } = require('im/messenger/lib/utils');
	const { recentDefaultElement } = require('im/messenger/model/recent/default-element');
	const { recentFilteredModel } = require('im/messenger/model/recent/filter/model');
	const { filterResolvers } = require('im/messenger/model/recent/resolvers');

	const { normalize } = require('im/messenger/model/recent/normalizer');

	const { getLogger } = require('im/messenger/lib/logger');
	const logger = getLogger('model--recent');

	const FIRST_PAGE_SIZE = 50;

	/**
	 * A dialogId of a private chat is the numeric user id, a dialogId of a group chat is
	 * `chat{chatId}`. The distinction decides how the ids compare, see compareByIdDesc.
	 */
	const NUMERIC_DIALOG_ID = /^\d+$/;

	/**
	 * Recent sections whose items must also be propagated to ROOT_PARENT_CHAT_ID
	 * when written with parentChatId > ROOT_PARENT_CHAT_ID.
	 * Add new RecentTab values here to enable propagation for them.
	 *
	 * Currently only tasksTask: nested task chats must appear both in the
	 * nested navigation and in the global "Tasks" tab.
	 * Other nested tabs (collabChat, calendar, collabDefault) are only
	 * shown inside their parent collab's nested navigation.
	 */
	const SectionsWithTopLevelPropagation = new Set([
		RecentTab.tasksTask,
	]);

	/**
	 * The types a draft holds no row of: the ones the filters of the chats tab and of convergence
	 * throw out anyway.
	 */
	const TypesOutsideDraftHold = new Set(ChatsTabExceptDialogTypes);

	/**
	 * The sections the server puts such a chat into whatever type the client holds for it.
	 */
	const SectionsOutsideDraftHold = new Set([
		RecentTab.openlines,
		RecentTab.tasksTask,
	]);

	/**
	 * A channel is in the scope of the feature unless the user is its guest: the guest of an open
	 * channel left it or never joined, and the channel stays reachable to them.
	 */
	const ChannelDialogTypes = new Set([
		DialogType.channel,
		DialogType.openChannel,
		DialogType.generalChannel,
	]);

	/**
	 * The sections the server puts a channel into whatever type the client holds for it: every channel
	 * is given RecentSectionCode.channel, an open one the section of the tab of channels besides.
	 */
	const ChannelSections = new Set([
		RecentSectionCode.channel,
		RecentTab.openChannel,
	]);

	// Every recent section the server may send: tab sections plus composition-only sections.
	// The whole vocabulary of sections the client has, and the gate every write of a section
	// passes: a name the server composed out of a chat type this build knows nothing about is
	// not in the set, and a set of that name is never created here.
	const RecentSectionValues = new Set([
		...Object.values(RecentTab),
		...Object.values(RecentSectionCode),
	]);

	// The read statuses of the last message a known row takes from the server: an error status is a local
	// state of sending and never comes from there.
	const ServerMessageStatusValues = new Set([
		MessageStatus.received,
		MessageStatus.delivered,
	]);

	/** @type {RecentMessengerModel} */
	const recentModel = {
		namespaced: true,
		state: () => ({
			collection: {},
			nestedIdCollection: {},
		}),
		modules: {
			recentFilteredModel,
		},
		getters: {
			/**
			 * @function recentModel/getIdCollection
			 * @param {string} tabId
			 * @param {number} [parentChatId]
			 * @param {SectionRecentValue|null} [recentSection]
			 * @return {Set<string>}
			 */
			/**
			 * @return {recentModelGetByChatId}
			 */
			getIdCollection: (state, getters, rootState, rootGetters) => (
				tabId,
				parentChatId = ROOT_PARENT_CHAT_ID,
				recentSection = null,
			) => {
				const hasSelectedFilter = rootGetters['recentModel/recentFilteredModel/hasSelectedFilter'](tabId, parentChatId);
				if (!hasSelectedFilter)
				{
					const section = recentSection ?? RecentTabByNavigationTab[tabId];
					const rawCollection = getSectionSet(state, section, parentChatId);

					return rawCollection ? new Set(rawCollection) : new Set();
				}

				return rootGetters['recentModel/recentFilteredModel/getIdCollection'](tabId, parentChatId);
			},

			/**
			 * @function recentModel/getById
			 * @return {?RecentModelState}
			 */
			getById: (state) => (id) => {
				return state.collection[String(id)];
			},

			/**
			 * @typedef {Function} recentModelGetByChatId
			 * @param {number} chatId
			 * @return {?RecentModelState}
			 * @alias recentModel/getByChatId
			 */
			/**
			 * @return {recentModelGetByChatId}
			 */
			getByChatId: (state, getters, rootState, rootGetters) => (chatId) => {
				const dialogModel = rootGetters['dialoguesModel/getByChatId'](chatId);

				return state.collection[dialogModel?.dialogId];
			},

			/**
			 * @function recentModel/getChatIdCollection
			 * @return {Set<string>}
			 */
			getChatIdCollection: (state, getters) => () => {
				return getters.getIdCollection(NavigationTabId.chats);
			},

			/**
			 * @function recentModel/getChatFirstPage
			 * @return {Array<RecentModelState>}
			 */
			getChatFirstPage: (state, getters) => () => {
				return getters.getFirstPageByIdCollection(getters.getChatIdCollection());
			},

			/**
			 * @function recentModel/getCopilotIdCollection
			 * @return {Set<string>}
			 */
			getCopilotIdCollection: (state, getters) => () => {
				return getters.getIdCollection(NavigationTabId.copilot);
			},

			/**
			 * @function recentModel/getCopilotFirstPage
			 * @return {Array<RecentModelState>}
			 */
			getCopilotFirstPage: (state, getters) => () => {
				return getters.getFirstPageByIdCollection(getters.getCopilotIdCollection());
			},

			/**
			 * @function recentModel/getCollabIdCollection
			 * @return {Set<string>}
			 */
			getCollabIdCollection: (state, getters) => () => {
				return getters.getIdCollection(NavigationTabId.collab);
			},

			/**
			 * @function recentModel/getCollabFirstPage
			 * @return {Array<RecentModelState>}
			 */
			getCollabFirstPage: (state, getters) => () => {
				return getters.getFirstPageByIdCollection(getters.getCollabIdCollection());
			},

			/**
			 * @function recentModel/getChannelIdCollection
			 * @return {Set<string>}
			 */
			getChannelIdCollection: (state, getters) => () => {
				return getters.getIdCollection(NavigationTabId.channel);
			},

			/**
			 * @function recentModel/getChannelFirstPage
			 * @return {Array<RecentModelState>}
			 */
			getChannelFirstPage: (state, getters) => () => {
				return getters.getFirstPageByIdCollection(getters.getChannelIdCollection(), sortListByMessageDate);
			},

			/**
			 * @function recentModel/getOpenlinesIdCollection
			 * @return {Set<string>}
			 */
			getOpenlinesIdCollection: (state, getters) => () => {
				return getters.getIdCollection(NavigationTabId.openlines);
			},

			/**
			 * @function recentModel/getOpenlinesFirstPage
			 * @return {Array<RecentModelState>}
			 */
			getOpenlinesFirstPage: (state, getters) => () => {
				return getters.getFirstPageByIdCollection(getters.getOpenlinesIdCollection());
			},

			/**
			 * @function recentModel/getTaskIdCollection
			 * @return {Set<string>}
			 */
			getTaskIdCollection: (state, getters) => () => {
				return getters.getIdCollection(NavigationTabId.task);
			},

			/**
			 * @function recentModel/getTaskFirstPage
			 * @return {Array<RecentModelState>}
			 */
			getTaskFirstPage: (state, getters) => () => {
				return getters.getFirstPageByIdCollection(getters.getTaskIdCollection());
			},

			/**
			 * @function recentModel/getAllFirstPage
			 * @description Aggregated first page across chats, tasks, collabs, channels and copilot.
			 *   The id-collections are unioned into a single Set (deduplicated by id),
			 *   then paged via getFirstPageByIdCollection with the default pinned-first sorter.
			 *   Copilot joins only while it is enabled: locally cached copilot chats must not
			 *   leak into the aggregate once the portal turns the copilot off.
			 * @return {Array<RecentModelState>}
			 */
			getAllFirstPage: (state, getters) => () => {
				const idCollection = new Set([
					...getters.getChatIdCollection(),
					...getters.getTaskIdCollection(),
					...getters.getCollabIdCollection(),
					...getters.getChannelIdCollection(),
					...(Feature.isCopilotEnabled ? getters.getCopilotIdCollection() : []),
				]);

				return getters.getFirstPageByIdCollection(idCollection);
			},

			/**
			 * @function recentModel/getFirstPageByIdCollection
			 * @param {Iterable<string>} idCollection
			 * @param {?function(MessengerStore<RecentMessengerModel>['rootGetters']):
			 *   function(RecentModelState, RecentModelState): number} [sortFunction]
			 *   the sorter of the list this page is built for. The items are sorted before they are cut
			 *   to the size of a page, so the sorter decides what reaches the page at all. Nothing passed
			 *   keeps the pinned-first sorter of the general flag.
			 * @return {Array<RecentModelState>}
			 */
			getFirstPageByIdCollection: (state, getters, rootState, rootGetters) => (idCollection, sortFunction) => {
				const items = [];
				for (const dialogId of idCollection)
				{
					if (Type.isStringFilled(dialogId))
					{
						const item = state.collection[dialogId];
						if (Type.isPlainObject(item))
						{
							items.push(item);
						}
					}
				}
				const sorter = sortFunction?.(rootGetters) ?? sortByAggregatedActivityDateWithPinned(rootGetters);

				return items.sort(sorter).slice(0, FIRST_PAGE_SIZE);
			},

			/**
			 * Union of the top-level buckets of the given recent sections, keeping only true roots.
			 * A chat present in several sections is returned once.
			 *
			 * The root check reads parentChatId from dialoguesModel, not from the bucket key:
			 * sections with top-level propagation (SectionsWithTopLevelPropagation) write nested
			 * chats into the ROOT_PARENT_CHAT_ID bucket, so the key alone would let them through.
			 *
			 * @function recentModel/getRootUnionIdCollection
			 * @param {Iterable<string>} sections
			 * @return {Set<string>}
			 */
			getRootUnionIdCollection: (state, getters, rootState, rootGetters) => (sections) => {
				const union = new Set();
				if (!Type.isArrayFilled(sections) && !Type.isSet(sections))
				{
					return union;
				}

				for (const section of sections)
				{
					const bucket = getSectionSet(state, section, ROOT_PARENT_CHAT_ID);
					if (!bucket)
					{
						continue;
					}

					for (const dialogId of bucket)
					{
						const dialog = rootGetters['dialoguesModel/getById'](dialogId);
						const realParentChatId = dialog?.parentChatId ?? ROOT_PARENT_CHAT_ID;
						if (realParentChatId === ROOT_PARENT_CHAT_ID)
						{
							union.add(dialogId);
						}
					}
				}

				return union;
			},

			/**
			 * @function recentModel/getChatCollection
			 * @return {Array<RecentModelState>}
			 */
			getChatCollection: (state, getters, rootState, rootGetters) => () => {
				return [...(getSectionSet(state, RecentTab.chat) ?? [])]
					.filter((dialogId) => {
						return Type.isStringFilled(dialogId);
					})
					.map((id) => {
						return state.collection[id];
					})
					.sort(sortByAggregatedActivityDate(rootGetters));
			},

			/**
			 * @function recentModel/getCollection
			 * @return {Array<RecentModelState>}
			 */
			getCollection: (state) => () => {
				return Object.values(state.collection).map((item) => ({ ...item }));
			},

			/**
			 * chatIds of recent items that belong to recentSection (optionally bounded to a parent subtree).
			 * Used to clear anchors on "read all by recent section": anchors of type REACTION don't bump a
			 * counter, so the set of chats with anchors is the recent section itself, not just chats with counters.
			 * @function recentModel/getChatIdListByRecentSection
			 * @param {string} recentSection
			 * @param {?number} [parentChatId]
			 * @return {Array<number>}
			 */
			getChatIdListByRecentSection: (state, getters, rootState, rootGetters) => (
				recentSection,
				parentChatId = null,
			) => {
				const recentIds = collectIdsForReadByRecentSection({ state, rootGetters }, recentSection, parentChatId);

				const chatIdList = [];
				recentIds.forEach((dialogId) => {
					const chatId = rootGetters['dialoguesModel/getById'](dialogId)?.chatId;
					if (Type.isNumber(chatId))
					{
						chatIdList.push(chatId);
					}
				});

				return chatIdList;
			},

			/**
			 * @function recentModel/getByIdList
			 * @return {Array<RecentModelState>}
			 */
			getByIdList: (state) => (idList) => {
				return Object.values(state.collection)
					.filter((recentItem) => idList.includes(recentItem.id));
			},

			/**
			 * @typedef {Function} getByChatIdList
			 * @param {Array<number>} chatIdList
			 * @return {Array<RecentModelState>}
			 * @alias recentModel/getByChatIdList
			 */
			/**
			 * @return {getByChatIdList}
			 */
			getByChatIdList: (state, getters, rootState, rootGetters) => (chatIdList) => {
				if (!Type.isArrayFilled(chatIdList))
				{
					return [];
				}

				const recentList = [];
				Object.values(state.collection).forEach((recentItem) => {
					const dialogModel = rootGetters['dialoguesModel/getById'](recentItem.id);

					if (chatIdList.includes(dialogModel?.chatId))
					{
						recentList.push(recentItem);
					}
				});

				return recentList;
			},

			/**
			 * Returns the (parentChatId, recentSection) pairs in which the item is still present,
			 * scanning the given parentChatIds. Used by hide to decide whether the chat remains
			 * visible in any section (e.g. task child chats are virtually lifted to top-level,
			 * so both ROOT_PARENT_CHAT_ID and the chat's own parentChatId must be checked).
			 *
			 * @function recentModel/getSectionsContainingItem
			 * @return {Array<{ parentChatId: number, recentSection: string }>}
			 */
			getSectionsContainingItem: (state) => (id, parentChatIds = [ROOT_PARENT_CHAT_ID]) => {
				const result = [];

				parentChatIds.forEach((parentChatId) => {
					const sections = state.nestedIdCollection[parentChatId];
					if (!sections)
					{
						return;
					}

					Object.entries(sections).forEach(([recentSection, set]) => {
						if (set?.has(id))
						{
							result.push({ parentChatId, recentSection });
						}
					});
				});

				return result;
			},

			/**
			 * @function recentModel/getCollectionSizeByTabId
			 * @return {number|null}
			 */
			getCollectionSizeByTabId: (state) => (tabId) => {
				return getSectionSet(state, RecentTabByNavigationTab[tabId])?.size;
			},

			/**
			 * @function recentModel/getSortedCollection
			 * @return {Array<RecentModelState>}
			 */
			getSortedCollection: (state, getters) => () => {
				const collectionAsArray = getters.getCollection().filter(
					(item) => Boolean(item.message.id),
				);

				return [...collectionAsArray].sort((a, b) => {
					return b.message.date - a.message.date;
				});
			},

			/**
			 * @function recentModel/getUserList
			 * @return {Array<RecentModelState>}
			 */
			getUserList: (state, getters, rootState, rootGetters) => () => {
				return Object.values(state.collection).filter((item) => {
					return !item.id.startsWith('chat') && rootGetters['usersModel/getById'](item.id);
				}).sort((userItemA, userItemB) => sortByLastActivityDateOnly(userItemA, userItemB));
			},

			/**
			 * @typedef {Function} recentModelHasPinnedItemInSection
			 * @param {string} recentSection
			 * @param {number} [parentChatId]
			 * @return {boolean}
			 * @alias recentModel/hasPinnedItemInSection
			 */
			/**
			 * @return {recentModelHasPinnedItemInSection}
			 */
			hasPinnedItemInSection: (state) => (recentSection, parentChatId = ROOT_PARENT_CHAT_ID) => {
				const collection = getSectionSet(state, recentSection, parentChatId);
				if (!collection)
				{
					return false;
				}

				for (const dialogId of collection)
				{
					if (state.collection[dialogId]?.pinned)
					{
						return true;
					}
				}

				return false;
			},

			/**
			 * @function recentModel/needsBirthdayPlaceholder
			 * @return {boolean}
			 */
			needsBirthdayPlaceholder: (state, getters, rootState, rootGetters) => (dialogId) => {
				const currentItem = getters.getById(dialogId);
				if (!currentItem)
				{
					return false;
				}

				const dialog = rootGetters['dialoguesModel/getById'](dialogId);
				if (!dialog || (dialog.type !== DialogType.user && dialog.type !== DialogType.private))
				{
					return false;
				}

				const hasBirthday = rootGetters['usersModel/hasBirthday'](dialogId);
				if (!hasBirthday)
				{
					return false;
				}

				const hasVacation = rootGetters['usersModel/hasVacation'](dialogId);
				if (hasVacation)
				{
					return false;
				}

				const hasMessage = Uuid.isV4(currentItem.message.id) || currentItem.message.id > 0;
				const hasTodayMessage = hasMessage && DateFormatter.isToday(currentItem.message.date);

				return !hasTodayMessage && dialog.counter === 0;
			},

			/**
			 * @function recentModel/needsBirthdayIcon
			 * @return {boolean}
			 */
			needsBirthdayIcon: (state, getters, rootState, rootGetters) => (dialogId) => {
				const currentItem = getters.getById(dialogId);
				if (!currentItem)
				{
					return false;
				}

				const dialog = rootGetters['dialoguesModel/getById'](dialogId);
				if (!dialog || (dialog.type !== DialogType.user && dialog.type !== DialogType.private))
				{
					return false;
				}

				return rootGetters['usersModel/hasBirthday'](dialogId);
			},

			/**
			 * @function recentModel/needsVacationIcon
			 * @return {boolean}
			 */
			needsVacationIcon: (state, getters, rootState, rootGetters) => (dialogId) => {
				const currentItem = getters.getById(dialogId);
				if (!currentItem)
				{
					return false;
				}

				const dialog = rootGetters['dialoguesModel/getById'](dialogId);
				if (!dialog || (dialog.type !== DialogType.user && dialog.type !== DialogType.private))
				{
					return false;
				}

				return rootGetters['usersModel/hasVacation'](dialogId);
			},
		},
		actions: {
			/**
			 * @function recentModel/syncFilteredIdCollection
			 * @param {MessengerStore<RecentMessengerModel>} store
			 * @param {RecentModelActionParams['recentModel/syncFilteredIdCollection']} payload
			 */
			syncFilteredIdCollection: async (store, payload) => {
				const { tabId, parentChatId = ROOT_PARENT_CHAT_ID } = payload;
				const hasTab = store.getters['recentFilteredModel/hasNavigationTabId'](tabId, parentChatId);
				const hasSelectedFilter = store.getters['recentFilteredModel/hasSelectedFilter'](tabId, parentChatId);
				if (!hasTab || !hasSelectedFilter)
				{
					return;
				}

				const ownSection = RecentTabByNavigationTab[tabId];
				const sections = payload.sections ?? new Set(ownSection === undefined ? [] : [ownSection]);
				const baseIds = getFilterBaseIdCollection(store, ownSection, sections, parentChatId);
				const currentFilterId = store.getters['recentFilteredModel/getCurrentFilterId'](tabId, parentChatId);
				const rootGetters = store.rootGetters;
				const resolver = filterResolvers[currentFilterId];
				const filteredIds = resolver ? resolver(tabId, baseIds, rootGetters, parentChatId, sections) : baseIds;

				await store.dispatch('recentFilteredModel/setIdCollection', {
					tabId,
					parentChatId,
					itemIds: [...filteredIds],
				});
			},

			/**
			 * @function recentModel/setChat
			 * @param {MessengerStore<RecentMessengerModel>} store
			 * @param {RecentModelActionParams['recentModel/setChat']} payload
			 */
			setChat: async (store, payload) => {
				const { itemList } = ModelUtils.normalizeItemListPayload(payload);
				const itemIds = itemList.map((item) => String(item.id || item.dialogId));

				store.commit('setNestedIdCollection', {
					actionName: 'setChat',
					data: {
						recentSection: RecentTab.chat,
						itemIds,
						parentChatId: payload.parentChatId ?? ROOT_PARENT_CHAT_ID,
					},
				});

				await store.dispatch('set', payload);
			},

			/**
			 * @function recentModel/setCopilot
			 * @param {MessengerStore<RecentMessengerModel>} store
			 * @param {RecentModelActionParams['recentModel/setCopilot']} payload
			 */
			setCopilot: async (store, payload) => {
				const { itemList } = ModelUtils.normalizeItemListPayload(payload);
				const itemIds = itemList.map((item) => String(item.id || item.dialogId));

				store.commit('setNestedIdCollection', {
					actionName: 'setCopilot',
					data: {
						recentSection: RecentTab.copilot,
						itemIds,
						parentChatId: payload.parentChatId ?? ROOT_PARENT_CHAT_ID,
					},
				});

				await store.dispatch('set', payload);
			},

			/**
			 * @function recentModel/setChannel
			 * @param {MessengerStore<RecentMessengerModel>} store
			 * @param {RecentModelActionParams['recentModel/setChannel']} payload
			 */
			setChannel: async (store, payload) => {
				const { itemList } = ModelUtils.normalizeItemListPayload(payload);
				const itemIds = itemList.map((item) => String(item.id || item.dialogId));

				store.commit('setNestedIdCollection', {
					actionName: 'setChannel',
					data: {
						recentSection: RecentTab.openChannel,
						itemIds,
						parentChatId: payload.parentChatId ?? ROOT_PARENT_CHAT_ID,
					},
				});

				await store.dispatch('set', payload);
			},

			/**
			 * @function recentModel/setCollab
			 * @param {MessengerStore<RecentMessengerModel>} store
			 * @param {RecentModelActionParams['recentModel/setCollab']} payload
			 */
			setCollab: async (store, payload) => {
				const { itemList } = ModelUtils.normalizeItemListPayload(payload);
				const itemIds = itemList.map((item) => String(item.id || item.dialogId));

				store.commit('setNestedIdCollection', {
					actionName: 'setCollab',
					data: {
						recentSection: RecentTab.collab,
						itemIds,
						parentChatId: payload.parentChatId ?? ROOT_PARENT_CHAT_ID,
					},
				});

				await store.dispatch('set', payload);
			},

			/**
			 * @function recentModel/setTask
			 * @param {MessengerStore<RecentMessengerModel>} store
			 * @param {RecentModelActionParams['recentModel/setTask']} payload
			 */
			setTask: async (store, payload) => {
				const { itemList } = ModelUtils.normalizeItemListPayload(payload);
				const itemIds = itemList.map((item) => String(item.id || item.dialogId));
				const parentChatId = payload.parentChatId ?? ROOT_PARENT_CHAT_ID;

				store.commit('setNestedIdCollection', {
					actionName: 'setTask',
					data: {
						recentSection: RecentTab.tasksTask,
						itemIds,
						parentChatId,
					},
				});

				propagateToTopLevelIfNeeded(store, RecentTab.tasksTask, itemIds, parentChatId, 'setTask');

				await store.dispatch('set', payload);
			},

			/**
			 * @function recentModel/setOpenline
			 * @param {MessengerStore<RecentMessengerModel>} store
			 * @param {RecentModelActionParams['recentModel/setOpenline']} payload
			 */
			setOpenline: async (store, payload) => {
				const { itemList } = ModelUtils.normalizeItemListPayload(payload);
				const itemIds = itemList.map((item) => String(item.id || item.dialogId));

				store.commit('setNestedIdCollection', {
					actionName: 'setOpenline',
					data: {
						recentSection: RecentTab.openlines,
						itemIds,
						parentChatId: payload.parentChatId ?? ROOT_PARENT_CHAT_ID,
					},
				});

				await store.dispatch('set', payload);
			},

			/**
			 * @function recentModel/setFirstPageByRecentSection
			 * @param {MessengerStore<RecentMessengerModel>} store
			 * @param {RecentModelActionParams['recentModel/setFirstPageByRecentSection']} payload
			 */
			setFirstPageByRecentSection: async (store, payload) => {
				const { recentSection, itemList, tabId } = payload;
				const itemIds = itemList.map((item) => String(item.id || item.dialogId));
				if (!recentSection)
				{
					logger.error('RecentModel.setFirstPageByRecentSection unknown recentSection:', recentSection);

					return;
				}

				const actionName = 'setFirstPageByTab';
				const parentChatId = payload.parentChatId ?? ROOT_PARENT_CHAT_ID;
				await store.dispatch('set', {
					itemList: withDraftReturnReleased(store, itemList, recentSection, parentChatId),
					actionName,
				});

				// Resolve the filter key by the actual navigation tab id when provided.
				// recentSection alone is ambiguous: collabCopilot reuses recentSection='copilot'
				// (shared with the root copilot tab), so reverse-mapping it would point to the
				// wrong tab and break the accumulate/replace choice when a filter is active.
				const navTab = tabId ?? NavigationTabByRecentTab[recentSection];
				const hasActiveFilter = navTab
					&& store.rootGetters['recentModel/recentFilteredModel/hasSelectedFilter'](navTab, parentChatId);
				const commitName = hasActiveFilter ? 'setNestedIdCollection' : 'storeNestedIdCollection';

				// The filtered branch accumulates and loses nothing; the unfiltered one replaces the set
				// of the section wholesale, so the rows the user holds with unsent text join the page.
				const idsToCommit = hasActiveFilter
					? itemIds
					: withRowsHeldByDraft(store, itemIds, recentSection, parentChatId);

				store.commit(commitName, {
					actionName,
					data: {
						recentSection,
						itemIds: idsToCommit,
						parentChatId,
					},
				});

				propagateToTopLevelIfNeeded(store, recentSection, idsToCommit, parentChatId, actionName);
			},

			/**
			 * The short form of the same first page: it carries identifiers and nothing else, so it
			 * replaces the set of the section and writes nothing into the collection - a row is not
			 * invented out of an identifier. The set is the intersection with the collection: a row the
			 * client has never met is brought by the sync, and until then there is nothing to show for it.
			 * The only write into the collection is the draft notes of the rows the page names.
			 *
			 * The filter fork of `setFirstPageByRecentSection` is repeated here. A filter keeps the full page
			 * in the request, but it can be applied while the short form is in flight: then the set already
			 * holds the filtered pages, and the late unfiltered page is added to it instead of replacing it.
			 *
			 * @function recentModel/setFirstPageShapeByRecentSection
			 * @param {MessengerStore<RecentMessengerModel>} store
			 * @param {RecentModelActionParams['recentModel/setFirstPageShapeByRecentSection']} payload
			 */
			setFirstPageShapeByRecentSection: (store, payload) => {
				const { recentSection, itemIds, tabId } = payload;
				if (!recentSection)
				{
					logger.error('RecentModel.setFirstPageShapeByRecentSection unknown recentSection:', recentSection);

					return;
				}

				const actionName = 'setFirstPageShapeByRecentSection';
				const parentChatId = payload.parentChatId ?? ROOT_PARENT_CHAT_ID;
				const knownIds = (Type.isArray(itemIds) ? itemIds : [])
					.map((itemId) => String(itemId))
					.filter((itemId) => Object.hasOwn(store.state.collection, itemId))
				;

				const navTab = tabId ?? NavigationTabByRecentTab[recentSection];
				const hasActiveFilter = navTab
					&& store.rootGetters['recentModel/recentFilteredModel/hasSelectedFilter'](navTab, parentChatId);
				const commitName = hasActiveFilter ? 'setNestedIdCollection' : 'storeNestedIdCollection';

				// The same hold as on the full page; a held id the collection does not know is no row either.
				const idsToCommit = hasActiveFilter
					? knownIds
					: withRowsHeldByDraft(store, knownIds, recentSection, parentChatId)
						.filter((itemId) => Object.hasOwn(store.state.collection, itemId))
				;

				store.commit(commitName, {
					actionName,
					data: {
						recentSection,
						itemIds: idsToCommit,
						parentChatId,
					},
				});

				propagateToTopLevelIfNeeded(store, recentSection, idsToCommit, parentChatId, actionName);

				const releasedItems = getDraftNotesReleasedByShape(store, knownIds, recentSection, parentChatId);
				if (releasedItems.length === 0)
				{
					return Promise.resolve();
				}

				return store.dispatch('update', releasedItems);
			},

			/**
			 * @function recentModel/setByRecentSection
			 * @param {MessengerStore<RecentMessengerModel>} store
			 * @param {RecentModelActionParams['recentModel/setByRecentSection']} payload
			 */
			setByRecentSection: async (store, payload) => {
				const { recentSection, itemList, parentChatId = ROOT_PARENT_CHAT_ID } = payload;
				const itemIds = itemList.map((item) => String(item.id || item.dialogId));
				if (!recentSection)
				{
					logger.error('RecentModel.setByRecentSection unknown recentSection:', recentSection);

					return;
				}

				const actionName = 'setByRecentSection';

				store.commit('setNestedIdCollection', {
					actionName,
					data: {
						recentSection,
						itemIds,
						parentChatId,
					},
				});

				propagateToTopLevelIfNeeded(store, recentSection, itemIds, parentChatId, actionName);

				await store.dispatch('set', { itemList, actionName });
			},

			/**
			 * @function recentModel/setFirstPageByTab
			 * @param {MessengerStore<RecentMessengerModel>} store
			 * @param {RecentModelActionParams['recentModel/setFirstPageByTab']} payload
			 */
			setFirstPageByTab: async (store, payload) => {
				const { tab } = payload;
				const navTab = getNavigationTabId(tab);
				const recentSection = RecentTabByNavigationTab[navTab];
				if (!recentSection)
				{
					logger.error('RecentModel.setFirstPageByTab unknown tab:', navTab);

					return;
				}

				await store.dispatch('setFirstPageByRecentSection', {
					...payload,
					recentSection,
				});
			},

			/**
			 * @function recentModel/setByRecentConfigTabs
			 * @param {MessengerStore<RecentMessengerModel>} store
			 * @param {RecentModelActionParams['recentModel/setByRecentConfigTabs']} payload
			 */
			setByRecentConfigTabs: async (store, payload) => {
				const sections = payload.sections;
				if (!Type.isArrayFilled(sections))
				{
					return;
				}

				let itemList = payload.itemList;
				if (!Type.isArray(itemList))
				{
					itemList = [itemList];
				}

				const itemIds = itemList.map((item) => String(item.id || item.dialogId));
				const parentChatId = payload.parentChatId ?? ROOT_PARENT_CHAT_ID;

				sections.forEach((recentSection) => {
					if (!RecentSectionValues.has(recentSection))
					{
						logger.error('RecentModel.setByRecentConfigTabs invalid section:', recentSection);

						return;
					}

					store.commit('setNestedIdCollection', {
						actionName: 'setByRecentConfigTabs',
						data: {
							recentSection,
							itemIds,
							parentChatId,
						},
					});

					propagateToTopLevelIfNeeded(store, recentSection, itemIds, parentChatId, 'setByRecentConfigTabs');
				});

				await store.dispatch('set', [...new Set(itemList)]);
			},

			/**
			 * @function recentModel/setByRecentConfigTabsBatch
			 * @param {MessengerStore<RecentMessengerModel>} store
			 * @param {RecentModelActionParams['recentModel/setByRecentConfigTabsBatch']} payload
			 */
			setByRecentConfigTabsBatch: async (store, payload) => {
				const { items } = payload;
				if (!Type.isArrayFilled(items))
				{
					return;
				}

				const allItems = [];

				for (const entry of items)
				{
					const { sections, parentChatId: rawParentChatId } = entry;
					if (!Type.isArrayFilled(sections))
					{
						continue;
					}

					let itemList = entry.itemList;
					if (!Type.isArray(itemList))
					{
						itemList = [itemList];
					}

					const itemIds = itemList.map((item) => String(item.id || item.dialogId));
					const parentChatId = rawParentChatId ?? ROOT_PARENT_CHAT_ID;

					sections.forEach((recentSection) => {
						if (!RecentSectionValues.has(recentSection))
						{
							logger.error('RecentModel.setByRecentConfigTabsBatch invalid section:', recentSection);

							return;
						}

						store.commit('setNestedIdCollection', {
							actionName: 'setByRecentConfigTabs',
							data: {
								recentSection,
								itemIds,
								parentChatId,
							},
						});

						propagateToTopLevelIfNeeded(store, recentSection, itemIds, parentChatId, 'setByRecentConfigTabs');
					});

					allItems.push(...itemList);
				}

				if (!Type.isArrayFilled(allItems))
				{
					return;
				}

				await store.dispatch('set', [...new Set(allItems)]);
			},

			/**
			 * The membership half of setByRecentConfigTabsBatch: the buckets are seeded by the sections
			 * of a row and the row itself is not written. A short row carries no message, so the write
			 * would wipe the preview of the last message of every row on the page.
			 *
			 * Only a row the collection already holds is taken: a row is not invented out of an
			 * identifier, the same rule as in setFirstPageShapeByRecentSection. The ids are grouped by
			 * bucket, so a page costs one commit per section and not one per row.
			 *
			 * @function recentModel/setSectionMembership
			 * @param {MessengerStore<RecentMessengerModel>} store
			 * @param {RecentModelActionParams['recentModel/setSectionMembership']} payload
			 */
			setSectionMembership: (store, payload) => {
				const { items } = payload;
				if (!Type.isArrayFilled(items))
				{
					return;
				}

				const actionName = 'setSectionMembership';
				const idsByBucket = new Map();

				for (const entry of items)
				{
					const dialogId = String(entry.dialogId);
					if (!Type.isArrayFilled(entry.sections) || !Object.hasOwn(store.state.collection, dialogId))
					{
						continue;
					}

					const parentChatId = entry.parentChatId ?? ROOT_PARENT_CHAT_ID;
					entry.sections.forEach((recentSection) => {
						if (!RecentSectionValues.has(recentSection))
						{
							logger.error('RecentModel.setSectionMembership invalid section:', recentSection);

							return;
						}

						const bucketKey = `${parentChatId}:${recentSection}`;
						if (!idsByBucket.has(bucketKey))
						{
							idsByBucket.set(bucketKey, { recentSection, parentChatId, itemIds: [] });
						}

						idsByBucket.get(bucketKey).itemIds.push(dialogId);
					});
				}

				for (const { recentSection, parentChatId, itemIds } of idsByBucket.values())
				{
					store.commit('setNestedIdCollection', {
						actionName,
						data: {
							recentSection,
							itemIds,
							parentChatId,
						},
					});

					propagateToTopLevelIfNeeded(store, recentSection, itemIds, parentChatId, actionName);
				}
			},

			/**
			 * @function recentModel/setGroupCollection
			 * @param {MessengerStore<RecentMessengerModel>} store
			 * @param {RecentModelActionParams['recentModel/setGroupCollection']} payload
			 */
			setGroupCollection: async (store, payload) => {
				const groups = payload.groups;
				const tabs = Object.keys(groups);
				if (tabs.length === 0)
				{
					return;
				}

				const itemList = [];
				tabs.forEach((tab) => {
					const navTab = getNavigationTabId(tab);
					const items = groups[tab];
					if (!Type.isArrayFilled(items))
					{
						logger.log('RecentModel.setGroupCollection skipped by items is empty for:', tab);

						return;
					}

					const recentSection = RecentTabByNavigationTab[navTab];
					if (!recentSection)
					{
						logger.error('RecentModel.setGroupCollection invalid tab:', tab);

						return;
					}

					itemList.push(...items);
					const itemIds = items.map((item) => String(item.id || item.dialogId));
					const parentChatId = payload.parentChatId ?? ROOT_PARENT_CHAT_ID;

					store.commit('setNestedIdCollection', {
						actionName: 'setGroupCollection',
						data: {
							recentSection,
							itemIds,
							parentChatId,
						},
					});

					propagateToTopLevelIfNeeded(store, recentSection, itemIds, parentChatId, 'setGroupCollection');
				});

				if (!Type.isArrayFilled(itemList))
				{
					return;
				}

				await store.dispatch('set', uniqBy(itemList, 'id'));
			},

			/**
			 * @function recentModel/set
			 * @param {MessengerStore<RecentMessengerModel>} store
			 * @param {RecentModelActionParams['recentModel/set']} payload
			 */
			set: (store, payload) => {
				/**
				 * @type {Array<RecentModelState>}
				 */
				const result = [];
				const { itemList, actionName = 'set' } = ModelUtils.normalizeItemListPayload(payload);

				if (Type.isArray(itemList))
				{
					itemList.forEach((recentItem) => {
						if (Type.isPlainObject(recentItem))
						{
							checkUploadingState(store, recentItem);

							result.push(normalize(recentItem));
						}
					});
				}

				const { newItems, existingItems } = splitItemsByExistence(store, result);
				if (newItems.length > 0)
				{
					store.commit('add', {
						actionName,
						data: {
							recentItemList: newItems,
						},
					});
				}

				if (existingItems.length > 0)
				{
					store.commit('update', {
						actionName,
						data: {
							recentItemList: existingItems,
						},
					});
				}
			},

			/**
			 * @function recentModel/setFromLocalDatabase
			 * @param {MessengerStore<RecentMessengerModel>} store
			 * @param {Array<RecentModelState>} payload
			 */
			setFromLocalDatabase: (store, payload) => {
				return store.dispatch('set', {
					itemList: payload,
					actionName: 'setFromLocalDatabase',
				});
			},

			/**
			 * @function recentModel/delete
			 * @param {MessengerStore<RecentMessengerModel>} store
			 * @param {RecentModelActionParams['recentModel/delete']} payload
			 */
			delete: (store, payload) => {
				const existingItem = store.state.collection[payload.id];
				if (!existingItem)
				{
					return;
				}
				const actionName = payload.actionName || 'delete';

				store.commit('deleteIdFromNestedIdCollection', { data: { id: existingItem.id }, actionName });

				store.commit('delete', {
					actionName,
					data: {
						id: existingItem.id,
					},
				});
			},

			/**
			 * @function recentModel/deleteFromModel
			 * @param {MessengerStore<RecentMessengerModel>} store
			 * @param {RecentModelActionParams['recentModel/deleteFromModel']} payload
			 */
			deleteFromModel: async (store, payload) => {
				const existingItem = store.state.collection[payload.id];
				if (!existingItem)
				{
					return;
				}
				const actionName = payload.actionName || 'deleteFromModel';

				await store.dispatch('delete', { id: existingItem.id, actionName });
			},

			/**
			 * Takes off a row a draft holds, and only such a row: a row that earned a message of its
			 * own is an ordinary row of the list and an emptied draft says nothing about it.
			 *
			 * @function recentModel/deleteDraftRow
			 * @param {MessengerStore<RecentMessengerModel>} store
			 * @param {RecentModelActionParams['recentModel/deleteDraftRow']} payload
			 */
			deleteDraftRow: async (store, payload) => {
				const { dialogId } = payload;
				const existingItem = store.state.collection[dialogId];
				if (existingItem?.options?.draftRow !== true)
				{
					return;
				}

				// No actionName of its own here: `delete` substitutes 'delete', the only name
				// RecentWriter.deleteRouter lets through.
				await store.dispatch('delete', { id: existingItem.id });
			},

			/**
			 * @function recentModel/hideByRecentConfigTabs
			 * @param {MessengerStore<RecentMessengerModel>} store
			 * @param {RecentModelActionParams['recentModel/hideByRecentConfigTabs']} payload
			 */
			hideByRecentConfigTabs: (store, payload) => {
				const { id, fromSections } = payload;
				const existingItem = store.state.collection[id];
				if (!existingItem)
				{
					return;
				}

				if (!Type.isArrayFilled(fromSections))
				{
					return;
				}

				const parentChatId = payload.parentChatId ?? ROOT_PARENT_CHAT_ID;

				fromSections.forEach((recentSection) => {
					if (!RecentSectionValues.has(recentSection))
					{
						logger.error('RecentModel.hideByRecentConfigTabs invalid section:', recentSection);

						return;
					}

					store.commit('deleteFromNestedIdCollection', {
						actionName: 'hideByRecentConfigTabs',
						data: {
							recentSection,
							id,
							parentChatId,
						},
					});

					hideFromTopLevelIfNeeded(store, recentSection, id, parentChatId, 'hideByRecentConfigTabs');
				});
			},

			/**
			 * @function recentModel/update
			 * @param {MessengerStore<RecentMessengerModel>} store
			 * @param {RecentModelActionParams['recentModel/update']} payload
			 */
			update: (store, payload) => {
				/** @type {Array<Partial<RecentModelState>>} */
				const result = [];

				if (Type.isArray(payload))
				{
					payload.forEach((recentItem) => {
						if (Type.isPlainObject(recentItem))
						{
							result.push(normalize(recentItem));
						}
					});
				}

				if (result.length === 0)
				{
					return;
				}

				const existingItems = [];
				result.forEach((item) => {
					const existingItem = store.state.collection[item.id];

					if (!existingItem)
					{
						return;
					}

					existingItems.push({
						fields: item,
					});
				});

				if (existingItems.length === 0)
				{
					return;
				}

				store.commit('update', {
					actionName: 'update',
					data: {
						recentItemList: existingItems,
					},
				});
			},

			/** @function recentModel/readAllChats */
			readAllChats: (store) => {
				const openlinesIdCollection = getSectionSet(store.state, RecentTab.openlines) ?? new Set();
				const recentItemList = Object.values(store.state.collection)
					.filter((recentItem) => {
						return recentItem.unread === true && !openlinesIdCollection.has(recentItem.id);
					})
					.map((recentItem) => ({
						fields: {
							id: recentItem.id,
							unread: false,
						},
					}))
				;

				if (!Type.isArrayFilled(recentItemList))
				{
					return;
				}

				store.commit('update', {
					actionName: 'readAllChats',
					data: {
						recentItemList,
					},
				});
			},

			/** @function recentModel/readByRecentSection */
			readByRecentSection: (store, payload) => {
				const { recentSection, parentChatId = null } = payload;
				const idsToUnread = collectIdsForReadByRecentSection(store, recentSection, parentChatId);
				const recentItemList = buildUnreadUpdateList(store.state.collection, idsToUnread);

				if (!Type.isArrayFilled(recentItemList))
				{
					return;
				}

				store.commit('update', {
					actionName: 'readByRecentSection',
					data: {
						recentItemList,
					},
				});
			},

			/**
			 * @function recentModel/like
			 * @param {MessengerStore<RecentMessengerModel>} store
			 * @param {RecentModelActionParams['recentModel/like']} payload
			 */
			like: (store, payload) => {
				const { id, messageId, liked } = payload;

				const existingItem = store.state.collection[id];
				if (!existingItem)
				{
					return;
				}

				if (
					!(Type.isUndefined(messageId) && liked === false)
					&& existingItem.message.id !== Number(messageId)
				)
				{
					return;
				}

				store.commit('update', {
					actionName: 'like',
					data: {
						recentItemList: [{ fields: { id, liked } }],
					},
				});
			},

			/**
			 * Writes the read status of the last message into the known rows whose `message` or `ownMessage`
			 * has the id of the fact. Goes straight to the mutation: `update` runs a partial message through
			 * normalize, which moves the dates of the row to "now" and drops its subtitle icon.
			 * Creates no rows and commits nothing when no status changes.
			 *
			 * @function recentModel/updateMessageStatus
			 * @param {MessengerStore<RecentMessengerModel>} store
			 * @param {RecentModelActionParams['recentModel/updateMessageStatus']} payload
			 */
			updateMessageStatus: (store, payload) => {
				const { collection } = store.state;
				const recentItemList = [];

				groupMessageStatusByRow(collection, payload).forEach((statusByMessageId, id) => {
					const fields = buildMessageStatusFields(collection[id], statusByMessageId);
					if (fields)
					{
						recentItemList.push({ fields: { id, ...fields } });
					}
				});

				if (recentItemList.length === 0)
				{
					return;
				}

				store.commit('update', {
					actionName: 'update',
					data: {
						recentItemList,
					},
				});
			},
		},
		mutations: {
			/**
			 * Accumulates dialogIds into nestedIdCollection for the given recentSection and parentChatId.
			 * @param state
			 * @param {MutationPayload<{recentSection: string, itemIds: string[], parentChatId?: number}>} payload
			 */
			setNestedIdCollection: (state, payload) => {
				logger.warn('RecentModel.setNestedIdCollection', payload);
				const { recentSection, itemIds, parentChatId = ROOT_PARENT_CHAT_ID } = payload.data;
				const set = ensureSectionSet(state, recentSection, parentChatId);
				itemIds.forEach((id) => set.add(id));
			},

			/**
			 * Replaces the Set for the given recentSection and parentChatId entirely.
			 * @param state
			 * @param {MutationPayload<{recentSection: string, itemIds: string[], parentChatId?: number}>} payload
			 */
			storeNestedIdCollection: (state, payload) => {
				logger.warn('RecentModel.storeNestedIdCollection', payload);
				const { recentSection, itemIds, parentChatId = ROOT_PARENT_CHAT_ID } = payload.data;
				if (!state.nestedIdCollection[parentChatId])
				{
					state.nestedIdCollection[parentChatId] = {};
				}

				state.nestedIdCollection[parentChatId][recentSection] = new Set(itemIds);
			},

			/**
			 * Removes a dialogId from the Set for the given recentSection and parentChatId.
			 * @param state
			 * @param {MutationPayload<{recentSection: string, id: string, parentChatId?: number}>} payload
			 */
			deleteFromNestedIdCollection: (state, payload) => {
				logger.warn('RecentModel.deleteFromNestedIdCollection', payload);
				const { recentSection, id, parentChatId = ROOT_PARENT_CHAT_ID } = payload.data;
				getSectionSet(state, recentSection, parentChatId)?.delete(id);
			},

			/**
			 * Removes a dialogId from all tabs across all parentChatId levels.
			 * @param state
			 * @param {MutationPayload<{id: string}>} payload
			 */
			deleteIdFromNestedIdCollection: (state, payload) => {
				logger.warn('RecentModel.deleteIdFromNestedIdCollection', payload);
				const { id } = payload.data;
				for (const level of Object.values(state.nestedIdCollection))
				{
					for (const set of Object.values(level))
					{
						set.delete(id);
					}
				}
			},

			/**
			 * @param state
			 * @param {MutationPayload<RecentAddData, RecentAddActions>} payload
			 */
			add: (state, payload) => {
				logger.warn('RecentModel.add', payload);

				const {
					recentItemList,
				} = payload.data;

				recentItemList.forEach((item) => {
					state.collection[item.fields.id] = {
						...recentDefaultElement,
						...item.fields,
					};
				});
			},

			/**
			 * @param state
			 * @param {MutationPayload<RecentUpdateData, RecentUpdateActions>} payload
			 */
			update: (state, payload) => {
				logger.warn('RecentModel.update', payload);
				const {
					recentItemList,
				} = payload.data;

				recentItemList.forEach((item) => {
					const currentElement = state.collection[item.fields.id];

					item.fields.message = { ...currentElement?.message, ...item.fields.message };
					item.fields.options = { ...currentElement?.options, ...item.fields.options };

					state.collection[item.fields.id] = {
						...state.collection[item.fields.id],
						...item.fields,
					};
				});
			},

			/**
			 * @param state
			 * @param {MutationPayload<RecentDeleteData, RecentDeleteActions>} payload
			 */
			delete: (state, payload) => {
				const { id } = payload.data;
				logger.warn('RecentModel.delete', id);
				delete state.collection[id];
			},
		},
	};

	/**
	 * @param {object} state
	 * @param {string} recentSection
	 * @param {number} [parentChatId]
	 * @returns {Set<string>|undefined}
	 */
	function getSectionSet(state, recentSection, parentChatId = ROOT_PARENT_CHAT_ID)
	{
		return state.nestedIdCollection[parentChatId]?.[recentSection];
	}

	/**
	 * Base set the filter of the tab is applied to, resolved by the composition of that tab.
	 *
	 * A tab with a section of its own keeps reading that section at the top level: the union
	 * drops the chats lifted there from a nested section, and such a tab has to keep them.
	 * A composite tab has no section of its own and takes the very union its list is built
	 * from, so the filtered set stays a subset of what the list shows.
	 *
	 * @param {MessengerStore<RecentMessengerModel>} store
	 * @param {string|undefined} ownSection
	 * @param {Set<string>} sections
	 * @param {number} parentChatId
	 * @returns {Set<string>}
	 */
	function getFilterBaseIdCollection(store, ownSection, sections, parentChatId)
	{
		if (parentChatId !== ROOT_PARENT_CHAT_ID)
		{
			const nestedIds = new Set();
			for (const section of sections)
			{
				getSectionSet(store.state, section, parentChatId)?.forEach((dialogId) => nestedIds.add(dialogId));
			}

			return nestedIds;
		}

		if (ownSection !== undefined)
		{
			return getSectionSet(store.state, ownSection, ROOT_PARENT_CHAT_ID) ?? new Set();
		}

		return store.getters.getRootUnionIdCollection(sections);
	}

	/**
	 * Dispatches to the right id collector based on parentChatId semantics.
	 * @param {object} store
	 * @param {string} recentSection
	 * @param {?number} parentChatId
	 * @returns {Set<string>}
	 */
	function collectIdsForReadByRecentSection(store, recentSection, parentChatId)
	{
		if (parentChatId === null || Type.isUndefined(parentChatId))
		{
			return collectIdsFromAllBuckets(store.state, recentSection);
		}

		if (parentChatId === ROOT_PARENT_CHAT_ID)
		{
			return collectIdsFromRootBucket(store.state, recentSection);
		}

		return collectIdsFromSubtree(store, recentSection, parentChatId);
	}

	/**
	 * Every recent id of recentSection across all parent buckets.
	 * @param {object} state
	 * @param {string} recentSection
	 * @returns {Set<string>}
	 */
	function collectIdsFromAllBuckets(state, recentSection)
	{
		const ids = new Set();
		for (const bucketKey of Object.keys(state.nestedIdCollection))
		{
			const set = state.nestedIdCollection[bucketKey]?.[recentSection];
			if (set)
			{
				set.forEach((id) => ids.add(id));
			}
		}

		return ids;
	}

	/**
	 * Recent ids of recentSection only in the top-level bucket.
	 * @param {object} state
	 * @param {string} recentSection
	 * @returns {Set<string>}
	 */
	function collectIdsFromRootBucket(state, recentSection)
	{
		const ids = new Set();
		const set = getSectionSet(state, recentSection, ROOT_PARENT_CHAT_ID);
		if (set)
		{
			set.forEach((id) => ids.add(id));
		}

		return ids;
	}

	/**
	 * Recent ids for the parentChatId subtree filtered by recentSection. Mirrors the backend
	 * ChatAncestorFilter that applies typeCondition to every subtree level — without this filter
	 * we would clear chats from other sections under the same parent (e.g. collabChat/calendar
	 * when reading the task subtab).
	 *
	 * Note: server starts the subtree filter at depth=1, so the entry chat is never cleared
	 * on the backend. We mirror that and only clear the entry's dialogId locally when it
	 * itself belongs to the requested section.
	 *
	 * The traversal is bounded by SUBTREE_MAX_DEPTH: the same bound the counters clear uses.
	 * Without it a recent item deeper than the server's ChatTreeScope would lose its unread flag
	 * while its counter stays untouched, which leaves the list contradicting the badges.
	 * @param {object} store
	 * @param {string} recentSection
	 * @param {number} parentChatId
	 * @returns {Set<string>}
	 */
	function collectIdsFromSubtree(store, recentSection, parentChatId)
	{
		const ids = new Set();

		const entryCounter = store.rootGetters['counterModel/getByChatId'](parentChatId);
		if (entryCounter && store.rootGetters['counterModel/belongsToRecentSection'](entryCounter, recentSection))
		{
			const entryDialogId = store.rootGetters['dialoguesModel/getByChatId'](parentChatId)?.dialogId;
			if (entryDialogId)
			{
				ids.add(entryDialogId);
			}
		}

		const subtreeChatIds = new Set([parentChatId]);
		const descendants = store.rootGetters['counterModel/getDescendantChatIds'](parentChatId, SUBTREE_MAX_DEPTH);
		descendants.forEach((id) => subtreeChatIds.add(id));

		for (const chatId of subtreeChatIds)
		{
			const set = store.state.nestedIdCollection[chatId]?.[recentSection];
			if (set)
			{
				set.forEach((id) => ids.add(id));
			}
		}

		return ids;
	}

	/**
	 * Maps recent ids to the mutation payload that flips unread to false.
	 * @param {Record<string, RecentModelState>} collection
	 * @param {Set<string>} idsToUnread
	 * @returns {Array<{fields: {id: string, unread: false}}>}
	 */
	function buildUnreadUpdateList(collection, idsToUnread)
	{
		return [...idsToUnread]
			.map((id) => collection[id])
			.filter((item) => item && item.unread === true)
			.map((item) => ({
				fields: {
					id: item.id,
					unread: false,
				},
			}));
	}

	/**
	 * Keeps the facts of the rows the collection holds, with a positive message id and a status of the server.
	 * A later fact on the same message of a row overrides an earlier one.
	 * @param {Record<string, RecentModelState>} collection
	 * @param {RecentModelActionParams['recentModel/updateMessageStatus']} facts
	 * @returns {Map<string, Map<number, string>>} statuses by message id, by the id of the row
	 */
	function groupMessageStatusByRow(collection, facts)
	{
		const statusByRow = new Map();
		if (!Type.isArray(facts))
		{
			return statusByRow;
		}

		facts.forEach((fact) => {
			if (!Type.isPlainObject(fact))
			{
				return;
			}

			const id = String(fact.id);
			const messageId = Number(fact.messageId);
			if (
				!Type.isPlainObject(collection[id])
				|| !Number.isInteger(messageId)
				|| messageId <= 0
				|| !ServerMessageStatusValues.has(fact.status)
			)
			{
				return;
			}

			if (!statusByRow.has(id))
			{
				statusByRow.set(id, new Map());
			}
			statusByRow.get(id).set(messageId, fact.status);
		});

		return statusByRow;
	}

	/**
	 * The server marks a message as read once and for good: `received` of the message whose `delivered` the row
	 * already shows is a stale answer, collected before the read pull of the same message and applied after it.
	 * A new message id, an error and a message being sent under its uuid are no downgrade.
	 * @param {object|null|undefined} currentMessage
	 * @param {{id: unknown, status: unknown}|null|undefined} incomingMessage
	 * @returns {boolean}
	 */
	function isMessageStatusDowngrade(currentMessage, incomingMessage)
	{
		if (!Type.isPlainObject(currentMessage) || !Type.isPlainObject(incomingMessage))
		{
			return false;
		}

		const currentId = Number(currentMessage.id);

		return currentId > 0
			&& Number(incomingMessage.id) === currentId
			&& currentMessage.status === MessageStatus.delivered
			&& incomingMessage.status === MessageStatus.received
		;
	}

	/**
	 * The fields of the mutation `update` that change the status of `message` and `ownMessage` of the row.
	 * The mutation merges `message` into the current one, `ownMessage` is replaced, so it goes whole.
	 * A fact that downgrades the status of the same message gives no field.
	 * @param {RecentModelState} recentItem
	 * @param {Map<number, string>} statusByMessageId
	 * @returns {Partial<RecentModelState>|null} null when no status changes
	 */
	function buildMessageStatusFields(recentItem, statusByMessageId)
	{
		const fields = {};

		const { message } = recentItem;
		const messageStatus = statusByMessageId.get(Number(message?.id));
		if (
			!Type.isUndefined(messageStatus)
			&& message.status !== messageStatus
			&& !isMessageStatusDowngrade(message, { id: message.id, status: messageStatus })
		)
		{
			fields.message = { status: messageStatus };
		}

		const { ownMessage } = recentItem;
		const ownMessageStatus = Type.isPlainObject(ownMessage)
			? statusByMessageId.get(Number(ownMessage.id))
			: undefined
		;
		if (
			!Type.isUndefined(ownMessageStatus)
			&& ownMessage.status !== ownMessageStatus
			&& !isMessageStatusDowngrade(ownMessage, { id: ownMessage.id, status: ownMessageStatus })
		)
		{
			fields.ownMessage = { ...ownMessage, status: ownMessageStatus };
		}

		return Object.keys(fields).length > 0 ? fields : null;
	}

	/**
	 * @param {object} state
	 * @param {string} recentSection
	 * @param {number} [parentChatId]
	 * @returns {Set<string>}
	 */
	function ensureSectionSet(state, recentSection, parentChatId = ROOT_PARENT_CHAT_ID)
	{
		if (!state.nestedIdCollection[parentChatId])
		{
			state.nestedIdCollection[parentChatId] = {};
		}

		if (!state.nestedIdCollection[parentChatId][recentSection])
		{
			state.nestedIdCollection[parentChatId][recentSection] = new Set();
		}

		return state.nestedIdCollection[parentChatId][recentSection];
	}

	/**
	 * Whether the draft carries text the user typed. A draft of the edit and the quote modes keeps no
	 * text of its own, and a reply whose text is whitespace only says nothing either: neither creates
	 * the row nor holds it. The one predicate of the feature - the service of the row asks it, and the
	 * read of the row states for the convergence repeats it in SQL.
	 *
	 * @param {?string} text
	 * @returns {boolean}
	 */
	function isDraftTextFilled(text)
	{
		return Type.isStringFilled(text) && !ObjectUtils.isStringFullSpace(text);
	}

	/**
	 * Whether a draft may hold the row of this chat at all. The scope is the one the feature was
	 * given: a chat the model still knows, see isChatOutsideDraftRow. The other point
	 * of the hold, the convergence of the local state with the server page, asks the same predicate.
	 *
	 * The mark options.draftRow is not read: every row with a draft that has text is held, not only
	 * the rows this feature created.
	 *
	 * The getters come from the caller: it asks over the whole set of a section, and a getter of the
	 * store is no cached value - every read of store.rootGetters runs the getter anew.
	 *
	 * @param {function(string): ?DraftModelState} getDraftById
	 * @param {function(string): ?DialoguesModelState} getDialogById
	 * @param {string} id
	 * @returns {boolean}
	 */
	function isRowHeldByDraft(getDraftById, getDialogById, id)
	{
		if (!isDraftTextFilled(getDraftById(id)?.text))
		{
			return false;
		}

		return !isChatOutsideDraftRow(getDialogById(id));
	}

	/**
	 * Whether the chat is out of the scope of the feature: a draft neither creates a row of it nor
	 * holds one. The one predicate of the scope - the service of the row, the hold of the first page
	 * and the convergence ask it.
	 *
	 * The type alone does not tell the chat: a dialogue the client has met only through the list
	 * carries the default element, a plain chat with the role of a guest, until the data of the chat
	 * itself arrives. The server tells an open line, a task chat and a channel by its sections as
	 * well, so they are read too - the ones of recentConfig and, when the caller has them, the ones
	 * the table of the sections keeps. The role is read for a channel alone: a plain chat with the
	 * role of the default element is the chat of the ticket, not a guest.
	 *
	 * @param {?DialoguesModelState} dialog
	 * @param {Array<string>} [storedSections] the sections the table keeps for the chat
	 * @returns {boolean}
	 */
	function isChatOutsideDraftRow(dialog, storedSections = [])
	{
		if (!dialog || TypesOutsideDraftHold.has(dialog.type))
		{
			return true;
		}

		const configSections = dialog.recentConfig?.sections;
		if (
			hasSectionOf(configSections, SectionsOutsideDraftHold)
			|| hasSectionOf(storedSections, SectionsOutsideDraftHold)
		)
		{
			return true;
		}

		const isChannel = ChannelDialogTypes.has(dialog.type)
			|| hasSectionOf(configSections, ChannelSections)
			|| hasSectionOf(storedSections, ChannelSections)
		;

		return isChannel && dialog.role === UserRole.guest;
	}

	/**
	 * @param {?Array<string>} sections
	 * @param {Set<string>} sectionSet
	 * @returns {boolean}
	 */
	function hasSectionOf(sections, sectionSet)
	{
		return Type.isArray(sections) && sections.some((section) => sectionSet.has(section));
	}

	/**
	 * The ids of the page plus the ids the section already holds for a chat the user keeps unsent text
	 * in. The first page replaces the set of the section entirely, and a chat held by a draft is no
	 * row of the server feed: the page says nothing about it.
	 *
	 * Only the top level is held: the row the feature creates lives there, and a nested set is the
	 * composition of a collab, which the draft of a chat says nothing about. The showcase of the open
	 * channels holds nothing either: it is ordered by the date of the message, and a draft neither
	 * puts a row there nor keeps one.
	 *
	 * @param {MessengerStore<RecentMessengerModel>} store
	 * @param {Array<string>} itemIds
	 * @param {string} recentSection
	 * @param {number} parentChatId
	 * @returns {Array<string>}
	 */
	function withRowsHeldByDraft(store, itemIds, recentSection, parentChatId)
	{
		if (parentChatId !== ROOT_PARENT_CHAT_ID || recentSection === RecentTab.openChannel)
		{
			return itemIds;
		}

		const sectionSet = getSectionSet(store.state, recentSection, parentChatId);
		if (!sectionSet || sectionSet.size === 0)
		{
			return itemIds;
		}

		const pageIds = new Set(itemIds);
		const heldIds = [];
		const getDraftById = store.rootGetters['draftModel/getById'];
		const getDialogById = store.rootGetters['dialoguesModel/getById'];
		sectionSet.forEach((id) => {
			if (pageIds.has(id))
			{
				return;
			}

			if (isRowHeldByDraft(getDraftById, getDialogById, id))
			{
				heldIds.push(id);
			}
		});

		if (heldIds.length === 0)
		{
			return itemIds;
		}

		return [...itemIds, ...heldIds];
	}

	/**
	 * The items of a first page, the note options.draftReturn of an element the page brings into the
	 * top level of its section narrowed by that section: the set of the section and its row in
	 * b_im_recent_section are the server's now, and an emptied draft may take off neither. A note that
	 * names no other section is taken off. The narrowed note goes with the item through `set` and
	 * reaches the database the way the note itself did.
	 *
	 * The server never sends the note, the local database brings it back the way it was kept: an item
	 * that carries a note of its own is a page read from the database, not a word of the server, and
	 * is left as it is.
	 *
	 * @param {MessengerStore<RecentMessengerModel>} store
	 * @param {Array<object>} itemList
	 * @param {string} recentSection
	 * @param {number} parentChatId
	 * @returns {Array<object>}
	 */
	function withDraftReturnReleased(store, itemList, recentSection, parentChatId)
	{
		if (parentChatId !== ROOT_PARENT_CHAT_ID && !SectionsWithTopLevelPropagation.has(recentSection))
		{
			return itemList;
		}

		return itemList.map((item) => {
			if (!Type.isPlainObject(item) || (Type.isPlainObject(item.options) && 'draftReturn' in item.options))
			{
				return item;
			}

			const draftReturn = store.state.collection[String(item.id || item.dialogId)]?.options?.draftReturn;
			if (!Type.isPlainObject(draftReturn) || !draftReturn.sections.includes(recentSection))
			{
				return item;
			}

			const sections = draftReturn.sections.filter((section) => section !== recentSection);
			const storedSections = draftReturn.storedSections.filter((section) => section !== recentSection);

			return {
				...item,
				options: {
					...item.options,
					draftReturn: sections.length > 0 ? { ...draftReturn, sections, storedSections } : null,
				},
			};
		});
	}

	/**
	 * The short form writes no item through `set`, so the notes the full page takes off on the way
	 * stay on its rows. A row the page names is a row of the server feed: its options.draftRow is
	 * taken off as a message of its own would do it, and its options.draftReturn is narrowed by the
	 * section the same way `withDraftReturnReleased` does it.
	 *
	 * @param {MessengerStore<RecentMessengerModel>} store
	 * @param {Array<string>} knownIds
	 * @param {string} recentSection
	 * @param {number} parentChatId
	 * @returns {Array<{id: string, options: object}>}
	 */
	function getDraftNotesReleasedByShape(store, knownIds, recentSection, parentChatId)
	{
		const releasesDraftReturn = parentChatId === ROOT_PARENT_CHAT_ID
			|| SectionsWithTopLevelPropagation.has(recentSection);

		const releasedItems = [];
		knownIds.forEach((id) => {
			const options = store.state.collection[id]?.options;
			if (!Type.isPlainObject(options))
			{
				return;
			}

			const releasedOptions = {};
			if (options.draftRow === true)
			{
				releasedOptions.draftRow = false;
			}

			const { draftReturn } = options;
			if (releasesDraftReturn && Type.isPlainObject(draftReturn) && draftReturn.sections.includes(recentSection))
			{
				const sections = draftReturn.sections.filter((section) => section !== recentSection);
				const storedSections = draftReturn.storedSections.filter((section) => section !== recentSection);
				releasedOptions.draftReturn = sections.length > 0 ? { ...draftReturn, sections, storedSections } : null;
			}

			if (Object.keys(releasedOptions).length > 0)
			{
				releasedItems.push({ id, options: releasedOptions });
			}
		});

		return releasedItems;
	}

	/**
	 * If the given section requires top-level propagation and parentChatId is nested,
	 * commits an additional setNestedIdCollection for ROOT_PARENT_CHAT_ID.
	 * @param {object} store
	 * @param {string} recentSection
	 * @param {string[]} itemIds
	 * @param {number} parentChatId
	 * @param {string} actionName
	 */
	function propagateToTopLevelIfNeeded(store, recentSection, itemIds, parentChatId, actionName)
	{
		if (parentChatId <= ROOT_PARENT_CHAT_ID || !SectionsWithTopLevelPropagation.has(recentSection))
		{
			return;
		}

		store.commit('setNestedIdCollection', {
			actionName,
			data: {
				recentSection,
				itemIds,
				parentChatId: ROOT_PARENT_CHAT_ID,
			},
		});
	}

	/**
	 * @param {object} store
	 * @param {string} recentSection
	 * @param {string} id
	 * @param {number} parentChatId
	 * @param {string} actionName
	 */
	function hideFromTopLevelIfNeeded(store, recentSection, id, parentChatId, actionName)
	{
		if (parentChatId <= ROOT_PARENT_CHAT_ID || !SectionsWithTopLevelPropagation.has(recentSection))
		{
			return;
		}

		store.commit('deleteFromNestedIdCollection', {
			actionName,
			data: {
				recentSection,
				id,
				parentChatId: ROOT_PARENT_CHAT_ID,
			},
		});
	}

	/**
	 * @param {string} tab
	 * @returns {string}
	 */
	function getNavigationTabId(tab)
	{
		if (NavigationTabByRecentTab[tab])
		{
			return NavigationTabByRecentTab[tab];
		}

		return tab;
	}

	function checkUploadingState(store, recentItem)
	{
		const existingItem = store.state.collection[recentItem.id];
		if (!existingItem)
		{
			return;
		}

		if (recentItem.message?.uuid && recentItem.message?.uuid === existingItem.element?.uploadingState?.message?.id)
		{
			recentItem.uploadingState = null;
		}
	}

	function splitItemsByExistence(store, items)
	{
		const newItems = [];
		const existingItems = [];

		items.forEach((recentItem) => {
			const existingItem = store.state.collection[recentItem.id];
			if (existingItem)
			{
				// if we already got chat, we should not update it
				// with default user chat (unless it's an accepted invitation)
				const defaultUserElement = (
					recentItem.options
					&& recentItem.options.defaultUserRecord
					&& !recentItem.invitation?.isActive
				);

				if (defaultUserElement)
				{
					return;
				}

				// The read status of the same message only rises: `message` is merged into the current one by
				// the mutation, so it goes without its status; `ownMessage` is replaced whole, so it takes the current.
				let fields = recentItem;
				if (isMessageStatusDowngrade(existingItem.message, fields.message))
				{
					const message = { ...fields.message };
					delete message.status;
					fields = { ...fields, message };
				}

				if (isMessageStatusDowngrade(existingItem.ownMessage, fields.ownMessage))
				{
					const ownMessage = { ...fields.ownMessage, status: existingItem.ownMessage.status };
					fields = { ...fields, ownMessage };
				}

				existingItems.push({
					fields,
				});
			}
			else
			{
				newItems.push({
					fields: recentItem,
				});
			}
		});

		return { newItems, existingItems };
	}

	/**
	 * @param {MessengerStore<RecentMessengerModel>['rootGetters']} rootGetters
	 * @returns {(a: RecentModelState, b: RecentModelState) => number}
	 */
	const sortByAggregatedActivityDateWithPinned = (rootGetters) => (a, b) => {
		if (!a.pinned && b.pinned)
		{
			return 1;
		}

		if (a.pinned && !b.pinned)
		{
			return -1;
		}

		return compareByAggregatedActivityDate(a, b, rootGetters);
	};

	/**
	 * @desc Whether a row is pinned in the given folder. The set of a folder is keyed by chatId while
	 * a row is addressed by dialogId, so the key is resolved through the dialog - the O(1) direction
	 * of the pair. A row with no chat of its own keeps chatId 0 and is no member of a folder.
	 *
	 * The resolution is done here and not by the predicate the recent services share: that one lives
	 * in the controller layer, and a model may not depend on it.
	 * @param {number} folderId
	 * @param {MessengerStore<RecentMessengerModel>['rootGetters']} rootGetters
	 * @returns {(recentItem: RecentModelState) => boolean}
	 */
	const folderPinPredicate = (folderId) => (rootGetters) => (recentItem) => {
		const chatId = rootGetters['dialoguesModel/getById'](recentItem.id)?.chatId;
		if (!Type.isNumber(chatId) || chatId === 0)
		{
			return false;
		}

		return rootGetters['folderPinModel/isPinned'](folderId, chatId);
	};

	/**
	 * @desc Pinned first by the set of the given folder, then by the very comparison the default
	 * sorter ends with, so a page ordered by either of them agrees with the other on everything but
	 * the pin. Whether a list has a folder-scoped source of the pin at all is decided by the caller:
	 * a list without one passes no sorter and keeps sortByAggregatedActivityDateWithPinned.
	 *
	 * The predicate is resolved once per ordering, not per comparison.
	 * @param {number} folderId
	 * @param {MessengerStore<RecentMessengerModel>['rootGetters']} rootGetters
	 * @returns {(a: RecentModelState, b: RecentModelState) => number}
	 */
	const sortByAggregatedActivityDateWithFolderPin = (folderId) => (rootGetters) => {
		const isPinned = folderPinPredicate(folderId)(rootGetters);

		return (a, b) => {
			const aPinned = isPinned(a);
			const bPinned = isPinned(b);
			if (aPinned !== bPinned)
			{
				return aPinned ? -1 : 1;
			}

			return compareByAggregatedActivityDate(a, b, rootGetters);
		};
	};

	/**
	 * @param {MessengerStore<RecentMessengerModel>['rootGetters']} rootGetters
	 * @returns {(a: RecentModelState, b: RecentModelState) => number}
	 */
	const sortByAggregatedActivityDate = (rootGetters) => (a, b) => {
		return compareByAggregatedActivityDate(a, b, rootGetters);
	};

	/**
	 * @desc Descending activity date with a deterministic tie breaker. Both sorters share it: a
	 * difference between them would itself reorder the list between the pages built by each.
	 * @param {RecentModelState} a
	 * @param {RecentModelState} b
	 * @param {MessengerStore<RecentMessengerModel>['rootGetters']} rootGetters
	 * @returns {number}
	 */
	const compareByAggregatedActivityDate = (a, b, rootGetters) => {
		const difference = getLastActivityDate(b, rootGetters) - getLastActivityDate(a, rootGetters);

		return difference === 0 ? compareByIdDesc(a, b) : difference;
	};

	/**
	 * @desc Reproduces the tie breaker of the server. `Recent::getRecent` sorts its result by
	 * `['PINNED' => SORT_DESC, 'MESSAGE' => SORT_DESC, 'ID' => SORT_DESC]`, where `ID` is the
	 * dialogId, and `array_multisort` compares with SORT_REGULAR: two numeric ids compare as
	 * numbers, anything else compares as strings. Without a tie breaker the order of rows with the
	 * same activity date is the insertion order, so the local first page disagrees with the server
	 * wave and the list is reordered the moment the wave arrives.
	 * @param {RecentModelState} a
	 * @param {RecentModelState} b
	 * @returns {number}
	 */
	const compareByIdDesc = (a, b) => {
		const first = String(a.id);
		const second = String(b.id);

		if (NUMERIC_DIALOG_ID.test(first) && NUMERIC_DIALOG_ID.test(second))
		{
			return Number(second) - Number(first);
		}

		if (first === second)
		{
			return 0;
		}

		return first < second ? 1 : -1;
	};

	/**
	 * @returns {(a: RecentModelState, b: RecentModelState) => number}
	 */
	const sortListByMessageDate = () => (a, b) => {
		if (a.message?.date && b.message?.date)
		{
			const timestampA = new Date(a.message.date).getTime();
			const timestampB = new Date(b.message.date).getTime();

			return timestampB - timestampA;
		}

		return 0;
	};

	/**
	 * @returns {number}
	 */
	const sortByLastActivityDateOnly = (a, b) => {
		if (a.lastActivityDate && b.lastActivityDate)
		{
			const timestampA = new Date(a.lastActivityDate).getTime();
			const timestampB = new Date(b.lastActivityDate).getTime();

			return timestampB - timestampA;
		}

		return 0;
	};

	/**
	 * @param {RecentModelState} item
	 * @param {MessengerStore<RecentMessengerModel>['rootGetters']} [rootGetters]
	 * @returns {Date}
	 */
	const getLastActivityDate = (item, rootGetters = null) => {
		const getTime = (date) => date?.getTime() || new Date(0).getTime();

		const recentLastActivityDate = item.lastActivityDate;
		const recentMessageDate = item.message?.date;

		let recent = recentMessageDate;
		const isChannel = DialogHelper.createByDialogId(item.id)?.isChannel;
		const shouldUseActivityDate = Type.isDate(recentLastActivityDate) && recentLastActivityDate > recentMessageDate;

		if (isChannel && shouldUseActivityDate)
		{
			recent = recentLastActivityDate;
		}

		const draftDate = rootGetters?.['draftModel/getById'](item.id)?.lastActivityDate;
		const uploadingDate = item.uploadingState?.lastActivityDate;

		return new Date(Math.max(
			getTime(draftDate),
			getTime(uploadingDate),
			getTime(recent),
		));
	};

	module.exports = {
		recentModel,
		RecentSectionValues,
		isDraftTextFilled,
		isChatOutsideDraftRow,
		sortByAggregatedActivityDateWithPinned,
		sortByAggregatedActivityDateWithFolderPin,
		getLastActivityDate,
	};
});
