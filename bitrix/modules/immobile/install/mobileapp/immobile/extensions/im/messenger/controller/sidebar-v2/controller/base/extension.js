/**
 * @module im/messenger/controller/sidebar-v2/controller/base
 */
jn.define('im/messenger/controller/sidebar-v2/controller/base', (require, exports, module) => {
	const { Type } = require('type');
	const { syncEntryLoader } = require('syncconnector-loader');
	const { serviceLocator } = require('im/messenger/lib/di/service-locator');
	const { LoggerManager } = require('im/messenger/lib/logger');
	const { EventType, Analytics } = require('im/messenger/const');
	const { MessengerParams } = require('im/messenger/lib/params');
	const { DialogHelper, UserHelper } = require('im/messenger/lib/helper');
	const { ChatService } = require('im/messenger/provider/services/chat');
	const { RecentService } = require('im/messenger/provider/services/recent');
	const { AnalyticsService } = require('im/messenger/provider/services/analytics');
	const { RestManager } = require('im/messenger/lib/rest-manager');
	const { ChatTitle } = require('im/messenger/lib/element/chat-title');
	const { SidebarBaseView } = require('im/messenger/controller/sidebar-v2/controller/base/src/view');
	const { onClearHistoryChat } = require('im/messenger/controller/sidebar-v2/user-actions/chat');
	const { SidebarPermissionManager } = require(
		'im/messenger/controller/sidebar-v2/controller/base/src/permission-manager',
	);
	const { WidgetNavigator } = require('im/messenger/controller/sidebar-v2/controller/base/src/widget-navigator');
	const {
		SidebarScheduledMessageService,
	} = require('im/messenger/controller/sidebar-v2/services/scheduled-message-service');
	const {
		createScheduledMessagesButton,
	} = require('im/messenger/controller/sidebar-v2/ui/primary-button/factory');
	const {
		SidebarContextMenuActionId,
		SidebarContextMenuActionPosition,
		SIDEBAR_DEFAULT_TOAST_OFFSET,
		SidebarContextMenuActionSection,
	} = require('im/messenger/controller/sidebar-v2/const');
	const { UIMenu } = require('layout/ui/menu');
	const { Icon } = require('assets/icons');
	const { Loc } = require('im/messenger/controller/sidebar-v2/loc');
	const { DialogTextHelper } = require('im/messenger/controller/dialog/lib/helper/text');
	// eslint-disable-next-line @bitrix24/bitrix24-janative/deps-external-bundle -- the header keeps its menu private
	const { DialogHeaderCallMenu } = require('im/messenger/controller/dialog/lib/header/buttons/buttons/call-menu');
	const { ChatPermission } = require('im/messenger/lib/permission-manager');
	const { SidebarSearch } = require('im/messenger/controller/sidebar-v2/search');
	const { isOnline } = require('device/connection');
	const { Notification } = require('im/messenger/lib/ui/notification');
	const { AutoDeleteMessages } = require('im/messenger/lib/messages-auto-delete');
	const { Feature } = require('im/messenger/lib/feature');

	class SidebarBaseController
	{
		/**
		 * Dialog fields that influence header context menu rendering. Update when a new
		 * menu item becomes sensitive to a different dialog field.
		 *
		 * @type {ReadonlyArray<string>}
		 */
		static HEADER_CONTEXT_MENU_SENSITIVE_FIELDS = Object.freeze([
			'parentChatId',
			'role',
			'permissions',
			'muteList',
			'pinned',
		]);

		// region initialization

		/**
		 * @public
		 * @param {SidebarControllerProps} props
		 * @return {Promise<SidebarBaseController>}
		 */
		async init(props)
		{
			this.props = props;
			this.dialogId = props.dialogId;
			this.dialogLocator = props.dialogLocator;
			this.config = props.config;

			/** @type {MessengerCoreStore} */
			this.store = serviceLocator.get('core').getStore();
			this.storeManager = serviceLocator.get('core').getStoreManager();
			this.restManager = new RestManager();

			await this.actualizeStore();
			this.dialogHelper = DialogHelper.createByDialogId(this.dialogId);

			this.widget = null;
			this.dialogWidget = null;
			this.widgetNavigator = new WidgetNavigator({
				dialogId: this.dialogId,
				dialogLocator: this.dialogLocator,
			});

			/** @type {SidebarPermissionManager} */
			this.permissionManager = this.createPermissionManager({
				dialogId: this.dialogId,
				dialogHelper: this.dialogHelper,
			});

			this.headerContextMenu = null;

			/** @type {SidebarContextMenuItem[]} */
			this.headerContextMenuItems = this.#prepareHeaderContextMenuItem();

			/** @type {SidebarBaseTab[]} */
			this.tabs = this.createTabs();

			/** @type {SidebarBaseView|null} */
			this.view = null;
			this.logger = LoggerManager.getInstance().getLogger(`SidebarV2.${this.constructor.name}`);
			this.analyticsService = AnalyticsService.getInstance();
			this.chatService = new ChatService();
			this.recentService = new RecentService();

			/** @type {SidebarScheduledMessageService} */
			this.scheduledMessageService = new SidebarScheduledMessageService({
				dialogId: this.dialogId,
				onCounterChange: () => this.onScheduledMessagesLoaded(),
			});

			return this;
		}

		/**
		 * Use this hook only to fetch <b>strictly required</b> data from backend
		 * and put them into Vuex-store before widget opens.
		 * @protected
		 * @return {Promise<void>}
		 */
		async actualizeStore()
		{
			return Promise.resolve();
		}

		/**
		 * @protected
		 * @param {SidebarPermissionManagerDefaultProps} defaultProps
		 * @return {SidebarPermissionManager}
		 */
		createPermissionManager(defaultProps)
		{
			return new SidebarPermissionManager(defaultProps);
		}

		/**
		 * @public
		 * @param {PageManager} parentWidget
		 */
		async open(parentWidget = PageManager)
		{
			this.logger.log('Open');

			if (parentWidget !== PageManager)
			{
				this.dialogWidget = parentWidget;
			}

			parentWidget.openWidget(
				'layout',
				{
					titleParams: {
						text: this.getWidgetTitle(),
						type: 'entity',
					},
					rightButtons: this.getRightButtons(),
				},
			).then((widget) => {
				this.widget = widget;
				this.widgetNavigator.initWidgets({
					sidebarWidget: this.widget,
					dialogWidget: this.dialogWidget,
				});
				this.onWidgetReady();
			}).catch((error) => {
				this.logger.error('openWidget.error:', error);
			});
		}

		/**
		 * @protected
		 */
		onWidgetReady()
		{
			this.logger.log('onWidgetReady');
			this.bindMethods();
			this.loadInitialData();
			this.markSidebarModelInited();
			this.view = this.createView(this.prepareViewProps());
			this.widget.showComponent(this.view);
			this.subscribeStoreEvents();
			this.subscribeWidgetEvents();
			this.subscribeViewEvents();
			this.subscribeBXCustomEvents();
		}

		/**
		 * @protected
		 * @return {SidebarViewDefaultProps}
		 */
		prepareViewProps()
		{
			return {
				dialogId: this.dialogId,
				primaryActionButtons: this.#preparePrimaryActionButtons(),
				tabs: this.getTabs(),
				widget: this.widget,
				widgetNavigator: this.widgetNavigator,
				widgetTitle: this.getWidgetTitle(),
				isMessagesAutoDeleteDelayEnabled: this.dialogHelper.isMessagesAutoDeleteDelayEnabled,
				chatTitle: ChatTitle.createFromDialogId(this.dialogId, {
					ignoreInputActions: true,
				}),
				customAvatarProps: this.config.avatarProps,
			};
		}

		/**
		 * @private
		 */
		refreshView()
		{
			this.view.refresh(this.prepareViewProps());
		}

		bindMethods()
		{
			this.onStoreUpdate = this.onStoreUpdate.bind(this);
			this.onWidgetClose = this.onWidgetClose.bind(this);
			this.onWidgetTitleClick = this.onWidgetTitleClick.bind(this);
			this.onWidgetBarButtonTap = this.onWidgetBarButtonTap.bind(this);
			this.onUpdatePlanLimits = this.onUpdatePlanLimits.bind(this);
			this.onDestroySidebar = this.onDestroySidebar.bind(this);
			this.onDeleteChat = this.onDeleteChat.bind(this);
		}

		/**
		 * @protected
		 * We need this to allow process pull events, related to current sidebar.
		 */
		markSidebarModelInited()
		{
			this.store.dispatch('sidebarModel/set', {
				dialogId: this.dialogId,
				isMute: this.dialogHelper.isMuted,
			});
		}

		/**
		 * @protected
		 * @abstract
		 * @param {SidebarViewDefaultProps} defaultProps
		 * @return {SidebarBaseView|CopilotSidebarView}
		 */
		createView(defaultProps)
		{
		}

		subscribeStoreEvents()
		{
			this.storeManager.on('sidebarModel/update', this.onStoreUpdate);
			this.storeManager.on('dialoguesModel/update', this.onStoreUpdate);
			this.scheduledMessageService.subscribeStoreEvents();
		}

		unsubscribeStoreEvents()
		{
			this.storeManager.off('sidebarModel/update', this.onStoreUpdate);
			this.storeManager.off('dialoguesModel/update', this.onStoreUpdate);
			this.scheduledMessageService.unsubscribeStoreEvents();
		}

		subscribeWidgetEvents()
		{
			this.widget.on(EventType.view.close, this.onWidgetClose);
			this.widget.on(EventType.view.titleClick, this.onWidgetTitleClick);
			this.widget.on(EventType.view.barButtonTap, this.onWidgetBarButtonTap);
		}

		subscribeViewEvents()
		{
		}

		unsubscribeViewEvents()
		{
		}

		subscribeBXCustomEvents()
		{
			BX.addCustomEvent(EventType.dialog.external.delete, this.onDeleteChat);
			BX.addCustomEvent(EventType.sidebar.destroy, this.onDestroySidebar);
			BX.addCustomEvent(EventType.messenger.updatePlanLimitsData, this.onUpdatePlanLimits);
		}

		unsubscribeBXCustomEvents()
		{
			BX.removeCustomEvent(EventType.messenger.updatePlanLimitsData, this.onUpdatePlanLimits);
			BX.removeCustomEvent(EventType.sidebar.destroy, this.onDestroySidebar);
			BX.removeCustomEvent(EventType.dialog.external.delete, this.onDeleteChat);
		}

		// endregion

		// region title and context menu

		/**
		 * @protected
		 * @abstract
		 * @return {string}
		 */
		getWidgetTitle()
		{
		}

		/**
		 * @protected
		 * @return {SidebarWidgetHeaderButton[]}
		 */
		getRightButtons()
		{
			const buttons = [];
			if (this.headerContextMenuItems.length > 0)
			{
				buttons.push({
					type: SidebarContextMenuActionId.MORE,
					id: SidebarContextMenuActionId.MORE,
					testId: 'SIDEBAR_HEADER_BUTTON_MORE',
				});
			}

			return buttons;
		}

		/**
		 * Override this to make custom context menus for specific chat types.
		 * @protected
		 * @return {SidebarContextMenuItem[]}
		 */
		getHeaderContextMenuItems()
		{
			// Openlines is excluded from the copy-menu parity change — keep the legacy single copy item.
			// Legacy XOR logic: one item gated by canCopyLink(); copy-ID when flag is on, copy-link otherwise.
			if (this.dialogHelper.isOpenlines)
			{
				const copyLinkItem = this.permissionManager.canCopyLink()
					? (
						Feature.isChatSharingLinkAvailable
							? this.getHeaderContextMenuItemCopyChatId()
							: this.getHeaderContextMenuItemCopyLink()
					)
					: null
				;
				const copyChatIdItem = null;

				const items = [
					this.permissionManager.canPin() ? this.getHeaderContextMenuItemPin() : null,
					this.permissionManager.canEdit() ? this.getHeaderContextMenuItemEdit() : null,
					copyLinkItem,
					copyChatIdItem,
					this.permissionManager.canLeave() ? this.getHeaderContextMenuItemLeave() : null,
					this.permissionManager.canClearHistory() ? this.getHeaderContextMenuItemClearHistory() : null,
					this.permissionManager.canDelete() ? this.getHeaderContextMenuItemDelete() : null,
					this.permissionManager.canHide() ? this.getHeaderContextMenuItemHide() : null,
				];

				return items.filter(Boolean);
			}

			// Show copy-link only when the gate allows (non-collab, non-copilot, non-direct chats) and not for guests.
			const copyLinkItem = this.permissionManager.canCopyLink() && !UserHelper.isCurrentUserGuest()
				? this.getHeaderContextMenuItemCopyLink()
				: null
			;

			// Show copy-ID whenever the feature flag is on (independently of canCopyLink()) and not for guests.
			const copyChatIdItem = Feature.isChatSharingLinkAvailable && !UserHelper.isCurrentUserGuest()
				? this.getHeaderContextMenuItemCopyChatId()
				: null
			;

			const items = [
				this.permissionManager.canPin() ? this.getHeaderContextMenuItemPin() : null,
				this.permissionManager.canEdit() ? this.getHeaderContextMenuItemEdit() : null,
				copyLinkItem,
				copyChatIdItem,
				this.permissionManager.canLeave() ? this.getHeaderContextMenuItemLeave() : null,
				this.permissionManager.canClearHistory() ? this.getHeaderContextMenuItemClearHistory() : null,
				this.permissionManager.canDelete() ? this.getHeaderContextMenuItemDelete() : null,
				this.permissionManager.canHide() ? this.getHeaderContextMenuItemHide() : null,
			];

			return items.filter(Boolean);
		}

		/**
		 * @return {SidebarContextMenuItem[]}
		 */
		#prepareHeaderContextMenuItem()
		{
			const { headerContextMenuItems } = this.config;
			const sortedHeaderContextMenuItem = this.getHeaderContextMenuItems().sort((a, b) => a.sort - b.sort);

			if (Type.isArrayFilled(headerContextMenuItems))
			{
				return sortedHeaderContextMenuItem.filter((item) => headerContextMenuItems.includes(item.id));
			}

			return sortedHeaderContextMenuItem;
		}

		/**
		 * @protected
		 * @return {SidebarContextMenuItem|null}
		 */
		getHeaderContextMenuItemClearHistory()
		{
			const items = [];

			if (this.permissionManager.canClearHistoryForSelf())
			{
				items.push({
					id: SidebarContextMenuActionId.CLEAR_HISTORY_FOR_ME,
					sectionCode: SidebarContextMenuActionSection.CLEAR_HISTORY,
					title: Loc.getMessage('IMMOBILE_SIDEBAR_V2_COMMON_ACTION_CLEAR_HISTORY_FOR_ME'),
					testId: 'sidebar-context-menu-item-clear-history-for-self',
					sort: SidebarContextMenuActionPosition.TOP,
					onItemSelected: () => {
						// the web counts the choice of a mode, not the opening of the submenu
						this.analyticsService.sendTapToClearHistory(this.dialogId);

						return this.handleClearHistoryForSelfDialogAction();
					},
				});
			}

			if (this.permissionManager.canClearHistoryForAll())
			{
				items.push({
					id: SidebarContextMenuActionId.CLEAR_HISTORY_FOR_ALL,
					sectionCode: SidebarContextMenuActionSection.CLEAR_HISTORY,
					title: Loc.getMessage('IMMOBILE_SIDEBAR_V2_COMMON_ACTION_CLEAR_HISTORY_FOR_ALL'),
					testId: 'sidebar-context-menu-item-clear-history-for-all',
					sort: SidebarContextMenuActionPosition.TOP,
					onItemSelected: () => {
						this.analyticsService.sendTapToClearHistory(this.dialogId);

						return this.handleClearHistoryForAllDialogAction();
					},
				});
			}

			if (!Type.isArrayFilled(items))
			{
				return null;
			}

			return {
				id: SidebarContextMenuActionId.CLEAR_HISTORY,
				title: Loc.getMessage('IMMOBILE_SIDEBAR_V2_COMMON_ACTION_CLEAR_HISTORY'),
				icon: Icon.CIRCLE_CROSS,
				testId: 'sidebar-context-menu-item-clear-history',
				sort: SidebarContextMenuActionPosition.BOTTOM,
				nextMenu: {
					icon: Icon.ARROW_TO_THE_LEFT,
					sections: [{ id: SidebarContextMenuActionSection.CLEAR_HISTORY }],
					title: Loc.getMessage('IMMOBILE_SIDEBAR_V2_COMMON_ACTION_CLEAR_HISTORY'),
					items,
				},
			};
		}

		/**
		 * @protected
		 * @return {SidebarContextMenuItem}
		 */
		getHeaderContextMenuItemPin()
		{
			if (this.dialogHelper.isPinned)
			{
				return {
					id: SidebarContextMenuActionId.UNPIN,
					title: Loc.getMessage('IMMOBILE_SIDEBAR_V2_COMMON_ACTION_UNPIN'),
					icon: Icon.UNPIN,
					testId: 'sidebar-context-menu-item-unpin',
					sort: SidebarContextMenuActionPosition.TOP,
					onItemSelected: () => this.handleUnpinDialogAction(),
				};
			}

			return {
				id: SidebarContextMenuActionId.PIN,
				title: Loc.getMessage('IMMOBILE_SIDEBAR_V2_COMMON_ACTION_PIN'),
				icon: Icon.PIN,
				testId: 'sidebar-context-menu-item-pin',
				sort: SidebarContextMenuActionPosition.TOP,
				onItemSelected: () => this.handlePinDialogAction(),
			};
		}

		/**
		 * @protected
		 * @return {SidebarContextMenuItem}
		 */
		getHeaderContextMenuItemEdit()
		{
			return {
				id: SidebarContextMenuActionId.EDIT,
				title: Loc.getMessage('IMMOBILE_SIDEBAR_V2_COMMON_ACTION_EDIT'),
				icon: Icon.EDIT_SIZE_M,
				testId: 'sidebar-context-menu-item-edit',
				sort: SidebarContextMenuActionPosition.TOP,
				onItemSelected: () => this.handleEditDialogAction(),
			};
		}

		/**
		 * @protected
		 * @return {SidebarContextMenuItem}
		 */
		getHeaderContextMenuItemCopyLink()
		{
			return {
				id: SidebarContextMenuActionId.COPY_LINK,
				title: Loc.getMessage('IMMOBILE_SIDEBAR_V2_COMMON_ACTION_COPY_LINK'),
				icon: Icon.LINK,
				testId: 'sidebar-context-menu-copy-link',
				sort: SidebarContextMenuActionPosition.TOP,
				onItemSelected: this.handleOnCopyLinkAction,
			};
		}

		/**
		 * @protected
		 * @return {SidebarContextMenuItem}
		 */
		getHeaderContextMenuItemCopyChatId()
		{
			return {
				id: SidebarContextMenuActionId.COPY_CHAT_ID,
				title: Loc.getMessage('IMMOBILE_SIDEBAR_V2_COMMON_ACTION_COPY_CHAT_ID'),
				icon: Icon.COPY,
				testId: 'sidebar-context-menu-copy-chat-id',
				sort: SidebarContextMenuActionPosition.TOP,
				onItemSelected: this.handleOnCopyChatIdAction,
			};
		}

		/**
		 * @protected
		 * @return {SidebarContextMenuItem}
		 */
		getHeaderContextMenuItemLeave()
		{
			return {
				id: SidebarContextMenuActionId.LEAVE,
				title: Loc.getMessage('IMMOBILE_SIDEBAR_V2_COMMON_ACTION_LEAVE'),
				icon: Icon.LOG_OUT,
				testId: 'sidebar-context-menu-leave',
				sort: SidebarContextMenuActionPosition.BOTTOM,
				onItemSelected: () => this.handleLeaveDialogAction(),
			};
		}

		/**
		 * @protected
		 * @return {SidebarContextMenuItem}
		 */
		getHeaderContextMenuItemDelete()
		{
			return {
				id: SidebarContextMenuActionId.DELETE,
				title: Loc.getMessage('IMMOBILE_SIDEBAR_V2_COMMON_ACTION_REMOVE'),
				icon: Icon.TRASHCAN,
				testId: 'sidebar-context-menu-delete',
				sort: SidebarContextMenuActionPosition.BOTTOM,
				isDestructive: true,
				onItemSelected: () => this.handleDeleteDialogAction(),
			};
		}

		/**
		 * @protected
		 * @return {SidebarContextMenuItem}
		 */
		getHeaderContextMenuItemHide()
		{
			return {
				id: SidebarContextMenuActionId.HIDE,
				title: Loc.getMessage('IMMOBILE_SIDEBAR_V2_COMMON_ACTION_HIDE'),
				icon: Icon.BOX_WITH_LID,
				testId: 'sidebar-context-menu-item-hide',
				sort: SidebarContextMenuActionPosition.BOTTOM,
				onItemSelected: () => this.handleHideDialogAction(),
			};
		}

		/**
		 * @private
		 * @return {void}
		 */
		showHeaderContextMenu()
		{
			if (this.headerContextMenuItems.length === 0)
			{
				return;
			}

			if (!this.headerContextMenu)
			{
				this.headerContextMenu = new UIMenu(this.headerContextMenuItems);
			}

			this.headerContextMenu.show();
		}

		/**
		 * @private
		 * @return {void}
		 */
		hideHeaderContextMenu()
		{
			this.headerContextMenu?.hide();
		}

		handleOnCopyChatIdAction = () => {
			DialogTextHelper.copyToClipboard(
				this.dialogHelper.dialogId,
				{
					notificationText: Loc.getMessage('IMMOBILE_SIDEBAR_V2_COMMON_COPY_CHAT_ID_SUCCESS'),
					notificationIcon: Icon.COPY,
					toastOffset: SIDEBAR_DEFAULT_TOAST_OFFSET,
				},
				true,
			);
		};

		handleOnCopyLinkAction = () => {
			const link = this.dialogHelper.chatLink;

			DialogTextHelper.copyToClipboard(
				link,
				{
					notificationText: Loc.getMessage('IMMOBILE_SIDEBAR_V2_COMMON_COPY_LINK_SUCCESS'),
					notificationIcon: Icon.COPY,
					toastOffset: SIDEBAR_DEFAULT_TOAST_OFFSET,
				},
				true,
			);

			this.analyticsService.sendCopyChatLink(this.dialogId, Analytics.SubSection.contextMenu);
		};

		handlePinDialogAction()
		{
			if (!isOnline())
			{
				Notification.showOfflineToast({ offset: SIDEBAR_DEFAULT_TOAST_OFFSET });

				return;
			}

			this.recentService.pinChat(this.dialogId);
			this.#updateHeaderContextMenuItems();
		}

		handleUnpinDialogAction()
		{
			if (!isOnline())
			{
				Notification.showOfflineToast({ offset: SIDEBAR_DEFAULT_TOAST_OFFSET });

				return;
			}

			this.recentService.unpinChat(this.dialogId);
			this.#updateHeaderContextMenuItems();
		}

		handleHideDialogAction()
		{
			if (!isOnline())
			{
				Notification.showOfflineToast({ offset: SIDEBAR_DEFAULT_TOAST_OFFSET });

				return;
			}

			this.recentService.hideChat(this.dialogId);
		}

		handleEditDialogAction()
		{}

		handleLeaveDialogAction()
		{}

		handleDeleteDialogAction()
		{}

		handleClearHistoryForSelfDialogAction()
		{
			onClearHistoryChat({ dialogId: this.dialogId, forAll: false });
		}

		handleClearHistoryForAllDialogAction()
		{
			onClearHistoryChat({ dialogId: this.dialogId, forAll: true });
		}

		/**
		 * @return {void}
		 */
		#updateHeaderContextMenuItems()
		{
			this.headerContextMenuItems = this.getHeaderContextMenuItems().sort((a, b) => a.sort - b.sort);
			if (this.headerContextMenuItems.length === 0 || !this.headerContextMenu)
			{
				return;
			}

			this.headerContextMenu.setProvider(() => this.headerContextMenuItems);
		}

		// endregion

		// region primary actions

		/**
		 * @abstract
		 * @return {SidebarPrimaryActionButton[]}
		 */
		getPrimaryActionButtons()
		{
			return [];
		}

		/**
		 * @return {SidebarPrimaryActionButton[]}
		 */
		#preparePrimaryActionButtons()
		{
			const { primaryActionButtons } = this.config;
			const filteredPrimaryActionButtons = this.getPrimaryActionButtons().filter(Boolean);

			if (Type.isArrayFilled(primaryActionButtons))
			{
				return filteredPrimaryActionButtons.filter((item) => primaryActionButtons.includes(item.id));
			}

			return filteredPrimaryActionButtons;
		}

		/**
		 * @protected
		 */
		async handleSearchAction()
		{
			const search = new SidebarSearch({
				dialogId: this.dialogId,
				dialogLocator: this.dialogLocator,
			});
			await this.widgetNavigator.backToChat();
			search.open(this.dialogWidget);
		}

		/**
		 * The call controller chooses the transport for the existing video call action.
		 */
		async handleVideoCallAction()
		{
			return this.handleCommonCallAction((callManager) => {
				callManager.sendAnalyticsEvent(
					this.dialogId,
					Analytics.Element.videocall,
					Analytics.Section.chatSidebar,
				);
				void callManager.createVideoCall(this.dialogId);
			});
		}

		/**
		 * While the portal turns the outgoing calls of the app over to Sync, the previous call is made with no
		 * menu: the controller of calls makes it a call of Sync.
		 *
		 * @protected
		 * @return {(function(): void)|null} the start of a call of Sync, or null when there is no choice
		 */
		getSyncCallStarter()
		{
			if (this.isSyncOnly())
			{
				return null;
			}

			if (!DialogHelper.isDialogId(this.dialogId))
			{
				return syncEntryLoader.isCallAvailable()
					? () => syncEntryLoader.startCall(Number(this.dialogId))
					: null
				;
			}

			// A group call of Sync calls the other members, so a chat with nobody else in it has no menu
			const dialog = this.store.getters['dialoguesModel/getById'](this.dialogId);
			const verdict = dialog ? ChatPermission.canCall(dialog, true) : false;
			if (verdict?.canCall === true && dialog.userCounter > 1 && this.isSyncChatCallAvailable())
			{
				return () => syncEntryLoader.startChatCall(Number(dialog.chatId));
			}

			return null;
		}

		/**
		 * The loader of an older `mobile` has no such method: the mode counts as off.
		 *
		 * @protected
		 * @return {boolean}
		 */
		isSyncOnly()
		{
			try
			{
				return syncEntryLoader.isSyncOnly() === true;
			}
			catch
			{
				return false;
			}
		}

		/**
		 * The loader of an older `mobile` has no such method: a call of Sync in a chat counts as unavailable.
		 *
		 * @protected
		 * @return {boolean}
		 */
		isSyncChatCallAvailable()
		{
			try
			{
				return syncEntryLoader.isChatCallAvailable() === true;
			}
			catch
			{
				return false;
			}
		}

		async handleCommonCallAction(callFn)
		{
			if (!isOnline())
			{
				Notification.showOfflineToast({ offset: SIDEBAR_DEFAULT_TOAST_OFFSET });

				return;
			}

			if (this.permissionManager.canCall())
			{
				try
				{
					const { CallManager } = await requireLazy('im:messenger/lib/integration/callmobile/call-manager');
					callFn(CallManager.getInstance());
				}
				catch (err)
				{
					this.logger.error('Init call unexpected error', err);
					Notification.showErrorToast({
						message: Loc.getMessage('IMMOBILE_SIDEBAR_V2_COMMON_CALL_UNKNOWN_ERROR'),
						offset: SIDEBAR_DEFAULT_TOAST_OFFSET,
					});
				}
			}
			else
			{
				const reason = this.permissionManager.getCallForbiddenReason();

				if (Type.isStringFilled(reason))
				{
					this.logger.error('Init call permission error', reason);
					Notification.showErrorToast({
						message: reason,
						offset: SIDEBAR_DEFAULT_TOAST_OFFSET,
					});
				}
				else
				{
					// Without an explainable reason (a guest, for example) a tap on the disabled button stays silent
					this.logger.warn('Init call permission error: reason is unknown', { dialogId: this.dialogId, reason });
				}
			}
		}

		handleToggleMuteAction()
		{
			if (!isOnline())
			{
				Notification.showOfflineToast({ offset: SIDEBAR_DEFAULT_TOAST_OFFSET });

				return;
			}

			if (this.dialogHelper.isMuted)
			{
				this.chatService.unmuteChat(this.dialogId);
			}
			else
			{
				this.chatService.muteChat(this.dialogId);
			}
		}

		handleToggleAutoDeleteAction(ref)
		{
			const toastParams = { offset: SIDEBAR_DEFAULT_TOAST_OFFSET };
			const manager = new AutoDeleteMessages(this.dialogId, { toastParams });

			void manager.openMessagesAutoDeleteMenu({ targetRef: ref });
		}

		/**
		 * Item of the scheduled messages section. Only the controllers of the whitelist ask for it;
		 * with the gate of the feature closed there is no item at all, and the section stays
		 * unreachable.
		 *
		 * @protected
		 * @return {SidebarPrimaryActionButton|null}
		 */
		getScheduledMessagesButton()
		{
			if (!this.scheduledMessageService.isAvailable())
			{
				return null;
			}

			return createScheduledMessagesButton({
				counter: this.scheduledMessageService.getCounter(),
				onClick: () => this.handleOpenScheduledMessagesAction(),
			});
		}

		/**
		 * The row of actions is built when the widget is ready and the batch answers later, so the
		 * counter is drawn by a refresh instead of holding the row back.
		 *
		 * @protected
		 */
		onScheduledMessagesLoaded()
		{
			if (this.view)
			{
				this.refreshView();
			}
		}

		/**
		 * @protected
		 */
		async handleOpenScheduledMessagesAction()
		{
			// a screen of its own, loaded on demand and not through the bundle of the sidebar
			const { ScheduledMessageSection } = await requireLazy(
				'im:messenger/controller/scheduled-message/section',
			) ?? {};

			if (!ScheduledMessageSection)
			{
				this.logger.error('handleOpenScheduledMessagesAction: section extension is not available');

				return;
			}

			const section = new ScheduledMessageSection({
				dialogId: this.dialogId,
			});

			await this.widgetNavigator.backToChat();
			section.open(this.dialogWidget);
		}

		// endregion

		// region tabs and initial data

		/**
		 * @public
		 * @return {SidebarBaseTab[]}
		 */
		getTabs()
		{
			return this.tabs;
		}

		/**
		 * @protected
		 * @abstract
		 * @return {SidebarBaseTab[]}
		 */
		createTabs()
		{
			return [];
		}

		/**
		 * @protected
		 * @return {SidebarDataProvider[]}
		 */
		getInitialDataProviders()
		{
			return [];
		}

		/**
		 * @returns SidebarTabProps
		 */
		getTabsProps()
		{
			return {
				dialogId: this.dialogId,
				dialogLocator: this.dialogLocator,
				widgetNavigator: this.widgetNavigator,
			};
		}

		/**
		 * @private
		 */
		loadInitialData()
		{
			const dataProviders = [
				...this.tabs.map((tab) => tab.getDataProvider()),
				...this.getInitialDataProviders(),
			];

			dataProviders.forEach((dataProvider) => {
				const method = dataProvider.getInitialQueryMethod();
				if (method !== '')
				{
					this.restManager.once(
						dataProvider.getInitialQueryMethod(),
						dataProvider.getInitialQueryParams(),
						dataProvider.getInitialQueryHandler(),
					);
				}
			});

			this.restManager.callBatch().catch((err) => {
				this.logger.error('Initial data and tabs content batch failed', err);
			});
		}

		// endregion

		// region widget interactions

		onWidgetClose()
		{
			BX.onCustomEvent(EventType.sidebar.closeWidget);
			this.unsubscribeStoreEvents();
			this.unsubscribeViewEvents();
			this.unsubscribeBXCustomEvents();
		}

		onWidgetTitleClick()
		{
			this.view.scrollToBegin();
		}

		onWidgetBarButtonTap(id)
		{
			if (id === SidebarContextMenuActionId.MORE)
			{
				this.showHeaderContextMenu();
			}
		}

		// endregion

		// region handle external events/signals

		onUpdatePlanLimits()
		{
			const dialogData = this.store.getters['dialoguesModel/getById'](this.dialogId);
			const isHistoryLimitExceeded = !MessengerParams.isFullChatHistoryAvailable();
			this.store.dispatch(
				'sidebarModel/setHistoryLimitExceeded',
				{ chatId: dialogData?.chatId, isHistoryLimitExceeded },
			);
		}

		onDestroySidebar()
		{
			void this.widgetNavigator.backToChat();
		}

		/**
		 * @param {DialogId} dialogId
		 */
		onDeleteChat({ dialogId })
		{
			if (String(this.dialogId) !== String(dialogId))
			{
				return;
			}
			this.hideHeaderContextMenu();
			void this.widgetNavigator.backToDialogs();
		}

		onStoreUpdate(event)
		{
			this.logger.info('onStoreUpdate', event);
			const updatedDialogId = event?.payload?.data?.dialogId;
			if (this.dialogId !== updatedDialogId)
			{
				return;
			}

			this.dialogHelper = DialogHelper.createByDialogId(this.dialogId);
			this.refreshView();

			if (this.#shouldRebuildHeaderContextMenu(event))
			{
				this.#updateHeaderContextMenuItems();
			}
		}

		/**
		 * Header context menu depends on a small set of dialog fields. For non-dialog events
		 * (sidebarModel/update) or unknown shapes — rebuild defensively.
		 *
		 * @param {object} event
		 * @return {boolean}
		 */
		#shouldRebuildHeaderContextMenu(event)
		{
			const fields = event?.payload?.data?.fields;
			if (!Type.isPlainObject(fields))
			{
				return true;
			}

			return SidebarBaseController.HEADER_CONTEXT_MENU_SENSITIVE_FIELDS
				.some((field) => field in fields);
		}

		// endregion
	}

	module.exports = { SidebarBaseController, SidebarBaseView, SidebarPermissionManager };
});
