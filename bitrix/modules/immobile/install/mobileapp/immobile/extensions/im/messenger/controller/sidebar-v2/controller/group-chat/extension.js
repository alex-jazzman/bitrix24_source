/**
 * @module im/messenger/controller/sidebar-v2/controller/group-chat
 */
jn.define('im/messenger/controller/sidebar-v2/controller/group-chat', (require, exports, module) => {
	const { Type } = require('type');
	const { inAppUrl } = require('in-app-url');
	const { isOnline } = require('device/connection');
	const { requireLazy } = require('require-lazy');
	const { ChatEntityType } = require('im/messenger/const');
	const { Loc } = require('im/messenger/controller/sidebar-v2/loc');
	const { SidebarBaseController } = require('im/messenger/controller/sidebar-v2/controller/base');
	const { GroupChatSidebarView } = require('im/messenger/controller/sidebar-v2/controller/group-chat/src/view');
	const { SidebarLinksTab } = require('im/messenger/controller/sidebar-v2/tabs/links');
	const { SidebarFilesTab } = require('im/messenger/controller/sidebar-v2/tabs/files');
	const { SidebarAudioTab } = require('im/messenger/controller/sidebar-v2/tabs/audio');
	const { SidebarMediaTab } = require('im/messenger/controller/sidebar-v2/tabs/media');
	const { SidebarThreadTab } = require('im/messenger/controller/sidebar-v2/tabs/thread');
	const { SidebarParticipantsTab } = require('im/messenger/controller/sidebar-v2/tabs/participants');
	const {
		SidebarContextMenuActionId,
		SidebarContextMenuActionPosition,
		SIDEBAR_DEFAULT_TOAST_OFFSET,
	} = require('im/messenger/controller/sidebar-v2/const');
	const { Icon } = require('assets/icons');
	const { Notification } = require('im/messenger/lib/ui/notification');
	const { onAddParticipants } = require('im/messenger/controller/sidebar-v2/user-actions/participants');
	const { onLeaveChat } = require('im/messenger/controller/sidebar-v2/user-actions/user');
	const { onDeleteChat } = require('im/messenger/controller/sidebar-v2/user-actions/chat');
	const { getAttachChatMenuItem } = require('im/messenger/controller/sidebar-v2/user-actions/attach-chat');
	const {
		createEntityButton,
		createSearchButton,
		createMuteButton,
		createVideoCallButton,
		createAudioCallButton,
		createAutoDeleteButton,
	} = require('im/messenger/controller/sidebar-v2/ui/primary-button/factory');

	const VIBECODE_APP_PAGE_PATH = '/mobile/vibecode/open-app/';

	class GroupChatSidebarController extends SidebarBaseController
	{
		createView(defaultProps)
		{
			return new GroupChatSidebarView(defaultProps);
		}

		getWidgetTitle()
		{
			return Loc.getMessage('IMMOBILE_SIDEBAR_V2_COMMON_CHAT_TITLE');
		}

		// region context menu

		getHeaderContextMenuItems()
		{
			const dialog = this.store.getters['dialoguesModel/getById'](this.dialogId);
			const items = [];

			if (this.permissionManager.canAddParticipants())
			{
				items.push({
					id: SidebarContextMenuActionId.ADD_PARTICIPANTS,
					title: Loc.getMessage('IMMOBILE_SIDEBAR_V2_COMMON_ACTION_ADD_PARTICIPANTS'),
					icon: Icon.ADD_PERSON,
					testId: 'sidebar-context-menu-add-participants',
					sort: SidebarContextMenuActionPosition.MIDDLE,
					onItemSelected: () => {
						onAddParticipants({
							dialogId: this.dialogId,
							store: this.store,
						}).catch((error) => {
							this.logger.error('onAddParticipants', error);
						});
					},
				});
			}

			items.push(getAttachChatMenuItem(dialog, this.widget));

			items.push(...super.getHeaderContextMenuItems());

			return items.filter(Boolean);
		}

		handleDeleteDialogAction()
		{
			onDeleteChat(this.dialogId);
		}

		async handleEditDialogAction()
		{
			this.logger.info('handleEditDialogAction');
			const { UpdateGroupChat } = await requireLazy('im:messenger/controller/chat-composer');

			try
			{
				new UpdateGroupChat({ dialogId: this.dialogId, parentWidget: this.widget }).openGroupChatView();
				this.analyticsService.sendDialogEditHeaderMenuClick(this.dialogId);
			}
			catch (error)
			{
				this.logger.error('handleEditDialogAction', error);
			}
		}

		handleLeaveDialogAction()
		{
			onLeaveChat(this.dialogId);
		}

		// endregion

		// region primary actions

		/**
		 * @return {SidebarPrimaryActionButton[]}
		 */
		getPrimaryActionButtons()
		{
			const muted = this.dialogHelper.isMuted;

			return [
				this.#getEntityButton(),
				createVideoCallButton({
					onClick: () => this.handleVideoCallAction(),
					disabled: !this.permissionManager.canCall(),
				}),
				createAudioCallButton({
					onClick: () => this.handleAudioCallAction(),
					disabled: !this.permissionManager.canCall(),
				}),
				createSearchButton({
					onClick: () => this.handleSearchAction(),
				}),
				createMuteButton({
					onClick: () => this.handleToggleMuteAction(),
					muted,
				}),
				!this.dialogHelper.isGeneral && createAutoDeleteButton({
					onClick: (ref) => this.handleToggleAutoDeleteAction(ref),
					selected: this.dialogHelper.isMessagesAutoDeleteDelayEnabled,
				}),
				// the fallback controller of the sidebar factory also serves chat types outside the
				// whitelist of the feature; the item weeds them out by the type of the chat
				this.getScheduledMessagesButton(),
			];
		}

		// endregion

		/**
		 * @return {SidebarPrimaryActionButton|null}
		 */
		#getEntityButton()
		{
			const dialog = this.store.getters['dialoguesModel/getById'](this.dialogId);
			if (!Type.isPlainObject(dialog))
			{
				return null;
			}

			const { entityLink } = dialog;
			const { type: entityType, url: entityUrl } = entityLink;

			if (!Type.isStringFilled(entityType) || !Type.isStringFilled(entityUrl))
			{
				return null;
			}

			return createEntityButton({
				entityType,
				onClick: () => this.handleOpenEntityAction(entityLink, dialog.name),
				separatorAfter: true,
			});
		}

		/**
		 * @param {{type?: string, url?: string, id?: string}} entityLink chat entity link in the REST format
		 * @param {string} entityTitle
		 */
		async handleOpenEntityAction(entityLink, entityTitle)
		{
			// REST format of the entity link (EntityLink::toRestFormat): the entity id travels under `id`
			const { type: entityType, url: entityUrl, id: entityId } = entityLink ?? {};
			if (!Type.isStringFilled(entityUrl))
			{
				return;
			}

			if (!isOnline())
			{
				Notification.showOfflineToast({ offset: SIDEBAR_DEFAULT_TOAST_OFFSET });

				return;
			}

			const catalogItemId = Number(entityId);
			if (
				entityType === ChatEntityType.vibecodeApp
				&& Number.isSafeInteger(catalogItemId)
				&& catalogItemId > 0
			)
			{
				const { openInApp } = await requireLazy('vibecode/catalog');
				openInApp(`${VIBECODE_APP_PAGE_PATH}?catalogItemId=${catalogItemId}`, {
					title: entityTitle,
					componentCode: `vibecode-app-${catalogItemId}`,
				});

				return;
			}

			const url = `${currentDomain}${entityUrl}`;
			inAppUrl.open(url);
		}

		// region tabs and initial data

		/**
		 * @protected
		 * @return {SidebarDataProvider[]}
		 */
		getInitialDataProviders()
		{
			return [this.scheduledMessageService];
		}

		createTabs()
		{
			const props = this.getTabsProps();

			return [
				new SidebarParticipantsTab(props),
				...SidebarThreadTab.createForChat(props),
				new SidebarMediaTab(props),
				new SidebarFilesTab(props),
				new SidebarLinksTab(props),
				new SidebarAudioTab(props),
			];
		}

		// endregion
	}

	module.exports = {
		GroupChatSidebarController,
		ControllerClass: GroupChatSidebarController,
	};
});
