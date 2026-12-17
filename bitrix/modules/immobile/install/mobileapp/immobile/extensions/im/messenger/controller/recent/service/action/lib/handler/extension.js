/**
 * @module im/messenger/controller/recent/service/action/lib/handler
 */
jn.define('im/messenger/controller/recent/service/action/lib/handler', (require, exports, module) => {
	const { Type } = require('type');
	const { UserProfile } = require('user-profile');
	const { Loc } = require('im/messenger/loc');
	const {
		OpenlineStatus,
		ROOT_PARENT_CHAT_ID,
	} = require('im/messenger/const');
	const { Feature } = require('im/messenger/lib/feature');
	const { MessengerParams } = require('im/messenger/lib/params');
	const { MessengerNotifier } = require('im/messenger/lib/ui/notification/messenger-notifier');
	const { openDialog } = require('im/messenger/controller/recent/service/select/lib/opener');
	const { serviceLocator } = require('im/messenger/lib/di/service-locator');
	const { ChatDeletionOrigin, ChatDeletionReason } = require('im/messenger/application/lib/chat-deletion-manager');
	const { FolderCreate } = require('im/messenger/controller/folder/create');
	const { FolderSelector } = require('im/messenger/controller/folder/selector');
	const { FolderComposition } = require('im/messenger/controller/recent/service/lib/folder-composition');
	const { resolveFolderPinScope } = require('im/messenger/controller/recent/service/lib/folder-pin');

	const {
		RecentRest,
		ChatRest,
		UserRest,
	} = require('im/messenger/provider/rest');
	const {
		RecentDataProvider,
		ChatDataProvider,
	} = require('im/messenger/provider/data');
	const { RecentService, showPinLimitAlert } = require('im/messenger/provider/services/recent');

	/** @type {PinLimitPhraseCodes} */
	const PIN_LIMIT_PHRASES = Object.freeze({
		general: 'IMMOBILE_MESSENGER_CONTROLLER_RECENT_SERVICE_ACTION_PIN_ERROR_MAX_PINNED_V2',
		folder: 'IMMOBILE_MESSENGER_CONTROLLER_RECENT_SERVICE_ACTION_PIN_ERROR_MAX_PINNED_IN_FOLDER',
		project: 'IMMOBILE_MESSENGER_CONTROLLER_RECENT_SERVICE_ACTION_PIN_ERROR_MAX_PINNED_IN_PROJECT',
	});

	const { clone } = require('utils/object');

	require('im/messenger/provider/services/openline');

	/**
	 * @param {MessengerCoreStore} store
	 * @param {string} id
	 * @return {?RecentModelState}
	 */
	function getRecentItemById(store, id)
	{
		return store.getters['recentModel/getById'](id);
	}

	/**
	 * @param {MessengerCoreStore} store
	 * @param {string} id
	 * @return {?DialoguesModelState}
	 */
	function getDialogById(store, id)
	{
		return clone(store.getters['dialoguesModel/getById'](id));
	}

	/**
	 * @param {MessengerCoreStore} store
	 * @param {string} id
	 * @return {?CounterModelState}
	 */
	function getCounterStateById(store, id)
	{
		const dialog = store.getters['dialoguesModel/getById'](id);
		if (!dialog)
		{
			return null;
		}

		return clone(store.getters['counterModel/getByChatId'](dialog.chatId));
	}

	/**
	 * Recent actions pass dialogId as itemId, while FolderService expects numeric chatId.
	 *
	 * @param {MessengerCoreStore} store
	 * @param {string} itemId
	 * @return {?number}
	 */
	function resolveChatIdForFolderSelector(store, itemId)
	{
		const dialog = store.getters['dialoguesModel/getById'](itemId);
		if (Type.isNumber(dialog?.chatId))
		{
			return dialog.chatId;
		}

		const chatId = Number(itemId);
		if (Number.isInteger(chatId) && chatId > 0)
		{
			return chatId;
		}

		return null;
	}

	/**
	 * @param {MessengerCoreStore} store
	 * @return {boolean}
	 */
	function hasPersonalFolders(store)
	{
		return store.getters['folderModel/getPersonalFolders']().length > 0;
	}

	/**
	 * @desc Swipe actions are a direct user action: the call is marked so it goes through an
	 * active coalescing scope and the response stays immediate.
	 * @param {RecentLocator} recentLocator
	 */
	function renderRecent(recentLocator)
	{
		recentLocator.get('render')?.renderInstant({ force: true });
	}

	/**
	 * Writes the pin of a row inside the scope the gesture was made in: the pin set of the folder the
	 * list stands in, or the general flag of the row when it stands in none. A rollback goes through
	 * the same call with the same folder, so a failed request takes the pin back from the very state
	 * it marked.
	 *
	 * A write to the pin set leaves recentModel untouched, so the subscription of the tab enqueues
	 * nothing: the row joins the render queue here.
	 *
	 * @param {{store: MessengerCoreStore, recentLocator: RecentLocator}} deps
	 * @param {{itemId: string, folderId: ?number}} target
	 * @param {boolean} pinned
	 * @return {Promise<void>}
	 */
	async function applyPinInScope({ store, recentLocator }, { itemId, folderId }, pinned)
	{
		if (folderId === null)
		{
			await store.dispatch('recentModel/update', [{ id: itemId, pinned }]);
			renderRecent(recentLocator);

			return;
		}

		const chatId = store.getters['dialoguesModel/getById'](itemId)?.chatId;
		if (!Type.isNumber(chatId) || chatId === 0)
		{
			// a row with no chat of its own is no member of a folder
			return;
		}

		await store.dispatch(pinned ? 'folderPinModel/add' : 'folderPinModel/delete', { folderId, chatId });

		const recentItem = getRecentItemById(store, itemId);
		if (recentItem)
		{
			recentLocator.get('render')?.upsertItems([recentItem]);
		}

		renderRecent(recentLocator);
	}

	/**
	 * Recent sections of the tab an action was made on. A tab with a section of its own reports that
	 * section. A composite folder tab ("All") has none: its list is the union of the sections of the
	 * member folders, so the item leaves it only when it is taken from every one of them, and its
	 * counter is bound to the same set. The set is narrowed down to the sections the item really lies
	 * in, so the rollback returns it where it was and no further: a section of the composition is the
	 * section of another tab as well. A tab without a section and without a composition (a personal
	 * folder) gets an empty set, and the actions of the model leave the store untouched.
	 *
	 * @param {MessengerCoreStore} store
	 * @param {RecentLocator} recentLocator
	 * @param {RecentModelState} recentItem
	 * @return {Array<string>}
	 */
	function getRecentSectionsForTab(store, recentLocator, recentItem)
	{
		const recentSection = recentLocator.get('recentSection');
		if (Type.isStringFilled(recentSection))
		{
			return [recentSection];
		}

		const compositionSections = FolderComposition.getSectionsByTabId(recentLocator.get('id'));
		const parentChatId = recentLocator.get('parentChatId') ?? ROOT_PARENT_CHAT_ID;

		return store.getters['recentModel/getSectionsContainingItem'](recentItem.id, [parentChatId])
			.map((entry) => entry.recentSection)
			.filter((section) => compositionSections.has(section))
		;
	}

	/**
	 * Recent sections the item still lies in, grouped by the parent level: a chat lifted to the top
	 * level lies in a bucket of its own parent and in a root one, and both have to be restored.
	 *
	 * @param {MessengerCoreStore} store
	 * @param {string} itemId
	 * @param {Array<number>} parentChatIds
	 * @return {Map<number, Array<string>>}
	 */
	function getRecentSectionsByParentChatId(store, itemId, parentChatIds)
	{
		const sectionsByParentChatId = new Map();

		store.getters['recentModel/getSectionsContainingItem'](itemId, [...new Set(parentChatIds)])
			.forEach(({ parentChatId, recentSection }) => {
				const sections = sectionsByParentChatId.get(parentChatId) ?? [];
				sections.push(recentSection);
				sectionsByParentChatId.set(parentChatId, sections);
			})
		;

		return sectionsByParentChatId;
	}

	/**
	 * @param {MessengerCoreStore} store
	 * @param {Logger} logger
	 * @param {RecentLocator} recentLocator
	 * @param {string} itemId
	 * @param {boolean} shouldMute
	 */
	async function handleMute({ store, logger, recentLocator }, itemId, shouldMute)
	{
		const dialog = getDialogById(store, itemId);
		if (Type.isUndefined(dialog))
		{
			return;
		}

		const userId = MessengerParams.getUserId();
		const muteList = new Set(dialog.muteList);

		if (shouldMute)
		{
			muteList.add(userId);
		}
		else
		{
			muteList.delete(userId);
		}

		await store.dispatch('dialoguesModel/set', [{
			dialogId: itemId,
			muteList: [...muteList],
		}]);

		await store.dispatch('counterModel/setMuted', {
			chatId: dialog.chatId,
			isMuted: shouldMute,
		});

		try
		{
			await ChatRest.mute({ dialogId: itemId, shouldMute });
		}
		catch (error)
		{
			logger.error('Recent item mute error: ', error?.error?.() ?? error?.message);
			await store.dispatch('dialoguesModel/set', [dialog]);
			await store.dispatch('counterModel/setMuted', {
				chatId: dialog.chatId,
				isMuted: !shouldMute,
			});

			renderRecent(recentLocator);
		}
	}

	/**
	 * @param {{store: MessengerCoreStore, logger: Logger}} deps
	 * @param {string} itemId
	 * @returns {Promise<void>}
	 */
	async function handleDeleteChatFromRecentModel({ store, logger }, itemId)
	{
		const recentItem = getRecentItemById(store, itemId);
		if (Type.isNil(recentItem))
		{
			return;
		}

		const recentProvider = new RecentDataProvider();

		try
		{
			await recentProvider.deleteFromSource(RecentDataProvider.source.model, { dialogId: recentItem.id });
		}
		catch (error)
		{
			logger.error('handler delete recent item from model error: ', error);
		}
	}

	/**
	 * @param {{store: MessengerCoreStore, logger: Logger}} deps
	 * @param {string} itemId
	 * @returns {Promise<void>}
	 */
	async function handleFullDeleteChat({ store, logger }, itemId)
	{
		const recentItem = getRecentItemById(store, itemId);
		if (Type.isNil(recentItem))
		{
			return;
		}

		// Copy the chat coordinates as primitives BEFORE deletion so the announce does
		// not depend on the store object that delete() removes from the collection.
		const dialog = store.getters['dialoguesModel/getById'](recentItem.id);
		const snapshot = {
			chatId: dialog?.chatId,
			parentChatId: dialog?.parentChatId,
			chatType: dialog?.type,
		};
		// delete() clears the item from every bucket, so the rollback has to return it to every
		// section of every level it was in. Sections of a composition ("chat", "channel") have no
		// navigation tab of their own, so resolving the membership through the tab map loses them.
		const sectionsToRestore = getRecentSectionsByParentChatId(store, recentItem.id, [
			ROOT_PARENT_CHAT_ID,
			snapshot.parentChatId ?? ROOT_PARENT_CHAT_ID,
		]);
		const recentProvider = new RecentDataProvider();

		try
		{
			const chatProvider = new ChatDataProvider();
			await recentProvider.delete({ dialogId: recentItem.id });
			await chatProvider.delete({ dialogId: recentItem.id });

			// Data is removed here (with rollback above); only announce the UI close so
			// any open screen / project nested navigation is closed via the coordinator.
			// TODO: open child screens are not closed here — this path keeps its own
			// rollback and does not capture children. Route through ChatDeletionManager
			// .delete() once the rollback is reconciled to also close project children.
			serviceLocator.get('chat-deletion-manager').announceDeleted({
				dialogId: recentItem.id,
				chatId: snapshot.chatId,
				parentChatId: snapshot.parentChatId,
				chatType: snapshot.chatType,
				origin: ChatDeletionOrigin.local,
				reason: ChatDeletionReason.delete,
				shouldShowAlert: false,
				shouldSendDeleteAnalytics: false,
			});
		}
		catch (error)
		{
			logger.error('handler full delete chat error: ', error);
			await Promise.all([...sectionsToRestore].map(([parentChatId, sections]) => store.dispatch(
				'recentModel/setByRecentConfigTabs',
				{ sections, itemList: [recentItem], parentChatId },
			)));
		}
	}

	/**
	 * @desc The row leaves the list at once and comes back to every section it was in when the service
	 * refuses, including a refusal while the answer of the chat is still pending. A done action ends
	 * through the finalizer of the service.
	 * @param {{store: MessengerCoreStore, logger: Logger, recentLocator: RecentLocator}} deps
	 * @param {string} itemId
	 * @param {'skip' | 'spam' | 'finish'} action
	 * @returns {Promise<void>}
	 */
	async function handleOperatorClosing(deps, itemId, action)
	{
		const { store, logger, recentLocator } = deps;
		const dialog = getDialogById(store, itemId);
		if (Type.isNil(dialog))
		{
			return;
		}

		const recentItem = getRecentItemById(store, itemId);
		const sectionsToRestore = getRecentSectionsByParentChatId(store, itemId, [
			ROOT_PARENT_CHAT_ID,
			dialog.parentChatId ?? ROOT_PARENT_CHAT_ID,
		]);

		await handleDeleteChatFromRecentModel(deps, itemId);
		renderRecent(recentLocator);

		const service = serviceLocator.get('openline-service');
		let isDone = false;
		try
		{
			isDone = await service[action](itemId);
		}
		catch (error)
		{
			logger.error(`handler recent item operator ${action} error: `, error);
		}

		if (isDone)
		{
			await service.finalizeClosedChat(itemId);

			return;
		}

		if (Type.isNil(recentItem))
		{
			return;
		}

		await Promise.all([...sectionsToRestore].map(([parentChatId, sections]) => store.dispatch(
			'recentModel/setByRecentConfigTabs',
			{ sections, itemList: [recentItem], parentChatId },
		)));
		renderRecent(recentLocator);
	}

	const LegacyOperatorClosingRequest = {
		skip: (chatId) => RecentRest.skipOpenline(chatId),
		spam: (chatId) => RecentRest.spamOpenline(chatId),
		finish: (chatId) => RecentRest.finishOpenline(chatId),
	};

	/**
	 * @desc The path of the openline chat opened in the legacy WebView: only the row leaves the list,
	 * and a refused request does not bring it back.
	 * @param {{store: MessengerCoreStore, logger: Logger, recentLocator: RecentLocator}} deps
	 * @param {string} itemId
	 * @param {'skip' | 'spam' | 'finish'} action
	 * @returns {Promise<void>}
	 */
	async function handleLegacyOperatorClosing(deps, itemId, action)
	{
		const dialog = getDialogById(deps.store, itemId);
		if (Type.isNil(dialog))
		{
			return;
		}

		const { logger } = deps;
		try
		{
			await handleDeleteChatFromRecentModel(deps, itemId);
			await LegacyOperatorClosingRequest[action](dialog.chatId);
			await handleFullDeleteChat(deps, itemId);
		}
		catch (error)
		{
			logger.error(`handler recent item operator ${action} error: `, error);
		}
	}

	/** @type {RecentOperatorActions} */
	const LegacyOperatorActions = {
		answer: async ({ store, logger, recentLocator }, itemId) => {
			const recentItem = getRecentItemById(store, itemId);
			const dialog = getDialogById(store, itemId);
			const counterState = getCounterStateById(store, itemId);
			if (Type.isNil(dialog) || Type.isNil(recentItem) || Type.isNil(counterState))
			{
				return;
			}

			const { chatId } = dialog;
			await store.dispatch('counterModel/setList', {
				counterList: [{
					...counterState,
					counter: 0,
				}],
			});
			await store.dispatch('dialoguesModel/openlinesModel/update', {
				chatId,
				fields: { status: OpenlineStatus.work },
			});
			await store.dispatch('dialoguesModel/update', {
				dialogId: itemId,
				fields: {
					owner: MessengerParams.getUserId(),
				},
			});

			renderRecent(recentLocator);
			openDialog(itemId);

			try
			{
				await RecentRest.answerOpenline(chatId);
			}
			catch (error)
			{
				logger.error('handler recent item answer error: ', error);
				await store.dispatch('dialoguesModel/openlinesModel/update', {
					chatId,
					fields: { status: OpenlineStatus.new },
				});
				await store.dispatch('dialoguesModel/update', { dialogId: itemId, owner: 0 });

				renderRecent(recentLocator);
			}
		},
		skip: (deps, itemId) => handleLegacyOperatorClosing(deps, itemId, 'skip'),
		spam: (deps, itemId) => handleLegacyOperatorClosing(deps, itemId, 'spam'),
		finish: (deps, itemId) => handleLegacyOperatorClosing(deps, itemId, 'finish'),
	};

	/** @type {RecentOperatorActions} */
	const NativeOperatorActions = {
		answer: async ({ store, recentLocator }, itemId) => {
			const recentItem = getRecentItemById(store, itemId);
			const dialog = getDialogById(store, itemId);
			const counterState = getCounterStateById(store, itemId);
			if (Type.isNil(dialog) || Type.isNil(recentItem) || Type.isNil(counterState))
			{
				return;
			}

			await store.dispatch('counterModel/setList', {
				counterList: [{
					...counterState,
					counter: 0,
				}],
			});

			const answering = serviceLocator.get('openline-service').answer(itemId);
			renderRecent(recentLocator);
			openDialog(itemId);

			if (!(await answering))
			{
				renderRecent(recentLocator);
			}
		},
		skip: (deps, itemId) => handleOperatorClosing(deps, itemId, 'skip'),
		spam: (deps, itemId) => handleOperatorClosing(deps, itemId, 'spam'),
		finish: (deps, itemId) => handleOperatorClosing(deps, itemId, 'finish'),
	};

	/**
	 * @desc The native openline chat closes the session through the openline service. The flag is read
	 * on every action: the server may change it while the list is open.
	 * @returns {RecentOperatorActions}
	 */
	function getOperatorActions()
	{
		return Feature.isOpenlinesNativeDialogAvailable ? NativeOperatorActions : LegacyOperatorActions;
	}

	const handlers = {
		/**
		 * @param {{store: MessengerCoreStore, logger: Logger, recentLocator: RecentLocator}} deps
		 * @param {string} itemId
		 * @returns {Promise<void>}
		 */
		hide: async ({ store, recentLocator, logger }, itemId) => {
			const recentItem = getRecentItemById(store, itemId);
			if (Type.isUndefined(recentItem))
			{
				return;
			}
			const counterState = getCounterStateById(store, itemId);

			const counterChatId = Type.isPlainObject(counterState)
				? counterState.chatId
				: getDialogById(store, itemId)?.chatId
			;

			// A row of a colleague carries no chat of its own: it has either no dialogue at all, or a
			// dialogue whose chatId stays the default zero. Such a row has no chat counters, while the
			// row itself is still hidden by its dialogId.
			const hasCounterChat = Type.isNumber(counterChatId) && counterChatId > 0;
			const recentSections = getRecentSectionsForTab(store, recentLocator, recentItem);

			// before the row leaves the sets: the draft of the chat would otherwise put it back
			const recentService = new RecentService();
			recentService.markChatHidden(recentItem.id);
			await store.dispatch('recentModel/hideByRecentConfigTabs', {
				id: recentItem.id,
				fromSections: recentSections,
				parentChatId: recentLocator.get('parentChatId'),
			});
			if (hasCounterChat && Type.isPlainObject(counterState))
			{
				await store.dispatch('counterModel/delete', { chatIdList: [counterChatId] });
			}
			renderRecent(recentLocator);

			try
			{
				await RecentRest.hideChat({ dialogId: recentItem.id });
				if (hasCounterChat)
				{
					await serviceLocator.get('counters-update-system').deleteCountersByChatIdList([counterChatId]);
				}
			}
			catch (error)
			{
				logger.error('handler recent item hide error: ', error?.error?.() ?? error?.message);
				// Rollback of the optimistic hide: the item returns to the very sections it was taken from.
				recentService.unmarkChatHidden(recentItem.id);
				await store.dispatch('recentModel/setByRecentConfigTabs', {
					sections: recentSections,
					itemList: [recentItem],
					parentChatId: recentLocator.get('parentChatId'),
				});
				if (hasCounterChat && Type.isPlainObject(counterState))
				{
					await store.dispatch('counterModel/setList', { counterList: [counterState] });
				}
				renderRecent(recentLocator);
			}
		},

		/**
		 * @param {{store: MessengerCoreStore, logger: Logger}} deps
		 * @param {string} itemId
		 * @returns {Promise<void>}
		 */
		leave: async (deps, itemId) => {
			const { logger } = deps;
			try
			{
				await handleDeleteChatFromRecentModel(deps, itemId);
				await ChatRest.leave({ dialogId: itemId });
				await handleFullDeleteChat(deps, itemId);
			}
			catch (error)
			{
				logger.error('handler recent item leave error: ', error);
			}
		},

		/**
		 * @param {{store: MessengerCoreStore, logger: Logger, recentLocator: RecentLocator}} deps
		 * @param {string} itemId
		 * @returns {Promise<void>}
		 */
		pin: async ({ store, logger, recentLocator }, itemId) => {
			const folderId = resolveFolderPinScope(recentLocator);
			await applyPinInScope({ store, recentLocator }, { itemId, folderId }, true);

			try
			{
				await RecentRest.pinChat(itemId, folderId);
			}
			catch (error)
			{
				logger.error('handler recent item pin error: ', error);
				showPinLimitAlert(error, PIN_LIMIT_PHRASES);
				await applyPinInScope({ store, recentLocator }, { itemId, folderId }, false);
			}
		},

		/**
		 * @param {{store: MessengerCoreStore, logger: Logger, recentLocator: RecentLocator}} deps
		 * @param {string} itemId
		 * @returns {Promise<void>}
		 */
		unpin: async ({ store, logger, recentLocator }, itemId) => {
			const folderId = resolveFolderPinScope(recentLocator);
			await applyPinInScope({ store, recentLocator }, { itemId, folderId }, false);

			try
			{
				await RecentRest.unpinChat(itemId, folderId);
			}
			catch (error)
			{
				logger.error('handler recent item unpin error: ', error);
				await applyPinInScope({ store, recentLocator }, { itemId, folderId }, true);
			}
		},

		/**
		 * @param {{store: MessengerCoreStore, logger: Logger, recentLocator: RecentLocator}} deps
		 * @param {string} itemId
		 * @returns {Promise<void>}
		 */
		read: async ({ store, logger, recentLocator }, itemId) => {
			const recentItem = getRecentItemById(store, itemId);
			if (Type.isUndefined(recentItem))
			{
				return;
			}

			const counterState = getCounterStateById(store, itemId);

			if (!counterState)
			{
				return;
			}

			await store.dispatch('counterModel/setList', {
				counterList: [{
					...counterState,
					counter: 0,
				}],
			});
			await store.dispatch('recentModel/update', [{ id: itemId, unread: false }]);
			renderRecent(recentLocator);

			try
			{
				await RecentRest.readChat({ dialogId: itemId });
				await serviceLocator.get('counters-update-system').readChat(counterState.chatId);
			}
			catch (error)
			{
				logger.error('handler recent item read error: ', error?.error?.() ?? error?.message);
				await store.dispatch('counterModel/setList', {
					counterList: [{
						...counterState,
						counter: 0,
					}],
				});
				await store.dispatch('recentModel/update', [recentItem]);
				renderRecent(recentLocator);
			}
		},

		/**
		 * @param {{store: MessengerCoreStore, logger: Logger, recentLocator: RecentLocator}} deps
		 * @param {string} itemId
		 * @returns {Promise<void>}
		 */
		unread: async ({ store, logger, recentLocator }, itemId) => {
			const recentItem = getRecentItemById(store, itemId);
			if (Type.isUndefined(recentItem))
			{
				return;
			}

			const dialog = getDialogById(store, itemId);
			const counterState = getCounterStateById(store, itemId);
			await store.dispatch('counterModel/setMarkedAsUnread', {
				dialogId: itemId,
				recentSections: getRecentSectionsForTab(store, recentLocator, recentItem),
				isMarkedAsUnread: true,
			});

			const updatedCounterState = getCounterStateById(store, itemId);
			if (!updatedCounterState)
			{
				return;
			}

			await store.dispatch('recentModel/update', [{ id: itemId, unread: true }]);
			renderRecent(recentLocator);

			try
			{
				await RecentRest.unreadChat({ dialogId: itemId });
				await serviceLocator.get('counters-update-system').updateCounterState(updatedCounterState);
			}
			catch (error)
			{
				logger.error('handler recent item unread error: ', error?.error?.() ?? error?.message);
				await store.dispatch('recentModel/update', [recentItem]);
				if (counterState)
				{
					await store.dispatch('counterModel/setList', { counterList: [counterState] });
				}
				else if (Type.isNumber(dialog?.chatId))
				{
					await store.dispatch('counterModel/delete', { chatIdList: [dialog.chatId] });
				}
				renderRecent(recentLocator);
			}
		},

		/**
		 * @param {{store: MessengerCoreStore, logger: Logger, recentLocator: RecentLocator}} deps
		 * @param {string} itemId
		 * @returns {Promise<void>}
		 */
		mute: async (deps, itemId) => handleMute(deps, itemId, true),

		/**
		 * @param {{store: MessengerCoreStore, logger: Logger, recentLocator: RecentLocator}} deps
		 * @param {string} itemId
		 * @returns {Promise<void>}
		 */
		unmute: async (deps, itemId) => handleMute(deps, itemId, false),

		/**
		 * @param {*} _deps
		 * @param {string} itemId
		 * @returns {Promise<void>}
		 */
		inviteResend: async (_deps, itemId) => {
			try
			{
				await UserRest.resendInvite({ userId: itemId });
				MessengerNotifier.show({
					message: Loc.getMessage('IMMOBILE_MESSENGER_CONTROLLER_RECENT_SERVICE_ACTION_INVITE_RESEND_DONE'),
				});
			}
			catch (response)
			{
				if (response.status === 'error')
				{
					MessengerNotifier.show({
						message: response.errors.map((element) => element.message).join('. '),
					});
				}
			}
		},

		/**
		 * @param {{store: MessengerCoreStore, logger: Logger, recentLocator: RecentLocator}} deps
		 * @param {string} itemId
		 * @returns {Promise<void>}
		 */
		inviteCancel: async ({ store, logger, recentLocator }, itemId) => {
			const recentItem = getRecentItemById(store, itemId);
			if (Type.isUndefined(recentItem))
			{
				return;
			}

			await store.dispatch('recentModel/delete', { id: recentItem.id });
			renderRecent(recentLocator);

			try
			{
				await UserRest.cancelInvite({ userId: itemId });
			}
			catch (response)
			{
				if (response.status === 'error')
				{
					MessengerNotifier.show({
						message: response.errors.map((element) => element.message).join('. '),
					});
				}

				logger.error('handler recent item inviteCancel error: ', response);
				await store.dispatch('recentModel/update', [recentItem]);
				renderRecent(recentLocator);
			}
		},

		/**
		 * @param {*} _deps
		 * @param {string} itemId
		 * @returns {Promise<void>}
		 */
		profile: async (_deps, itemId) => {
			let ownerId = itemId;
			if (Type.isString(itemId))
			{
				const numId = Number(itemId);
				ownerId = Number.isNaN(numId) ? itemId : numId;
			}
			void UserProfile.open({
				ownerId,
				analyticsSection: 'im_messenger_recent_service_action_profile',
			});
		},

		/**
		 * @param {{store: MessengerCoreStore, logger: Logger, recentLocator: RecentLocator}} deps
		 * @param {string} itemId
		 * @returns {Promise<void>}
		 */
		operatorAnswer: (deps, itemId) => getOperatorActions().answer(deps, itemId),

		/**
		 * @param {{store: MessengerCoreStore, logger: Logger, recentLocator: RecentLocator}} deps
		 * @param {string} itemId
		 * @returns {Promise<void>}
		 */
		operatorSkip: (deps, itemId) => getOperatorActions().skip(deps, itemId),

		/**
		 * @param {{store: MessengerCoreStore, logger: Logger, recentLocator: RecentLocator}} deps
		 * @param {string} itemId
		 * @returns {Promise<void>}
		 */
		operatorSpam: (deps, itemId) => getOperatorActions().spam(deps, itemId),

		/**
		 * @param {{store: MessengerCoreStore, logger: Logger, recentLocator: RecentLocator}} deps
		 * @param {string} itemId
		 * @returns {Promise<void>}
		 */
		operatorFinish: (deps, itemId) => getOperatorActions().finish(deps, itemId),

		/**
		 * @param {{store: MessengerCoreStore, logger: Logger, recentLocator: RecentLocator}} deps
		 * @param {string} itemId
		 * @returns {Promise<void>}
		 */
		addToFolder: async ({ store, logger, subSection }, itemId) => {
			const chatId = resolveChatIdForFolderSelector(store, itemId);
			if (!Type.isNumber(chatId))
			{
				logger.error('addToFolder: cannot resolve chatId', itemId);

				return;
			}

			if (!hasPersonalFolders(store))
			{
				new FolderCreate({ initialChatIds: [itemId] }).openAsBottomSheet();

				return;
			}

			// The membership labels are sent by the selector: the tap only opens it, and the chat joins
			// or leaves a folder when the set of folders is saved there. The surface travels with the
			// call - the swipe of an item and its long tap are two entries of one action, and the
			// labels of the memberships are read by that difference.
			FolderSelector.open({
				chatId,
				dialogId: itemId,
				subSection,
				onComplete: () => {},
			});
		},
	};

	module.exports = { handlers };
});
