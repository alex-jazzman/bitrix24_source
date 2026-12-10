/* eslint no-undef: 0 */
/**
 * @module im/messenger/controller/dialog/lib/message-menu/controller
 */
jn.define('im/messenger/controller/dialog/lib/message-menu/controller', (require, exports, module) => {
	const { Type } = require('type');
	const { Haptics } = require('haptics');
	const { clone } = require('utils/object');
	const { debounce } = require('utils/function');

	const {
		EventType,
		OwnMessageStatus,
		MessageComponent,
		AiTasksStatusType,
		MessageType,
	} = require('im/messenger/const');
	const { Feature } = require('im/messenger/lib/feature');
	const { getLogger } = require('im/messenger/lib/logger');
	const { serviceLocator } = require('im/messenger/lib/di/service-locator');
	const { ChatPermission } = require('im/messenger/lib/permission-manager');
	const { MessageHelper } = require('im/messenger/lib/helper');

	const { MessageMenuActionHelper } = require('im/messenger/controller/dialog/lib/message-menu/src/message-action-helper');
	const { OneLevelMessageMenuManager } = require('im/messenger/controller/dialog/lib/message-menu/src/one-level/manager');
	const { MultiLevelMessageMenuManager } = require('im/messenger/controller/dialog/lib/message-menu/src/multi-level/manager');

	const logger = getLogger('dialog--message-menu');
	const READ_INFO_REFRESH_DEBOUNCE_TIME = 300;

	/**
	 * @class MessageMenuController
	 */
	class MessageMenuController
	{
		/**
		 * @desc The manager whose menu was handed to the native side. The native hide event carries no
		 * message id, so this is the only way to tell a late hide of the previous menu from the hide of
		 * the menu that is on the screen now.
		 * @type {?IOneLevelMessageMenuManager|?IMultiLevelMessageMenuManager}
		 */
		#shownMenuManager = null;

		/**
		 * @desc Hides the native side still owes for menus it has already replaced. The event arrives at
		 * the end of the dismiss animation, so the user has time to open the menu of another message
		 * while it is in flight, and by then both managers are the current one.
		 * @type {number}
		 */
		#owedPreviousHideCount = 0;

		/**
		 * @param {MessageMenuControllerCreateParams} params
		 */
		constructor({ dialogLocator, getDialog })
		{
			/** @type {DialogLocator} */
			this.dialogLocator = dialogLocator;
			this.getDialog = getDialog;
			this.store = dialogLocator.get('store');

			/** @type {IOneLevelMessageMenuManager|IMultiLevelMessageMenuManager} */
			this.menuManager = null;

			this.messageLongTapHandler = this.onMessageLongTap.bind(this);
			this.messageMenuActionTapHandler = this.onMessageMenuActionTap.bind(this);
			this.messageMenuReactionTapHandler = this.onMessageMenuReactionTap.bind(this);
			this.messageMenuNextMenuEndReachedHandler = this.onMessageMenuNextMenuEndReached.bind(this);
			this.messageMenuHideHandler = this.onMessageMenuHide.bind(this);
			this.reactionsSetHandler = this.onReactionsSet.bind(this);
			this.messagesViewedByOthersHandler = this.onMessagesViewedByOthers.bind(this);
			this.readInfoRefreshHandler = debounce(
				this.#refreshReadInfoAfterBurst,
				READ_INFO_REFRESH_DEBOUNCE_TIME,
				this,
			);
		}

		get dialogId()
		{
			return this.getDialog().dialogId;
		}

		subscribeEvents()
		{
			this.dialogLocator.get('view')
				.on(EventType.dialog.messageMenuActionTap, this.messageMenuActionTapHandler)
				.on(EventType.dialog.messageMenuReactionTap, this.messageMenuReactionTapHandler)
				.on(EventType.dialog.messageLongTap, this.messageLongTapHandler)
				.on(EventType.dialog.messageMenuNextMenuEndReached, this.messageMenuNextMenuEndReachedHandler)
				.on(EventType.dialog.messageMenuHide, this.messageMenuHideHandler)
			;
			serviceLocator.get('core').getStoreManager()
				.on('messagesModel/reactionsModel/set', this.reactionsSetHandler);
			BX.addCustomEvent(EventType.message.viewedByOthers, this.messagesViewedByOthersHandler);
		}

		unsubscribeEvents()
		{
			this.#shownMenuManager = null;
			this.#owedPreviousHideCount = 0;
			this.menuManager?.deactivate?.();
			this.menuManager = null;
			this.dialogLocator.get('view')
				.off(EventType.dialog.messageMenuActionTap, this.messageMenuActionTapHandler)
				.off(EventType.dialog.messageMenuReactionTap, this.messageMenuReactionTapHandler)
				.off(EventType.dialog.messageLongTap, this.messageLongTapHandler)
				.off(EventType.dialog.messageMenuNextMenuEndReached, this.messageMenuNextMenuEndReachedHandler)
				.off(EventType.dialog.messageMenuHide, this.messageMenuHideHandler)
			;
			serviceLocator.get('core').getStoreManager()
				.off('messagesModel/reactionsModel/set', this.reactionsSetHandler);
			BX.removeCustomEvent(EventType.message.viewedByOthers, this.messagesViewedByOthersHandler);
		}

		/**
		 * @return {boolean}
		 */
		isMultiLevelMenuSupported()
		{
			return Feature.isMultilevelMessageMenuSupported && Feature.isReactionsV2Enabled;
		}

		/**
		 * @param index
		 * @param {DialogWidgetItem} message
		 */
		async onMessageLongTap(index, message)
		{
			logger.log('MessageMenuController onMessageLongTap', message);
			const messageId = Number(message.id);
			const isRealMessage = Type.isNumber(messageId);
			if (!isRealMessage)
			{
				await this.#processFileErrorMessage(message);
				await this.#processSendingMessage(message);

				return;
			}

			if (!ChatPermission.canOpenMessageMenu(this.dialogId))
			{
				Haptics.notifyFailure();

				return;
			}

			const messageModel = this.#getMessageModel(messageId);
			if (Type.isNil(messageModel?.id))
			{
				Haptics.notifyFailure();

				return;
			}

			if (this.isMenuNotAvailableByComponentId(messageModel))
			{
				Haptics.notifyFailure();

				return;
			}

			if (this.isMenuBlockedByActiveGeneration(messageModel))
			{
				Haptics.notifyFailure();

				return;
			}

			this.createMenuManager(messageModel);

			await this.showMenu(message);

			this.#interruptMessageAnimation(messageId);

			Haptics.impactMedium();
		}

		/**
		 * @param {number} messageId
		 */
		#interruptMessageAnimation(messageId)
		{
			const aiTaskIndicationManager = this.dialogLocator?.get?.('ai-task-indication-manager');
			if (aiTaskIndicationManager?.isMessageOfOperation?.(messageId))
			{
				// Every message of a running operation is left alone, not the anchor alone: the indication
				// frame lives in the very visualState the interruption overwrites, and an interrupted
				// status makes the frame builder return null -- the glow would go dark until the next
				// status arrives, and after the terminal frame it would not come back at all.
				logger.log('MessageMenuController interruptMessageAnimation skipped: ai task message', messageId);

				return;
			}

			const payloadParams = {
				id: messageId,
				fields: {
					visualState: { aiTaskStatus: AiTasksStatusType.animationInterrupted },
				},
			};

			this.store.dispatch('messagesModel/updateVisualState', payloadParams);
		}

		/**
		 * @param {DialogWidgetItem} message
		 */
		async #processFileErrorMessage(message)
		{
			if (message.status !== OwnMessageStatus.error)
			{
				return;
			}

			const messageModel = this.#getMessageModel(message.id);
			if (Type.isNil(messageModel))
			{
				Haptics.notifyFailure();

				return;
			}

			if (this.isMenuNotAvailableByComponentId(messageModel))
			{
				Haptics.notifyFailure();

				return;
			}

			this.createMenuManager(messageModel);

			await this.showErrorMenu(message);

			Haptics.impactMedium();
		}

		/**
		 * @param {DialogWidgetItem} message
		 */
		async #processSendingMessage(message)
		{
			if (
				message.status !== OwnMessageStatus.sending
				|| message.type !== MessageType.text
			)
			{
				return;
			}

			const messageModel = this.#getMessageModel(message.id);
			if (Type.isNil(messageModel))
			{
				Haptics.notifyFailure();

				return;
			}

			if (this.isMenuNotAvailableByComponentId(messageModel))
			{
				Haptics.notifyFailure();

				return;
			}

			this.createMenuManager(messageModel);

			await this.showSendingMenu(message);

			Haptics.impactMedium();
		}

		/**
		 * @param {string} actionId
		 * @param {Message} message
		 * @param {MessageMenuActionTapParams} params
		 */
		async onMessageMenuActionTap(actionId, message, params)
		{
			logger.log('MessageMenuController onMessageMenuActionTap', actionId, message, params);
			if (!(actionId in this.menuManager.handlers))
			{
				logger.error('Message Menu: unknown action', actionId, message);

				return false;
			}

			return this.menuManager.invokeActionHandler(actionId, { ...params });
		}

		onMessageMenuReactionTap(reactionId, message)
		{
			logger.log('MessageMenuController onMessageMenuReactionTap', reactionId, message);

			this.dialogLocator.get('message-service').setReaction(reactionId, message.id, { shouldAnimated: false, isUpdateUi: false });
		}

		onMessageMenuNextMenuEndReached(messageId, parentItemId, parentItemSectionCode = null)
		{
			if (Number(messageId) !== Number(this.menuManager?.messageModel?.id))
			{
				return;
			}

			void this.menuManager.loadNextReadInfoPage?.(parentItemId, parentItemSectionCode);
		}

		onMessageMenuHide()
		{
			// A hide that belongs to a menu already replaced must not deactivate the manager of the menu
			// on the screen: its pagination and Pull refresh would stop on a menu that is shown.
			if (this.#owedPreviousHideCount > 0)
			{
				this.#owedPreviousHideCount -= 1;

				return;
			}

			if (this.menuManager !== this.#shownMenuManager)
			{
				// The previous menu is closed: its debt is settled here, and showing the next one must
				// not count it a second time.
				this.#shownMenuManager = null;

				return;
			}

			this.#shownMenuManager = null;
			this.menuManager?.deactivate?.();
			this.menuManager = null;
		}

		onReactionsSet({ payload })
		{
			if (payload?.actionName !== 'setFromPullEvent' || !this.menuManager?.refreshReadInfo)
			{
				return;
			}

			const messageId = Number(this.menuManager.messageModel.id);
			const affectsCurrentMessage = payload.data?.reactionList?.some(
				(reaction) => Number(reaction.messageId) === messageId,
			);
			if (affectsCurrentMessage)
			{
				this.readInfoRefreshHandler(this.menuManager);
			}
		}

		/**
		 * @param {{ dialogId: string, messageIds: number[] }} params
		 */
		onMessagesViewedByOthers({ messageIds })
		{
			if (!this.menuManager?.refreshReadInfo || !Type.isArrayFilled(messageIds))
			{
				return;
			}

			const messageId = Number(this.menuManager.messageModel.id);
			const affectsCurrentMessage = messageIds.some((id) => Number(id) === messageId);
			if (affectsCurrentMessage)
			{
				this.readInfoRefreshHandler(this.menuManager);
			}
		}

		#refreshReadInfoAfterBurst(menuManager)
		{
			if (menuManager !== this.menuManager)
			{
				return;
			}

			void menuManager.refreshReadInfo();
		}

		/**
		 * @param {DialogWidgetItem} message
		 */
		async showMenu(message)
		{
			const menuManager = this.menuManager;
			const dialogWidgetMessageMenu = await menuManager.createMenu();
			this.show(message, dialogWidgetMessageMenu, menuManager);
		}

		/**
		 * @param {DialogWidgetItem} message
		 */
		async showErrorMenu(message)
		{
			const menuManager = this.menuManager;
			const dialogWidgetMessageMenu = await menuManager.createErrorMenu();
			this.show(message, dialogWidgetMessageMenu, menuManager);
		}

		/**
		 * @param {DialogWidgetItem} message
		 */
		async showSendingMenu(message)
		{
			const menuManager = this.menuManager;
			const dialogWidgetMessageMenu = await menuManager.createSendingMenu();
			this.show(message, dialogWidgetMessageMenu, menuManager);
		}

		/**
		 * @param {DialogWidgetItem} message
		 * @param {DialogWidgetMessageMenu} dialogWidgetMessageMenu
		 * @param {MessageMenuManager} [menuManager] the manager the menu was built for
		 */
		show(message, dialogWidgetMessageMenu, menuManager = this.menuManager)
		{
			// The menu is built asynchronously, and a new long tap replaces the manager meanwhile. A
			// menu of the replaced manager must not reach the screen: it shows the previous message
			// and would be recorded as the menu of the manager that is current now.
			if (menuManager !== this.menuManager)
			{
				return;
			}

			// The previous menu is still marked as shown, so its hide has not arrived yet: exactly one
			// addressless hide is owed for it before the one of the menu shown now.
			if (this.#shownMenuManager !== null && this.#shownMenuManager !== menuManager)
			{
				this.#owedPreviousHideCount += 1;
			}

			this.#shownMenuManager = menuManager;
			if (this.isMultiLevelMenuSupported())
			{
				this.dialogLocator.get('view').showMultiLevelMenuForMessage(
					message,
					this.withTextSelection(dialogWidgetMessageMenu),
				);
			}
			else
			{
				this.dialogLocator.get('view').showMenuForMessage(message, dialogWidgetMessageMenu);
			}
		}

		/**
		 * @desc The flag goes into the payload on every show and only in the multi-level format: the
		 * legacy show does not support the mechanics and must not pretend that it does.
		 * @param {DialogWidgetMessageMultiLevelMenu} menu
		 * @return {DialogWidgetMessageMultiLevelMenu}
		 */
		withTextSelection(menu)
		{
			if (!Feature.isMessageTextSelectionAvailable)
			{
				return menu;
			}

			return { ...menu, textSelection: this.getCurrentActionHelper()?.isPossibleTextSelection() === true };
		}

		hide()
		{
			this.dialogLocator.get('view').hideMenuForMessage();
		}

		/**
		 * @param {MessagesModelState} messageModel
		 */
		createMenuManager(messageModel)
		{
			this.menuManager?.deactivate?.();
			if (this.isMultiLevelMenuSupported())
			{
				this.menuManager = new MultiLevelMessageMenuManager(
					this.createMessageMenuActionHelper(messageModel),
					this.dialogLocator,
					this.getDialog,
				);
			}
			else
			{
				this.menuManager = new OneLevelMessageMenuManager(
					this.createMessageMenuActionHelper(messageModel),
					this.dialogLocator,
					this.getDialog,
				);
			}
		}

		#getMessageModel(messageId)
		{
			return this.store.getters['messagesModel/getById'](messageId);
		}

		/**
		 * @param {MessagesModelState} message
		 * @return {Boolean}
		 */
		isMenuNotAvailableByComponentId(message)
		{
			if (MessageHelper.createByModel(message)?.isCopilotProcess)
			{
				return true;
			}

			const componentId = message.params?.componentId;
			if (Type.isNil(componentId))
			{
				return false;
			}

			const componentIdsNotAvailableMenu = [
				MessageComponent.sign,
				MessageComponent.call,
				MessageComponent.admin,
			];
			if (componentIdsNotAvailableMenu.includes(componentId))
			{
				return true;
			}

			return componentId?.includes('CreationMessage');
		}

		/**
		 * @desc The backend places COPILOT_GENERATION_ACTIVE on the placeholder together with the
		 * aiAssistantSearch block (see aiassistant PendingPlaceholderCreator), so the flag alone is
		 * enough here. Unlike the web (im.v2.lib.copilot isCopilotGenerationActive) we deliberately
		 * skip the transitional fallback over the search block: it only covered legacy pending
		 * messages created before the flag existed, which do not survive in the mobile flow, and it
		 * would add a block scan to the hot long-tap path.
		 * @param {MessagesModelState} message
		 * @return {Boolean}
		 */
		isMenuBlockedByActiveGeneration(message)
		{
			return message.params?.COMPONENT_PARAMS?.copilotGenerationActive === true;
		}

		/**
		 * @returns {MessageMenuActionHelper}
		 */
		createMessageMenuActionHelper(messageModel)
		{
			const fileModel = clone(this.store.getters['filesModel/getById'](messageModel.files[0]));
			const transcriptModel = clone(
				this.store.getters['filesModel/transcriptModel/getById'](messageModel.files[0]),
			);
			const dialogModel = clone(this.store.getters['dialoguesModel/getById'](this.dialogId));
			const userModel = clone(this.store.getters['usersModel/getById'](messageModel.authorId));
			const commentInfo = clone(this.store.getters['commentModel/getByMessageId'](messageModel.id));

			let isUserSubscribed = false;

			if (commentInfo)
			{
				isUserSubscribed = commentInfo.isUserSubscribed;
			}

			if (!commentInfo && messageModel.authorId === serviceLocator.get('core').getUserId())
			{
				isUserSubscribed = true;
			}

			const isPersonallyPinned = this.store.getters['messagesModel/personalPinModel/isPersonallyPinned'](
				messageModel.id,
			);

			return new MessageMenuActionHelper({
				messageModel,
				fileModel,
				transcriptModel,
				dialogModel,
				userModel,
				isPinned: this.store.getters['messagesModel/pinModel/isPinned'](messageModel.id),
				isPersonallyPinned,
				isUserSubscribed,
			});
		}

		/* region internal api  */
		/**
		 * @param {?number} [messageId]
		 * @returns {Promise<object>}
		 */
		getActionHandlersByMessageId(messageId)
		{
			const messageModel = this.#getMessageModel(messageId);
			this.createMenuManager(messageModel);

			return this.menuManager?.getActionHandlers(messageId);
		}

		/**
		 * @returns {?IMessageMenuActionHelper}
		 */
		getCurrentActionHelper()
		{
			return this.menuManager?.actionHelper;
		}
	}

	module.exports = { MessageMenuController };
});
