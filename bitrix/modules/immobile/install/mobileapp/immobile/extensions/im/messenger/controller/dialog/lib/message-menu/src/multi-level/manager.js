/**
 * @module im/messenger/controller/dialog/lib/message-menu/src/multi-level/manager
 */
jn.define('im/messenger/controller/dialog/lib/message-menu/src/multi-level/manager', (require, exports, module) => {
	const { Type } = require('type');
	const { MessageMenuActionType, MessageMenuSectionId } = require('im/messenger/const');
	const { Feature } = require('im/messenger/lib/feature');
	const { ChatPermission } = require('im/messenger/lib/permission-manager');
	const { ReactionAssetsManager } = require('im/messenger/lib/reaction-assets-manager');
	const { getLoggerWithContext } = require('im/messenger/lib/logger');

	const {
		DialogMessageContextMenu,
		buildReadInfoNextMenu,
	} = require('im/messenger/controller/dialog/lib/message-menu/src/context/default');
	const { MessageMultiMenuView } = require('im/messenger/controller/dialog/lib/message-menu/src/multi-level/view');
	const { ReadInfoMenuData } = require('im/messenger/controller/dialog/lib/message-menu/src/read-info-menu-data');

	/**
	 * @param {?DialogView} view
	 * @return {boolean}
	 */
	function isReadInfoDynamicUpdateAvailable(view)
	{
		return (
			Feature.isPopupMenuIconStackSupported
			&& Type.isFunction(view?.isUpdateMenuItemsForMessageSupported)
			&& view.isUpdateMenuItemsForMessageSupported()
		);
	}

	/**
	 * @implements {IMultiLevelMessageMenuManager}
	 * @class MultiLevelMessageMenuManager
	 */
	class MultiLevelMessageMenuManager
	{
		/** @type {Record<string, (actionHelper: IMessageMenuActionHelper) => void>} */
		#handlers = {};
		/** @type {Record<string, (menu: IMessageMenuView, actionHelper: IMessageMenuActionHelper) => void>} */
		#actions = {};
		/** @type {Record<string, MessageContextMenuSectionItem>} */
		#sections = {};
		/** @type {IMessageMenuActionHelper} */
		actionHelper = null;
		#readInfoUpdatePromise = null;
		#pendingReadInfoRefresh = false;
		#pendingReadInfoPage = false;
		#readInfoGeneration = 0;
		#isActive = true;
		#isReadInfoRowShown = false;
		#readInfoMenuDataFactory;

		/**
		 * @param {MessageMenuActionHelper} actionHelper
		 * @param {DialogLocator} dialogLocator
		 * @param {() => DialoguesModelState} getDialog
		 * @param {MultiLevelMessageMenuManagerOptions} [options]
		 */
		constructor(actionHelper, dialogLocator, getDialog, options = {})
		{
			this.actionHelper = actionHelper;
			this.dialogLocator = dialogLocator;
			this.getDialog = getDialog;
			this.#readInfoMenuDataFactory = options.readInfoMenuDataFactory
				?? ((params) => new ReadInfoMenuData(params));

			/** @type {DialogConfigurator} */
			this.configurator = this.dialogLocator.get('configurator');

			this.logger = getLoggerWithContext('dialog--message-menu', this);
		}

		get handlers()
		{
			return this.#handlers;
		}

		get actions()
		{
			return this.#actions;
		}

		get sections()
		{
			return this.#sections;
		}

		/**
		 * @param {Record<string, MessageContextMenuSectionItem>} sections
		 */
		set sections(sections)
		{
			this.#sections = sections;
		}

		/**
		 * @returns {MessagesModelState}
		 */
		get messageModel()
		{
			return this.actionHelper.messageModel;
		}

		deactivate()
		{
			this.#isActive = false;
			this.#readInfoGeneration++;
			this.#pendingReadInfoRefresh = false;
			this.#pendingReadInfoPage = false;
		}

		async registerActionsHandlers()
		{
			this.#handlers = await this.getActionHandlers();
		}

		async registerActions()
		{
			this.#actions = await this.getActions();
		}

		async registerSections()
		{
			this.sections = await this.getSection();
		}

		async registerErrorMenuSections()
		{
			this.sections = await this.getErrorMenuSection();
		}

		async registerSendingMenuSection()
		{
			this.sections = await this.getSendingMenuSection();
		}

		/**
		 * @returns {Promise<DialogWidgetMessageMultiLevelMenu>}
		 */
		async createMenu()
		{
			await this.registerActions();
			await this.registerActionsHandlers();
			await this.registerSections();

			const tree = await this.getOrderedActionTree();

			const view = new MessageMultiMenuView();

			await this.#addReaction(view);
			void this.prepareReadInfoData(tree);

			this.#buildMenuItems(tree, view);

			return view.toDialogWidgetMessageMenu();
		}

		/**
		 * @desc Loads read-info data (read date for 1-1, list rows with the first avatars) for the row.
		 * On builds with the skeleton support the menu opens instantly and the data arrives with a native
		 * items update. Older builds receive a non-clickable static row from the local state because their
		 * shown menu cannot be updated after the network response.
		 * @param {Array<string|MessageContextTreeSectionNode>} tree
		 * @return {Promise<void>}
		 */
		prepareReadInfoData(tree)
		{
			this.actionHelper.readInfoMenuData = null;
			this.#isReadInfoRowShown = false;

			// contexts that never render the row (copilot, ai-assistant) must not pay for its REST warm-up
			if (!this.#treeContainsAction(tree, MessageMenuActionType.readInfo))
			{
				return Promise.resolve();
			}

			const readInfoMenuData = this.#readInfoMenuDataFactory({
				messageModel: this.actionHelper.messageModel,
				dialogModel: this.actionHelper.dialogModel,
			});
			// The row is built into the menu by the same predicate a tick later, so its value here
			// tells whether the shown menu will have the row at all.
			this.#isReadInfoRowShown = readInfoMenuData.isVisible();

			if (this.#isReadInfoSkeletonAvailable())
			{
				this.actionHelper.readInfoMenuData = readInfoMenuData;
				if (!readInfoMenuData.isVisible())
				{
					return Promise.resolve();
				}

				readInfoMenuData.setSkeletonMode(true);

				return this.#refreshReadInfoRowAfterPrepare(readInfoMenuData, this.#readInfoGeneration);
			}

			if (!readInfoMenuData.isVisible())
			{
				return Promise.resolve();
			}

			readInfoMenuData.setStaticMode(true);
			this.actionHelper.readInfoMenuData = readInfoMenuData;

			return Promise.resolve();
		}

		/**
		 * @desc Dynamic row ids must be registered before the native tap dispatcher can resolve them.
		 * @param {ReadInfoListItemData[]} items
		 */
		#registerReadInfoRowHandlers(items)
		{
			const rowHandler = this.#handlers[MessageMenuActionType.readInfoUser];
			if (!rowHandler)
			{
				return;
			}

			items.forEach((itemData) => {
				this.#handlers[itemData.actionId] = rowHandler;
			});
		}

		/**
		 * @return {boolean}
		 */
		#isReadInfoSkeletonAvailable()
		{
			return isReadInfoDynamicUpdateAvailable(this.dialogLocator.get('view'));
		}

		/**
		 * @desc Second phase of the skeleton flow: the data is loaded while the menu is already shown,
		 * then the read-info row is rebuilt and pushed to the native menu by the item id.
		 * @param {ReadInfoMenuData} readInfoMenuData
		 * @param {number} generation
		 */
		async #refreshReadInfoRowAfterPrepare(readInfoMenuData, generation)
		{
			await readInfoMenuData.prepare();
			if (!this.#isGenerationActive(generation))
			{
				return;
			}

			readInfoMenuData.setSkeletonMode(false);
			this.#registerReadInfoRowHandlers(readInfoMenuData.getListItemsData());
			const item = this.#buildReadInfoRowItem();
			if (this.#isReadInfoRowGone(item) && this.#hideMenu())
			{
				return;
			}

			try
			{
				await this.#syncReadInfoRootItem(item);
			}
			catch (error)
			{
				this.logger.error('#refreshReadInfoRowAfterPrepare update error', error);
			}
		}

		loadNextReadInfoPage(parentItemId, parentItemSectionCode = null)
		{
			const readInfoMenuData = this.actionHelper.readInfoMenuData;
			const view = this.dialogLocator.get('view');
			if (
				parentItemId !== MessageMenuActionType.readInfo
				|| (
					parentItemSectionCode !== null
					&& parentItemSectionCode !== MessageMenuSectionId.dialogReadInfo
				)
				|| !readInfoMenuData?.isClickable()
				|| !Type.isFunction(view?.isUpdateNextMenuForMessageSupported)
				|| !view.isUpdateNextMenuForMessageSupported()
				|| !this.#isActive
			)
			{
				return Promise.resolve();
			}

			this.#pendingReadInfoPage = true;

			return this.#drainReadInfoUpdates();
		}

		refreshReadInfo()
		{
			const readInfoMenuData = this.actionHelper.readInfoMenuData;
			const view = this.dialogLocator.get('view');
			if (
				!readInfoMenuData
				|| !this.#isActive
				|| !Type.isFunction(view?.isUpdateMenuItemsForMessageSupported)
				|| !view.isUpdateMenuItemsForMessageSupported()
			)
			{
				return Promise.resolve();
			}

			this.#pendingReadInfoRefresh = true;

			return this.#drainReadInfoUpdates();
		}

		#drainReadInfoUpdates()
		{
			if (this.#readInfoUpdatePromise)
			{
				return this.#readInfoUpdatePromise;
			}

			const generation = this.#readInfoGeneration;
			this.#readInfoUpdatePromise = this.#processReadInfoUpdates(generation).finally(() => {
				this.#readInfoUpdatePromise = null;
			});

			return this.#readInfoUpdatePromise;
		}

		async #processReadInfoUpdates(generation)
		{
			let preferReadInfoPage = false;
			/* eslint-disable no-await-in-loop */
			while (
				this.#isGenerationActive(generation)
				&& (this.#pendingReadInfoRefresh || this.#pendingReadInfoPage)
			)
			{
				const shouldLoadReadInfoPage = this.#pendingReadInfoPage
					&& (!this.#pendingReadInfoRefresh || preferReadInfoPage);
				if (shouldLoadReadInfoPage)
				{
					this.#pendingReadInfoPage = false;
					preferReadInfoPage = false;
					await this.#loadNextReadInfoPage(generation);
				}
				else
				{
					this.#pendingReadInfoRefresh = false;
					preferReadInfoPage = true;
					await this.#refreshReadInfo(generation);
				}
			}
			/* eslint-enable no-await-in-loop */
		}

		async #loadNextReadInfoPage(generation)
		{
			const readInfoMenuData = this.actionHelper.readInfoMenuData;
			const view = this.dialogLocator.get('view');
			try
			{
				const items = await readInfoMenuData.loadNextPage();
				if (!this.#isGenerationActive(generation))
				{
					return;
				}

				if (items.length === 0)
				{
					// The whole page may have been spent on deduplication: the source drops viewers
					// already shown among the reactors. The list did not grow, so no new end-reached
					// event will come — we ask for the following page ourselves, while the source
					// still has duplicates left to explain such a page.
					this.#pendingReadInfoPage = this.#pendingReadInfoPage
						|| (readInfoMenuData.hasMoreListRowsToLoad() && readInfoMenuData.hasDeduplicationBudget());

					return;
				}
				this.#registerReadInfoRowHandlers(items);
				const nextMenu = buildReadInfoNextMenu(readInfoMenuData, items);
				await view.updateNextMenuForMessage(
					this.messageModel.id,
					MessageMenuActionType.readInfo,
					nextMenu,
					'append',
					MessageMenuSectionId.dialogReadInfo,
				);
			}
			catch (error)
			{
				this.logger.error('loadNextReadInfoPage error', error);
			}
		}

		async #refreshReadInfo(generation)
		{
			const readInfoMenuData = this.actionHelper.readInfoMenuData;
			try
			{
				await readInfoMenuData.refreshLoadedPages();
				if (!this.#isGenerationActive(generation))
				{
					return;
				}

				this.#registerReadInfoRowHandlers(readInfoMenuData.getListItemsData());
				const view = this.dialogLocator.get('view');
				const item = this.#buildReadInfoRowItem();
				if (this.#isReadInfoRowGone(item) && this.#hideMenu())
				{
					return;
				}

				const nextMenu = buildReadInfoNextMenu(readInfoMenuData);
				await this.#syncReadInfoRootItem(item);

				if (
					this.#isGenerationActive(generation)
					&& nextMenu
					&& view.isUpdateNextMenuForMessageSupported()
				)
				{
					await view.updateNextMenuForMessage(
						this.messageModel.id,
						MessageMenuActionType.readInfo,
						nextMenu,
						'replace',
						MessageMenuSectionId.dialogReadInfo,
					);
				}
			}
			catch (error)
			{
				this.logger.error('refreshReadInfo error', error);
			}
		}

		#buildReadInfoRowItem()
		{
			const rowView = new MessageMultiMenuView();
			this.invokeAction(MessageMenuActionType.readInfo, rowView, {
				sectionCode: MessageMenuSectionId.dialogReadInfo,
			});

			return rowView.actionListItems[0] ?? null;
		}

		/**
		 * @desc Updates the audience row in the shown menu. The set of rows never changes: the native
		 * update matches a shown item by (id, sectionCode) and inserts nothing that was missing when the
		 * menu was built. A row hidden at that moment appears only on the next opening (AC-015), a shown
		 * one is updated in place.
		 * @param {?DialogWidgetMessageMenuItem} item
		 * @return {Promise<void>}
		 */
		async #syncReadInfoRootItem(item)
		{
			if (!item)
			{
				return;
			}

			const view = this.dialogLocator.get('view');
			await view.updateMenuItemsForMessage(this.messageModel.id, [item]);
		}

		/**
		 * @desc The shown row has neither views nor reactions left. There is nothing to remove it with:
		 * the update matches a shown item and never changes the set of rows, so the row would keep its
		 * old counter and open a list that no longer exists.
		 * @param {?DialogWidgetMessageMenuItem} item
		 * @return {boolean}
		 */
		#isReadInfoRowGone(item)
		{
			return this.#isReadInfoRowShown && !item;
		}

		/**
		 * @desc Closes the shown menu when it cannot be brought to an actual state. The native answers
		 * with the menuHide event and the controller releases the manager, but the updates stop right
		 * away — there is no reason to wait for the answer. A build without the native close keeps the
		 * previous behaviour: there is nothing to close the menu with.
		 * @return {boolean}
		 */
		#hideMenu()
		{
			const view = this.dialogLocator.get('view');
			if (
				!Type.isFunction(view?.isHideMenuForMessageSupported)
				|| !view.isHideMenuForMessageSupported()
			)
			{
				return false;
			}

			this.deactivate();
			view.hideMenuForMessage();

			return true;
		}

		#isGenerationActive(generation)
		{
			return this.#isActive && generation === this.#readInfoGeneration;
		}

		/**
		 * @param {Array<string|MessageContextTreeSectionNode>} tree
		 * @param {string} actionType
		 * @return {boolean}
		 */
		#treeContainsAction(tree, actionType)
		{
			return tree.some((node) => {
				if (node === actionType)
				{
					return true;
				}

				return Type.isArray(node?.children) && this.#treeContainsAction(node.children, actionType);
			});
		}

		/**
		 * @return {Promise<DialogWidgetMessageMultiLevelMenu>}
		 */
		async createErrorMenu()
		{
			await this.registerActions();
			await this.registerActionsHandlers();
			await this.registerErrorMenuSections();

			const tree = await this.getOrderedErrorActionTree();

			const view = new MessageMultiMenuView();

			this.#buildMenuItems(tree, view);

			return view.toDialogWidgetMessageMenu();
		}

		/**
		 * @return {Promise<DialogWidgetMessageMultiLevelMenu>}
		 */
		async createSendingMenu()
		{
			await this.registerActions();
			await this.registerActionsHandlers();
			await this.registerSendingMenuSection();

			const tree = await this.getOrderedSendingActionTree();

			const view = new MessageMultiMenuView();

			this.#buildMenuItems(tree, view);

			return view.toDialogWidgetMessageMenu();
		}

		/**
		 * @param {Array<string|MessageContextTreeSectionNode>} tree
		 * @param {IMessageMultiMenuView} view
		 * @param {?string} [sectionId]
		 * @param {boolean} [isRootLevel]
		 */
		#buildMenuItems(tree, view, sectionId = null, isRootLevel = true)
		{
			try
			{
				tree.forEach((node) => {
					if (this.isRootSectionItem(isRootLevel, node))
					{
						const sectionItem = this.invokeSection(node.sectionId);
						view.addSection(sectionItem);
						this.#buildMenuItems(node.children, view, node.sectionId, false);
					}
					else if (this.isSubSectionItem(node))
					{
						const subMenuView = new MessageMultiMenuView();
						const sectionItem = this.invokeSection(node.sectionId);
						subMenuView.addSection(sectionItem);

						this.#buildMenuItems(node.children, subMenuView, node.sectionId, false);

						if (subMenuView.actionListItems.length === 0)
						{
							return;
						}

						this.invokeAction(node.nextMenuActionType, view, {
							sectionCode: sectionId,
							nextMenu: subMenuView.toDialogWidgetMessageNextMenu(),
						});
					}
					else if (this.isActionItem(node))
					{
						const sectionCode = sectionId || '';

						this.invokeAction(node, view, { sectionCode });
					}
				});
			}
			catch (error)
			{
				this.logger.error('#buildMenuItems catch:', error);
			}
		}

		/**
		 * @param {boolean} isRootLevel
		 * @param {string|MessageContextTreeSectionNode} node
		 * @return {boolean}
		 */
		isRootSectionItem(isRootLevel, node)
		{
			return isRootLevel
				&& Type.isPlainObject(node)
				&& Type.isStringFilled(node.sectionId)
				&& Type.isArrayFilled(node.children);
		}

		/**
		 * @param {string|MessageContextTreeSectionNode} node
		 * @return {boolean}
		 */
		isSubSectionItem(node)
		{
			return Type.isPlainObject(node)
				&& Type.isStringFilled(node.nextMenuActionType)
				&& Array.isArray(node.children);
		}

		/**
		 * @param {string|MessageContextTreeSectionNode} node
		 * @return {boolean}
		 */
		isActionItem(node)
		{
			return Type.isStringFilled(node);
		}

		/**
		 * @param {number} [messageId]
		 * @return {Promise<Record<string, (menu: IMessageMenuView, actionHelper: IMessageMenuActionHelper) => void>>}
		 */
		async getActions(messageId = this.messageModel.id)
		{
			const baseController = this.#createBaseMessageContextMenuControllerByMessageId();
			const contextController = await this.#createMessageContextMenuControllerByMessageId(messageId);

			return {
				...contextController.getActions(),
				...baseController.getActions(),
			};
		}

		/**
		 * @param {number} [messageId]
		 * @return {Promise<Record<string, (actionHelper: IMessageMenuActionHelper) => void>>}
		 */
		async getActionHandlers(messageId = this.messageModel.id)
		{
			const baseController = this.#createBaseMessageContextMenuControllerByMessageId();
			const contextController = await this.#createMessageContextMenuControllerByMessageId(messageId);

			return {
				...baseController.getActionHandlers(),
				...contextController.getActionHandlers(),
			};
		}

		/**
		 * @param {number} [messageId]
		 * @return {Promise<(string|object)[]>}
		 */
		async getOrderedActionTree(messageId = this.messageModel.id)
		{
			const contextController = await this.#createMessageContextMenuControllerByMessageId(messageId);

			return contextController.getOrderedActionTree(this.actionHelper);
		}

		/**
		 * @param {number} [messageId]
		 * @return {Promise<(string|object)[]>}
		 */
		async getOrderedErrorActionTree(messageId = this.messageModel.id)
		{
			const contextController = await this.#createMessageContextMenuControllerByMessageId(messageId);

			return contextController.getOrderedErrorActionTree();
		}

		/**
		 * @param {number} [messageId]
		 * @return {Promise<(string|object)[]>}
		 */
		async getOrderedSendingActionTree(messageId = this.messageModel.id)
		{
			const contextController = await this.#createMessageContextMenuControllerByMessageId(messageId);

			return contextController.getOrderedSendingActionTree();
		}

		/**
		 * @param {number} [messageId]
		 * @return {Promise<Record<string, MessageContextMenuSectionItem>>}
		 */
		async getSection(messageId = this.messageModel.id)
		{
			const contextController = await this.#createMessageContextMenuControllerByMessageId(messageId);

			return contextController.getSection();
		}

		/**
		 * @param {number} [messageId]
		 * @return {Promise<Record<string, MessageContextMenuSectionItem>>}
		 */
		async getErrorMenuSection(messageId = this.messageModel.id)
		{
			const contextController = await this.#createMessageContextMenuControllerByMessageId(messageId);

			return contextController.getErrorMenuSection();
		}

		/**
		 * @param {number} [messageId]
		 * @return {Promise<Record<string, MessageContextMenuSectionItem>>}
		 */
		async getSendingMenuSection(messageId = this.messageModel.id)
		{
			const contextController = await this.#createMessageContextMenuControllerByMessageId(messageId);

			return contextController.getSendingMenuSection();
		}

		/**
		 * @return {IMessageContextMenu}
		 */
		#createBaseMessageContextMenuControllerByMessageId()
		{
			const baseContextMenuController = new DialogMessageContextMenu({
				getDialog: this.getDialog,
				relatedEntity: this.configurator.getRelatedEntity(),
			});

			baseContextMenuController.setDialogLocator(this.dialogLocator);

			return baseContextMenuController;
		}

		/**
		 * @param {number} messageId
		 * @return {Promise<IMessageContextMenu>}
		 */
		async #createMessageContextMenuControllerByMessageId(messageId)
		{
			const MessageContextMenuControllerClass = await this.configurator
				.getMessageContextMenuControllerClassByMessageId(messageId)
			;

			const contextMenuController = new MessageContextMenuControllerClass({
				getDialog: this.getDialog,
				relatedEntity: this.configurator.getRelatedEntity(),
			});

			if (contextMenuController instanceof DialogMessageContextMenu)
			{
				contextMenuController.setDialogLocator(this.dialogLocator);
			}

			return contextMenuController;
		}

		/**
		 * @return {Promise<{ reactions: Array<ReactionData|LegacyReactionData>, isMoreAvailable: boolean }>}
		 */
		async #getReactionsAssets()
		{
			const dialog = this.getDialog();
			const allowedReactions = Type.isNil(dialog) ? null : ChatPermission.getAllowedReactions(dialog);

			return ReactionAssetsManager.getInstance().getMessageMenuReactions(allowedReactions);
		}

		/**
		 * @param {IMessageMultiMenuView} view
		 */
		async #addReaction(view)
		{
			const { reactions, isMoreAvailable } = await this.#getReactionsAssets();
			if (this.actionHelper.isPossibleReact() && Type.isArrayFilled(reactions))
			{
				if (Feature.isReactionsV2Enabled && isMoreAvailable)
				{
					view.setMoreReactionsSetting?.(true);
				}
				reactions.forEach((reaction) => {
					view.addReaction(reaction);
				});
			}
		}

		/**
		 * @param {string} actionId
		 * @param {MessageMenuActionTapParams} params
		 */
		invokeActionHandler(actionId, params)
		{
			return this.handlers[actionId]?.(this.actionHelper, { actionId, ...params });
		}

		/**
		 * @param {string} actionId
		 * @param {IMessageMultiMenuView} view
		 * @param {object} options
		 */
		invokeAction(actionId, view, options)
		{
			return this.actions[actionId]?.(view, this.actionHelper, options);
		}

		/**
		 * @param {string} sectionId
		 * @return {MessageContextMenuSectionItem}
		 */
		invokeSection(sectionId)
		{
			return this.sections?.[sectionId];
		}
	}

	module.exports = { MultiLevelMessageMenuManager, isReadInfoDynamicUpdateAvailable };
});
