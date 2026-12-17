/**
 * @module im/messenger/controller/sidebar-v2/controller/openline
 */
jn.define('im/messenger/controller/sidebar-v2/controller/openline', (require, exports, module) => {
	const { Type } = require('type');
	const { confirmDestructiveAction } = require('alert');
	const { inAppUrl } = require('in-app-url');
	const { Icon } = require('assets/icons');
	const { UIMenu } = require('layout/ui/menu');
	const { isOnline } = require('device/connection');
	const { MessengerParams } = require('im/messenger/lib/params');
	const { serviceLocator } = require('im/messenger/lib/di/service-locator');
	const { ChatPermission } = require('im/messenger/lib/permission-manager');
	const { Notification } = require('im/messenger/lib/ui/notification');
	const { DialogTextHelper } = require('im/messenger/controller/dialog/lib/helper/text');
	require('im/messenger/provider/services/openline');
	const { Loc } = require('im/messenger/controller/sidebar-v2/loc');
	const {
		SidebarContextMenuActionId,
		SidebarContextMenuActionPosition,
		SidebarPrimaryActionButtonId,
		SIDEBAR_DEFAULT_TOAST_OFFSET,
	} = require('im/messenger/controller/sidebar-v2/const');
	const { GroupChatSidebarController } = require('im/messenger/controller/sidebar-v2/controller/group-chat');
	const { SidebarParticipantsTab } = require('im/messenger/controller/sidebar-v2/tabs/participants');
	const { SidebarMediaTab } = require('im/messenger/controller/sidebar-v2/tabs/media');
	const { SidebarFilesTab } = require('im/messenger/controller/sidebar-v2/tabs/files');
	const { SidebarLinksTab } = require('im/messenger/controller/sidebar-v2/tabs/links');
	const { OpenlineSidebarView } = require('im/messenger/controller/sidebar-v2/controller/openline/src/view');
	const { OpenlineSessionCard } = require('im/messenger/controller/sidebar-v2/controller/openline/src/session-card');
	const {
		OpenlineSidebarMenu,
		OpenlineSidebarMenuItemId,
	} = require('im/messenger/controller/sidebar-v2/controller/openline/src/header-menu');

	const USERS_SET_MUTATION = 'usersModel/set';
	const DIALOG_UPDATE_MUTATION = 'dialoguesModel/update';

	const OPENLINE_STORE_MUTATIONS = Object.freeze([
		'dialoguesModel/openlinesModel/add',
		'dialoguesModel/openlinesModel/update',
		USERS_SET_MUTATION,
	]);

	const HIDDEN_PRIMARY_ACTION_BUTTON_IDS = Object.freeze([
		SidebarPrimaryActionButtonId.VIDEO_CALL,
		SidebarPrimaryActionButtonId.AUDIO_CALL,
		SidebarPrimaryActionButtonId.SEARCH,
		SidebarPrimaryActionButtonId.MUTE,
		SidebarPrimaryActionButtonId.MESSAGE_AUTO_DELETE,
	]);

	const OPENLINE_ACTIONS_SECTION_CODE = 'openline_actions';
	const OPENLINE_SPAM_SECTION_CODE = 'openline_spam';

	// The popup menu keeps its sections in the order they first appeared, so both are declared upfront.
	const HEADER_MENU_SECTIONS = Object.freeze([
		Object.freeze({ id: OPENLINE_ACTIONS_SECTION_CODE }),
		Object.freeze({ id: OPENLINE_SPAM_SECTION_CODE }),
	]);

	class OpenlineSidebarController extends GroupChatSidebarController
	{
		createView(defaultProps)
		{
			return new OpenlineSidebarView(defaultProps);
		}

		/**
		 * @return {SidebarOpenlineViewProps}
		 */
		prepareViewProps()
		{
			const baseProps = super.prepareViewProps();

			return {
				...baseProps,
				callbacks: {
					...baseProps.callbacks,
					openCrmEntity: (entity) => this.handleOpenCrmCardAction(entity),
				},
			};
		}

		createTabs()
		{
			const props = this.getTabsProps();

			return [
				new SidebarParticipantsTab(props),
				new SidebarMediaTab(props),
				new SidebarFilesTab(props),
				new SidebarLinksTab(props),
			];
		}

		/**
		 * @return {SidebarPrimaryActionButton[]}
		 */
		getPrimaryActionButtons()
		{
			return super.getPrimaryActionButtons()
				.filter((button) => !HIDDEN_PRIMARY_ACTION_BUTTON_IDS.includes(button?.id));
		}

		/**
		 * @return {SidebarWidgetHeaderButton[]}
		 */
		getRightButtons()
		{
			const buttons = super.getRightButtons();
			this.isHeaderMoreButtonShown = buttons.some((button) => button.id === SidebarContextMenuActionId.MORE);

			return buttons;
		}

		/**
		 * @return {void}
		 */
		refreshHeaderContextMenu()
		{
			this.headerContextMenuItems = this.getHeaderContextMenuItems().sort((a, b) => a.sort - b.sort);
			this.headerContextMenu?.setProvider(() => this.headerContextMenuItems);

			const hasItems = this.headerContextMenuItems.length > 0;
			if (!hasItems)
			{
				this.hideHeaderContextMenu();
			}

			if (hasItems !== this.isHeaderMoreButtonShown)
			{
				this.widget?.setRightButtons(this.getRightButtons());
			}
		}

		/**
		 * @return {SidebarContextMenuItem[]}
		 */
		getHeaderContextMenuItems()
		{
			return OpenlineSidebarMenu.buildItemIds(this.getHeaderMenuState())
				.map((itemId, index) => ({
					sectionCode: OPENLINE_ACTIONS_SECTION_CODE,
					...this.createHeaderMenuItem(itemId),
					id: itemId,
					sort: SidebarContextMenuActionPosition.TOP + index,
				}));
		}

		/**
		 * @return {ReadonlyArray<{ id: string }>}
		 */
		getHeaderContextMenuSections()
		{
			return HEADER_MENU_SECTIONS;
		}

		/**
		 * @return {{ items: SidebarContextMenuItem[], sections: Array<{ id: string }> }}
		 */
		getHeaderContextMenuParams()
		{
			return {
				items: this.headerContextMenuItems,
				sections: [...this.getHeaderContextMenuSections()],
			};
		}

		/**
		 * @return {UIMenu}
		 */
		createHeaderContextMenu()
		{
			return new UIMenu(this.getHeaderContextMenuParams());
		}

		/**
		 * @return {void}
		 */
		showHeaderContextMenu()
		{
			// The spam item depends on the reply window deadline, which expires without any store mutation.
			this.refreshHeaderContextMenu();

			if (!this.headerContextMenu && this.headerContextMenuItems.length > 0)
			{
				this.headerContextMenu = this.createHeaderContextMenu();
			}

			super.showHeaderContextMenu();
		}

		/**
		 * @return {SidebarOpenlineMenuState}
		 */
		getHeaderMenuState()
		{
			const dialog = this.store.getters['dialoguesModel/getById'](this.dialogId);
			const chatId = dialog?.chatId;

			return {
				session: this.store.getters['dialoguesModel/openlinesModel/getSession'](chatId),
				crm: this.store.getters['dialoguesModel/openlinesModel/getCrm'](chatId),
				currentUserId: MessengerParams.getUserId(),
				dialogOwnerId: Number(dialog?.owner ?? 0),
				canSpam: ChatPermission.canOperatorSpam(this.dialogId),
			};
		}

		/**
		 * @private
		 * @param {(typeof OpenlineSidebarMenuItemId)[keyof typeof OpenlineSidebarMenuItemId]} itemId
		 * @return {Omit<SidebarContextMenuItem, 'id' | 'sort'>}
		 */
		createHeaderMenuItem(itemId)
		{
			switch (itemId)
			{
				case OpenlineSidebarMenuItemId.pin:
					return {
						title: Loc.getMessage('IMMOBILE_SIDEBAR_OPENLINE_MENU_PIN'),
						icon: Icon.PIN_YOURSELF,
						testId: 'sidebar-context-menu-item-openline-pin',
						onItemSelected: () => this.handleOpenlinePinAction(false),
					};
				case OpenlineSidebarMenuItemId.unpin:
					return {
						title: Loc.getMessage('IMMOBILE_SIDEBAR_OPENLINE_MENU_UNPIN'),
						icon: Icon.UNPIN_YOURSELF,
						testId: 'sidebar-context-menu-item-openline-unpin',
						onItemSelected: () => this.handleOpenlinePinAction(true),
					};
				case OpenlineSidebarMenuItemId.openContact:
					return {
						title: Loc.getMessage('IMMOBILE_SIDEBAR_OPENLINE_MENU_OPEN_CONTACT'),
						icon: Icon.PERSON,
						testId: 'sidebar-context-menu-item-openline-open-contact',
						onItemSelected: () => this.handleOpenCrmCardAction('contact'),
					};
				case OpenlineSidebarMenuItemId.openDeal:
					return {
						title: Loc.getMessage('IMMOBILE_SIDEBAR_OPENLINE_MENU_OPEN_DEAL'),
						icon: Icon.HANDSHAKE,
						testId: 'sidebar-context-menu-item-openline-open-deal',
						onItemSelected: () => this.handleOpenCrmCardAction('deal'),
					};
				case OpenlineSidebarMenuItemId.copyLink:
					return {
						title: Loc.getMessage('IMMOBILE_SIDEBAR_V2_COMMON_ACTION_COPY_LINK'),
						icon: Icon.LINK,
						testId: 'sidebar-context-menu-item-openline-copy-link',
						onItemSelected: () => this.handleCopyOpenlineLinkAction(),
					};
				default:
					return {
						title: Loc.getMessage('IMMOBILE_SIDEBAR_OPENLINE_MENU_SPAM'),
						icon: Icon.ALERT_ACCENT,
						testId: 'sidebar-context-menu-item-openline-spam',
						sectionCode: OPENLINE_SPAM_SECTION_CODE,
						isDestructive: true,
						onItemSelected: () => this.handleMarkSpamAction(),
					};
			}
		}

		/**
		 * @return {boolean}
		 */
		isOnline()
		{
			return isOnline();
		}

		/**
		 * @param {boolean} isPinned
		 * @return {Promise<void>}
		 */
		async handleOpenlinePinAction(isPinned)
		{
			if (!this.isOnline())
			{
				Notification.showOfflineToast({ offset: SIDEBAR_DEFAULT_TOAST_OFFSET });

				return;
			}

			const openlineService = serviceLocator.get('openline-service');
			if (isPinned)
			{
				await openlineService.unpin(this.dialogId);

				return;
			}

			await openlineService.pin(this.dialogId);
		}

		/**
		 * Opens the mobile crm card of an entity bound to the session, by the crm read at the moment of the tap.
		 * @param {OpenlinesCrmLinkKey} entity
		 * @return {void}
		 */
		handleOpenCrmCardAction(entity)
		{
			if (!this.isOnline())
			{
				Notification.showOfflineToast({ offset: SIDEBAR_DEFAULT_TOAST_OFFSET });

				return;
			}

			const { crm } = this.getHeaderMenuState();
			const path = OpenlineSidebarMenu.getCrmPath(crm, entity);
			if (!Type.isStringFilled(path))
			{
				return;
			}

			inAppUrl.open(`${currentDomain}${path}`);
		}

		/**
		 * @param {typeof DialogTextHelper.copyToClipboard} [copy]
		 * @return {void}
		 */
		handleCopyOpenlineLinkAction(copy = DialogTextHelper.copyToClipboard)
		{
			copy(
				this.dialogHelper?.chatLink,
				{
					notificationText: Loc.getMessage('IMMOBILE_SIDEBAR_V2_COMMON_COPY_LINK_SUCCESS'),
					notificationIcon: Icon.COPY,
					toastOffset: SIDEBAR_DEFAULT_TOAST_OFFSET,
				},
				true,
			);
		}

		/**
		 * @param {(params: SidebarOpenlineSpamConfirmParams) => void} [confirm]
		 * @return {Promise<boolean>}
		 */
		confirmMarkSpam(confirm = confirmDestructiveAction)
		{
			return new Promise((resolve) => {
				confirm({
					title: Loc.getMessage('IMMOBILE_SIDEBAR_OPENLINE_MENU_SPAM_CONFIRM_TITLE'),
					destructionText: Loc.getMessage('IMMOBILE_SIDEBAR_OPENLINE_MENU_SPAM_CONFIRM_YES'),
					onDestruct: () => resolve(true),
					onCancel: () => resolve(false),
				});
			});
		}

		/**
		 * @return {Promise<void>}
		 */
		async handleMarkSpamAction()
		{
			if (!this.isOnline())
			{
				Notification.showOfflineToast({ offset: SIDEBAR_DEFAULT_TOAST_OFFSET });

				return;
			}

			const isConfirmed = await this.confirmMarkSpam();
			if (!isConfirmed)
			{
				return;
			}

			const openlineService = serviceLocator.get('openline-service');
			const isMarked = await openlineService.spam(this.dialogId);
			if (isMarked)
			{
				// The finalizer closes the sidebar together with the chat screens.
				await openlineService.finalizeClosedChat(this.dialogId);
			}
		}

		bindMethods()
		{
			super.bindMethods();
			this.onOpenlineStoreUpdate = this.onOpenlineStoreUpdate.bind(this);
			this.onOpenlineDialogUpdate = this.onOpenlineDialogUpdate.bind(this);
		}

		subscribeStoreEvents()
		{
			super.subscribeStoreEvents();
			OPENLINE_STORE_MUTATIONS.forEach((mutationName) => {
				this.storeManager.on(mutationName, this.onOpenlineStoreUpdate);
			});
			this.storeManager.on(DIALOG_UPDATE_MUTATION, this.onOpenlineDialogUpdate);
		}

		unsubscribeStoreEvents()
		{
			this.storeManager.off(DIALOG_UPDATE_MUTATION, this.onOpenlineDialogUpdate);
			OPENLINE_STORE_MUTATIONS.forEach((mutationName) => {
				this.storeManager.off(mutationName, this.onOpenlineStoreUpdate);
			});
			super.unsubscribeStoreEvents();
		}

		/**
		 * @param {{ type: string, payload: { data: object } }} mutation
		 * @return {void}
		 */
		onOpenlineStoreUpdate(mutation)
		{
			if (!this.view)
			{
				return;
			}

			const chatId = this.store.getters['dialoguesModel/getById'](this.dialogId)?.chatId;
			if (mutation?.type === USERS_SET_MUTATION)
			{
				if (this.hasSessionOperator(mutation.payload?.data?.userList, chatId))
				{
					this.refreshView();
				}

				return;
			}

			if (this.hasChatSession(mutation?.payload?.data, chatId))
			{
				this.refreshView();
				this.refreshHeaderContextMenu();
			}
		}

		/**
		 * @param {{ type: string, payload: { data: { dialogId: DialogId } } }} mutation
		 * @return {void}
		 */
		onOpenlineDialogUpdate(mutation)
		{
			if (!this.view)
			{
				return;
			}

			if (mutation?.payload?.data?.dialogId !== this.dialogId)
			{
				return;
			}

			this.refreshHeaderContextMenu();
		}

		/**
		 * @private
		 * @param {Array<{ chatId: number }>} sessionList
		 * @param {number} chatId
		 * @return {boolean}
		 */
		hasChatSession(sessionList, chatId)
		{
			return Type.isArray(sessionList) && sessionList.some((item) => Number(item.chatId) === chatId);
		}

		/**
		 * @private
		 * @param {Array<{ id: number }>} userList
		 * @param {number} chatId
		 * @return {boolean}
		 */
		hasSessionOperator(userList, chatId)
		{
			const operatorId = this.store.getters['dialoguesModel/openlinesModel/getSession'](chatId)?.operatorId;
			if (!Type.isArray(userList) || !Type.isNumber(operatorId) || operatorId <= 0)
			{
				return false;
			}

			return userList.some((user) => Number(user.id) === operatorId);
		}
	}

	module.exports = {
		OpenlineSidebarController,
		OpenlineSessionCard,
		ControllerClass: OpenlineSidebarController,
	};
});
