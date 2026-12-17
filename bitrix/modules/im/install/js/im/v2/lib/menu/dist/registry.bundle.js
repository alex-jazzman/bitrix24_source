/* eslint-disable */
this.BX = this.BX || {};
this.BX.Messenger = this.BX.Messenger || {};
this.BX.Messenger.v2 = this.BX.Messenger.v2 || {};
(function (exports, main_core, main_core_events, main_popup, ui_system_menu, im_v2_application_core, im_v2_const, im_v2_provider_service_chat, ui_iconSet_api_core, im_v2_lib_analytics, im_v2_lib_notifier, im_v2_lib_utils, im_v2_provider_service_disk, ui_a11y, ui_dialogs_messagebox, im_public, im_v2_lib_call, im_v2_lib_channel, im_v2_lib_confirm, im_v2_lib_feature, im_v2_lib_folder, im_v2_lib_invite, im_v2_lib_permission, im_v2_provider_service_folder, im_v2_provider_service_recent, im_v2_lib_chat, im_v2_provider_service_comments, im_v2_provider_service_message, im_v2_lib_collab, im_v2_lib_copilot, im_v2_lib_feedback, im_v2_lib_entityCreator, im_v2_lib_market, im_v2_lib_message, im_v2_lib_messageComponent, im_v2_lib_parser, im_v2_lib_promo, im_v2_lib_reaction, im_v2_provider_service_aiTask, im_v2_lib_smileManager, im_v2_provider_service_sticker, im_v2_provider_service_sending) {
	'use strict';

	const EVENT_NAMESPACE = 'BX.Messenger.v2.Lib.Menu';
	class BaseMenu extends main_core_events.EventEmitter {
		static events = {
			close: 'close'
		};
		id = 'im-base-context-menu';
		constructor() {
			super();
			this.setEventNamespace(EVENT_NAMESPACE);
			this.store = im_v2_application_core.Core.getStore();
			this.restClient = im_v2_application_core.Core.getRestClient();
		}

		// public
		openMenu(context, target) {
			const existingPopupWithId = main_popup.PopupManager.getPopupById(this.id);
			if (existingPopupWithId) {
				existingPopupWithId.close();
			}
			if (this.menuInstance) {
				this.close();
			}
			this.context = context;
			this.target = target;
			this.menuInstance = new ui_system_menu.Menu(this.getMenuOptions());
			this.menuInstance.show(this.target);
			this.#bindBlurEvent();
		}

		// public
		// Keyboard path: anchor the menu to the focused element itself (not cursor coordinates)
		// and return focus to it once the menu closes.
		openMenuFromKeyboard(context, anchor) {
			this.openMenu(context, anchor);
			this.#restoreFocusOnClose(anchor);
		}
		getMenuOptions() {
			return {
				id: this.id,
				bindOptions: {
					forceBindPosition: true,
					position: 'bottom'
				},
				targetContainer: document.body,
				cacheable: false,
				closeByEsc: true,
				className: this.getMenuClassName(),
				items: this.#prepareItems(),
				sections: this.getMenuGroups(),
				events: {
					onClose: () => this.close(),
					onDestroy: () => this.destroy()
				}
			};
		}
		getMenuItems() {
			return [];
		}
		getMenuGroups() {
			return [];
		}
		groupItems(menuItems, group) {
			return menuItems.filter(item => item !== null).map(item => {
				return {
					...item,
					sectionCode: group
				};
			});
		}
		getMenuClassName() {
			return '';
		}
		close() {
			this.emit(BaseMenu.events.close);
			if (!this.menuInstance) {
				return;
			}
			this.menuInstance.destroy();
			this.menuInstance = null;
		}
		destroy() {
			this.close();
		}
		getCurrentUserId() {
			return im_v2_application_core.Core.getUserId();
		}
		#prepareItems() {
			return this.getMenuItems().filter(item => item !== null);
		}
		#bindBlurEvent() {
			main_core.Event.bindOnce(window, 'blur', () => {
				this.destroy();
			});
		}
		#restoreFocusOnClose(anchor) {
			// This subscription is a fallback for a subclass that opts out of the trap via
			// focusTrap: false. When a trap is present — and for menus built on ui.system.menu
			// it always is — the popup already restores focus to this same anchor on its own,
			// so subscribing here too would move it twice.
			const focusTrap = this.menuInstance?.getPopup()?.getFocusTrap() ?? null;
			if (focusTrap !== null) {
				return;
			}

			// subscribeOnce auto-removes the listener after the first close, so repeated keyboard
			// opens never accumulate subscriptions (both re-open and unmount emit close).
			this.subscribeOnce(BaseMenu.events.close, () => {
				anchor.focus();
			});
		}
	}

	const isCompositeFolder = folder => {
		return im_v2_application_core.Core.getStore().getters['recent/folders/isComposite'](folder.id);
	};
	const getFolderDefinitions = folder => {
		if (isCompositeFolder(folder)) {
			return im_v2_application_core.Core.getStore().getters['recent/folders/getSourceDefinitions'](folder.id);
		}
		return [folder.definition];
	};

	// The read of all chats, shared by every surface that offers it. What a folder may read is decided by
	// the server (canReadAll); the chats list has no such flag and keeps the messenger-wide read.
	const ReadAllOperation = {
		isAvailableFor(folder) {
			if (!folder) {
				return false;
			}
			return folder.canReadAll === true || folder.code === im_v2_const.SystemFolderCode.default;
		},
		runByFolder(folder) {
			// The recent list has no read of its own: it is served by the messenger-wide call, which clears
			// the counters of every section.
			if (folder.code === im_v2_const.SystemFolderCode.default) {
				new im_v2_provider_service_chat.ChatService().readAll();
				return;
			}
			new im_v2_provider_service_chat.ChatService().readAllByFolder(folder.id, getFolderDefinitions(folder));
		},
		runBySection(section, parentChatId) {
			new im_v2_provider_service_chat.ChatService().readAllByRecentType(section, parentChatId);
		}
	};

	// Test label of every item of this menu is `{menu id}-{action}`, as in the folder menus.
	const MENU_ID$1 = 'im-list-read-all-menu';
	class ReadAllMenu extends BaseMenu {
		constructor() {
			super();
			this.id = MENU_ID$1;
		}
		getMenuItems() {
			return [this.getReadAllItem()];
		}
		getReadAllItem() {
			return {
				title: main_core.Loc.getMessage('IM_LIB_MENU_READ_ALL_CHATS'),
				icon: ui_iconSet_api_core.Outline.CHATS_WITH_CHECK,
				dataset: {
					testid: `${MENU_ID$1}-read-all`
				},
				onClick: () => {
					im_v2_lib_analytics.Analytics.getInstance().recentHeaderMenu.onReadAllFolderFromButton(this.context.folder);
					ReadAllOperation.runByFolder(this.context.folder);
				}
			};
		}
	}

	const notifyError = error => {
		if (error.code === im_v2_const.ErrorCode.file.videoNoteDownloadRestricted) {
			im_v2_lib_notifier.Notifier.file.onVideoNoteDownloadRestricted();
			return;
		}
		im_v2_lib_notifier.Notifier.onDefaultError();
	};
	const downloadVideoNote = async file => {
		try {
			const diskService = new im_v2_provider_service_disk.DiskService();
			const urlDownload = await diskService.getDownloadUrl(file.id);

			// The store keeps the model it has, so the fresh address travels in a copy of it.
			if (!im_v2_lib_utils.Utils.file.downloadFiles([{
				...file,
				urlDownload
			}])) {
				im_v2_lib_notifier.Notifier.file.onVideoNoteDownloadRestricted();
			}
		} catch (error) {
			notifyError(error);
		}
	};
	const MenuFileActions = {
		// Both the address and the flag that shows the item are page load snapshots, so a video note asks
		// the server again. One request binds one file, so a plain attachment is downloaded as it is.
		async download(file) {
			if (!file.isVideoNote) {
				im_v2_lib_utils.Utils.file.downloadFiles([file]);
				return;
			}
			await downloadVideoNote(file);
		},
		notifyError
	};

	const MenuSectionCode$3 = {
		first: 'first',
		second: 'second'};

	// Test label of every item of this menu is `{menu id}-{action}` - the same rule the folder panel item
	// menu follows, so a label never has to be looked up to be known.
	const MENU_ID = 'im-recent-context-menu';
	const HIDDEN_FOLDERS_SECTION_CODE = 'hidden-folders';
	const FOLDER_SUBMENU_MAX_HEIGHT = 380;
	class RecentMenu extends BaseMenu {
		constructor(applicationContext) {
			super();
			this.id = MENU_ID;
			this.chatService = new im_v2_provider_service_chat.ChatService();
			this.callManager = im_v2_lib_call.CallManager.getInstance();
			this.permissionManager = im_v2_lib_permission.PermissionManager.getInstance();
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
		getMenuClassName() {
			return this.context.compactMode ? '' : super.getMenuClassName();
		}
		getMenuItems() {
			if (this.#isInvitationActive()) {
				const firstGroupItems = [this.getSendMessageItem(), this.getOpenProfileItem()];
				return [...this.groupItems(firstGroupItems, MenuSectionCode$3.first), ...this.groupItems(this.getInviteItems(), MenuSectionCode$3.second)];
			}
			return [this.getUnreadMessageItem(), this.getPinMessageItem(), this.getAddToFolderItem(), this.getMuteItem(), this.getOpenProfileItem(), this.getChatsWithUserItem(), this.getHideItem(), this.getLeaveItem()];
		}
		getMenuGroups() {
			if (this.#isInvitationActive()) {
				return [{
					code: MenuSectionCode$3.first
				}, {
					code: MenuSectionCode$3.second
				}];
			}
			return [];
		}
		getSendMessageItem() {
			return {
				title: main_core.Loc.getMessage('IM_LIB_MENU_WRITE_V2'),
				onClick: () => {
					void im_public.Messenger.openChat(this.context.dialogId);
				}
			};
		}
		getOpenItem() {
			return {
				title: main_core.Loc.getMessage('IM_LIB_MENU_OPEN'),
				onClick: () => {
					void im_public.Messenger.openChat(this.context.dialogId);
				}
			};
		}
		getUnreadMessageItem() {
			const {
				recentItem,
				dialogId
			} = this.context;
			if (!recentItem || this.isGuestRole()) {
				return null;
			}
			const showReadOption = this.hasCounter();
			return {
				title: showReadOption ? main_core.Loc.getMessage('IM_LIB_MENU_READ') : main_core.Loc.getMessage('IM_LIB_MENU_UNREAD'),
				onClick: () => {
					if (showReadOption) {
						this.chatService.readDialog(dialogId);
						im_v2_lib_analytics.Analytics.getInstance().recentContextMenu.onRead(dialogId);
					} else {
						this.chatService.unreadDialog(dialogId);
						im_v2_lib_analytics.Analytics.getInstance().recentContextMenu.onUnread(dialogId);
					}
				}
			};
		}
		getPinMessageItem() {
			const {
				dialogId,
				folderId
			} = this.context;
			if (this.isGuestRole()) {
				return null;
			}
			const isPinned = this.#isChatPinned();
			return {
				title: isPinned ? main_core.Loc.getMessage('IM_LIB_MENU_UNPIN_MSGVER_1') : main_core.Loc.getMessage('IM_LIB_MENU_PIN_MSGVER_1'),
				// the marker follows the state the item offers, so a test reads it without the phrase
				dataset: {
					testid: isPinned ? 'im-recent-context-menu-item-unpin' : 'im-recent-context-menu-item-pin'
				},
				onClick: () => {
					if (isPinned) {
						this.chatService.unpinChat(dialogId, folderId);
						im_v2_lib_analytics.Analytics.getInstance().recentContextMenu.onUnpin(dialogId);
					} else {
						this.chatService.pinChat(dialogId, folderId);
						im_v2_lib_analytics.Analytics.getInstance().recentContextMenu.onPin(dialogId);
					}
					this.#announcePinResult(!isPinned);
				}
			};
		}
		getAddToFolderItem() {
			if (!im_v2_lib_feature.FeatureManager.isFeatureAvailable(im_v2_lib_feature.Feature.isChatFoldersWebAvailable)) {
				return null;
			}
			const {
				chatId,
				type
			} = this.store.getters['chats/get'](this.context.dialogId, true);
			if (!chatId) {
				return null;
			}
			if (!im_v2_lib_folder.FolderManager.canChatBeInFolder(type)) {
				return null;
			}
			const personalFolders = this.store.getters['recent/folders/getPersonalList'];
			const items = personalFolders.length === 0 ? [this.#getCreateFolderMenuItem()] : this.#getFolderTargetMenuItems(personalFolders, chatId);
			return {
				title: main_core.Loc.getMessage('IM_LIB_MENU_ADD_TO_FOLDER'),
				dataset: {
					testid: `${MENU_ID}-add-to-folder`
				},
				subMenu: {
					items,
					sections: [{
						code: HIDDEN_FOLDERS_SECTION_CODE,
						title: main_core.Loc.getMessage('IM_LIB_MENU_FOLDER_HIDDEN_SECTION')
					}],
					maxHeight: FOLDER_SUBMENU_MAX_HEIGHT
				}
			};
		}
		getMuteItem() {
			const {
				dialogId
			} = this.context;
			const canMute = this.permissionManager.canPerformActionByRole(im_v2_const.ActionByRole.mute, dialogId);
			if (!canMute) {
				return null;
			}
			const {
				isMuted
			} = this.store.getters['chats/get'](dialogId, true);
			return {
				title: isMuted ? main_core.Loc.getMessage('IM_LIB_MENU_UNMUTE_2') : main_core.Loc.getMessage('IM_LIB_MENU_MUTE_2'),
				onClick: () => {
					if (isMuted) {
						this.chatService.unmuteChat(dialogId);
						im_v2_lib_analytics.Analytics.getInstance().recentContextMenu.onUnmute(dialogId);
					} else {
						this.chatService.muteChat(dialogId);
						im_v2_lib_analytics.Analytics.getInstance().recentContextMenu.onMute(dialogId);
					}
				}
			};
		}
		getOpenProfileItem() {
			if (!this.isUser() || this.isBot() || this.isCurrentUserGuest() || this.isGuest()) {
				return null;
			}
			const profileUri = im_v2_lib_utils.Utils.user.getProfileLink(this.context.dialogId);
			return {
				title: main_core.Loc.getMessage('IM_LIB_MENU_OPEN_PROFILE_V2'),
				onClick: () => {
					BX.SidePanel.Instance.open(profileUri);
					im_v2_lib_analytics.Analytics.getInstance().recentContextMenu.onOpenProfile(this.context.dialogId);
				}
			};
		}
		getHideItem() {
			if (!this.#canHideChat()) {
				return null;
			}
			return {
				title: main_core.Loc.getMessage('IM_LIB_MENU_HIDE_MSGVER_1'),
				onClick: () => {
					im_v2_provider_service_recent.LegacyRecentService.getInstance().hideChat(this.context.dialogId);
					im_v2_lib_analytics.Analytics.getInstance().recentContextMenu.onHide(this.context.dialogId);
				}
			};
		}
		getLeaveItem() {
			if (this.isCollabChat()) {
				return this.#leaveCollab();
			}
			return this.#leaveChat();
		}
		getChatsWithUserItem() {
			if (!this.isUser() || this.isBot() || this.isChatWithCurrentUser()) {
				return null;
			}
			const isAnyChatOpened = this.store.getters['application/getLayout'].entityId.length > 0;
			return {
				title: main_core.Loc.getMessage('IM_LIB_MENU_FIND_SHARED_CHATS'),
				onClick: async () => {
					if (!isAnyChatOpened) {
						await im_public.Messenger.openChat(this.context.dialogId);
					}
					this.emitter.emit(im_v2_const.EventType.sidebar.open, {
						panel: im_v2_const.SidebarDetailBlock.chatsWithUser,
						standalone: true,
						dialogId: this.context.dialogId
					});
					im_v2_lib_analytics.Analytics.getInstance().recentContextMenu.onFindChatsWithUser(this.context.dialogId);
				}
			};
		}

		// region invitation
		getInviteItems() {
			const {
				recentItem
			} = this.context;
			if (!recentItem) {
				return [];
			}
			const items = [];
			let canInvite; // TODO change to APPLICATION variable
			if (main_core.Type.isUndefined(BX.MessengerProxy)) {
				canInvite = true;
				console.error('BX.MessengerProxy.canInvite() method not found in v2 version!');
			} else {
				canInvite = BX.MessengerProxy.canInvite();
			}
			const canManageInvite = canInvite && im_v2_application_core.Core.getUserId() === recentItem.invitation.originator;
			if (canManageInvite) {
				items.push(this.getResendInviteItem(), this.getCancelInviteItem());
			}
			return items;
		}
		getResendInviteItem() {
			const {
				recentItem,
				dialogId
			} = this.context;
			if (!recentItem || !this.#canResendInvitation()) {
				return null;
			}
			return {
				title: main_core.Loc.getMessage('IM_LIB_INVITE_RESEND'),
				onClick: () => {
					im_v2_lib_invite.InviteManager.resendInvite(dialogId);
				}
			};
		}
		getCancelInviteItem() {
			return {
				title: main_core.Loc.getMessage('IM_LIB_INVITE_CANCEL'),
				onClick: () => {
					ui_dialogs_messagebox.MessageBox.show({
						message: main_core.Loc.getMessage('IM_LIB_INVITE_CANCEL_CONFIRM'),
						modal: true,
						buttons: ui_dialogs_messagebox.MessageBoxButtons.OK_CANCEL,
						onOk: messageBox => {
							im_v2_lib_invite.InviteManager.cancelInvite(this.context.dialogId);
							messageBox.close();
						},
						onCancel: messageBox => {
							messageBox.close();
						}
					});
				}
			};
		}
		// endregion

		getChat() {
			return this.store.getters['chats/get'](this.context.dialogId, true);
		}
		isUser() {
			return this.store.getters['chats/isUser'](this.context.dialogId);
		}
		isBot() {
			if (!this.isUser()) {
				return false;
			}
			const user = this.store.getters['users/get'](this.context.dialogId);
			return user.type === im_v2_const.UserType.bot;
		}
		isGuest() {
			if (!this.isUser()) {
				return false;
			}
			return this.store.getters['users/isGuest'](this.context.dialogId);
		}
		isCurrentUserGuest() {
			return this.store.getters['users/isGuest'](this.getCurrentUserId());
		}
		isChannel() {
			return im_v2_lib_channel.ChannelManager.isChannel(this.context.dialogId);
		}
		isCollabChat() {
			const {
				type
			} = this.store.getters['chats/get'](this.context.dialogId, true);
			return type === im_v2_const.ChatType.collab;
		}
		isOpenChat() {
			const {
				type
			} = this.store.getters['chats/get'](this.context.dialogId, true);
			return type === im_v2_const.ChatType.open;
		}
		isGuestRole() {
			const {
				role
			} = this.store.getters['chats/get'](this.context.dialogId, true);
			return role === im_v2_const.UserRole.guest;
		}
		isChatWithCurrentUser() {
			return this.getCurrentUserId() === Number.parseInt(this.context.dialogId, 10);
		}
		hasCounter() {
			const {
				dialogId
			} = this.context;
			const {
				chatId
			} = this.store.getters['chats/get'](dialogId, true);
			const chatCounter = this.store.getters['counters/getCounterByChatId'](chatId);
			const childrenCounter = this.store.getters['counters/getChildrenTotalCounter'](chatId);
			const isChatMarkedUnread = this.store.getters['counters/getUnreadStatus'](chatId);
			return isChatMarkedUnread || chatCounter > 0 || childrenCounter > 0;
		}
		#leaveChat() {
			const canLeaveChat = this.permissionManager.canPerformActionByRole(im_v2_const.ActionByRole.leave, this.context.dialogId);
			if (!canLeaveChat) {
				return null;
			}
			const title = this.isChannel() ? main_core.Loc.getMessage('IM_LIB_MENU_LEAVE_CHANNEL') : main_core.Loc.getMessage('IM_LIB_MENU_LEAVE_MSGVER_1');
			return {
				title,
				onClick: async () => {
					const userChoice = await im_v2_lib_confirm.showLeaveChatConfirm(this.context.dialogId);
					if (userChoice === true) {
						this.chatService.leaveChat(this.context.dialogId);
						im_v2_lib_analytics.Analytics.getInstance().recentContextMenu.onLeave(this.context.dialogId);
					}
				}
			};
		}
		#leaveCollab() {
			const canLeaveChat = this.permissionManager.canPerformActionByRole(im_v2_const.ActionByRole.leave, this.context.dialogId);
			const canLeaveCollab = this.permissionManager.canPerformActionByUserType(im_v2_const.ActionByUserType.leaveCollab);
			if (!canLeaveChat || !canLeaveCollab) {
				return null;
			}
			return {
				title: main_core.Loc.getMessage('IM_LIB_MENU_LEAVE_MSGVER_1'),
				onClick: async () => {
					const userChoice = await im_v2_lib_confirm.showLeaveChatConfirm(this.context.dialogId);
					if (!userChoice) {
						return;
					}
					this.chatService.leaveCollab(this.context.dialogId);
				}
			};
		}
		#canHideChat() {
			const {
				dialogId
			} = this.context;
			const recentItem = this.#getRecentItem();
			if (!recentItem) {
				return null;
			}
			const isInvitation = this.#isInvitationActive();
			const isFakeUser = recentItem.isFakeElement;
			const isAiAssistantBot = this.store.getters['users/bots/isAiAssistant'](dialogId);
			const isGuest = this.store.getters['users/isGuest'](im_v2_application_core.Core.getUserId());
			return !isInvitation && !isFakeUser && !isAiAssistantBot && !isGuest;
		}
		#getRecentItem() {
			return this.context.recentItem || this.store.getters['recent/get'](this.context.dialogId);
		}

		/**
		 * The row only moves between the blocks of the list and changes its icon - nothing a screen
		 * reader would report. The gesture is scoped, so the announcement names the folder it acted in;
		 * the header menu leaves the scope to the server and cannot name it, and there the fact of the
		 * pin is all that stays true.
		 */
		#announcePinResult(pinned) {
			const folderTitle = this.#getContextFolderTitle();
			if (folderTitle === null) {
				ui_a11y.LiveAnnouncer.announce(main_core.Loc.getMessage(pinned ? 'IM_LIB_MENU_PIN_ANNOUNCEMENT' : 'IM_LIB_MENU_UNPIN_ANNOUNCEMENT'));
				return;
			}
			ui_a11y.LiveAnnouncer.announce(main_core.Loc.getMessage(pinned ? 'IM_LIB_MENU_PIN_FOLDER_ANNOUNCEMENT' : 'IM_LIB_MENU_UNPIN_FOLDER_ANNOUNCEMENT', {
				'#NAME#': folderTitle
			}));
		}

		// A folder the store cannot name yet is the same case as no folder at all: better an unqualified
		// fact than a place named by an empty pair of quotes.
		#getContextFolderTitle() {
			const {
				folderId
			} = this.context;
			if (!main_core.Type.isNumber(folderId)) {
				return null;
			}
			const folder = this.store.getters['recent/folders/getById'](folderId);
			return main_core.Type.isStringFilled(folder?.title) ? folder.title : null;
		}

		// The same rule the reading side follows (see RecentManager.getPinnedIds): the set of a folder is
		// an answer only while the server writes pins per folder. Then the same chat is pinned in one
		// folder and loose in another, and the flag of the row is the state of the lists without a folder.
		// With the feature off the server fans a copy of the pin out to every eligible folder without
		// naming one in the event, so no set of a folder is up to date and the flag of the row is the only
		// fact left.
		#isChatPinned() {
			const {
				dialogId,
				folderId
			} = this.context;
			const useFolderSet = main_core.Type.isNumber(folderId) && im_v2_lib_feature.FeatureManager.isFeatureAvailable(im_v2_lib_feature.Feature.isFolderScopedPinsAvailable);
			if (useFolderSet) {
				return this.store.getters['recent/pinned/getByFolder'](folderId).has(String(dialogId));
			}
			return this.#getRecentItem()?.pinned === true;
		}
		#isInvitationActive() {
			const {
				recentItem
			} = this.context;
			if (!recentItem || !recentItem.invitation) {
				return false;
			}
			return recentItem.invitation.isActive;
		}
		#canResendInvitation() {
			const {
				recentItem
			} = this.context;
			if (!recentItem || !recentItem.invitation) {
				return false;
			}
			return recentItem.invitation.canResend;
		}

		// A hidden folder stays a target: the menu only sets it apart under a caption of its own.
		#getFolderTargetMenuItems(folders, chatId) {
			const hiddenFolders = this.store.getters['recent/folders/getHiddenList'];
			const hiddenIds = new Set(hiddenFolders.map(folder => folder.id));
			return folders.map(folder => {
				const item = this.#getFolderTargetMenuItem(folder, chatId);
				return hiddenIds.has(folder.id) ? {
					...item,
					sectionCode: HIDDEN_FOLDERS_SECTION_CODE
				} : item;
			});
		}
		#getCreateFolderMenuItem() {
			return {
				title: main_core.Loc.getMessage('IM_LIB_MENU_CREATE_FOLDER'),
				dataset: {
					testid: `${MENU_ID}-create-folder`
				},
				onClick: () => {
					im_v2_lib_analytics.Analytics.getInstance().folder.onClickCreateFolder();
					im_v2_lib_folder.FolderManager.startCreation();
					this.menuInstance.close();
				}
			};
		}
		#getFolderTargetMenuItem(folder, chatId) {
			const {
				definition: {
					chats
				}
			} = folder;
			if (chats.some(chat => chat.chatId === chatId)) {
				return this.#getSelectedFolderMenuItem(folder);
			}
			if (chats.length >= im_v2_lib_folder.FolderManager.getMaxChatsPerFolder()) {
				return this.#getFullFolderMenuItem(folder);
			}
			return this.#getAvailableFolderMenuItem(folder, chatId);
		}
		#getSelectedFolderMenuItem(folder) {
			return {
				title: folder.title,
				isSelected: true,
				design: ui_system_menu.MenuItemDesign.Disabled,
				dataset: {
					testid: `${MENU_ID}-folder-${folder.id}`
				}
			};
		}
		#getFullFolderMenuItem(folder) {
			return {
				title: folder.title,
				design: ui_system_menu.MenuItemDesign.Disabled,
				subtitle: main_core.Loc.getMessage('IM_LIB_MENU_FOLDER_FULL'),
				dataset: {
					testid: `${MENU_ID}-folder-${folder.id}`
				}
			};
		}
		#getAvailableFolderMenuItem(folder, chatId) {
			return {
				title: folder.title,
				dataset: {
					testid: `${MENU_ID}-folder-${folder.id}`
				},
				onClick: () => {
					im_v2_lib_analytics.Analytics.getInstance().folder.onAddToFolder({
						dialogId: this.context.dialogId,
						subSection: im_v2_lib_analytics.AnalyticsSubSection.recentContextMenu
					});
					void new im_v2_provider_service_folder.FolderService().addChats(folder.id, [{
						chatId,
						dialogId: this.context.dialogId
					}]);
					this.menuInstance.close();
				}
			};
		}
	}

	const MenuSectionCode$2 = {
		first: 'first',
		second: 'second'
	};

	/**
	 * The menu of a thread as a whole - the "..." of its header on every surface a thread is shown on: the
	 * docked panel, the expanded one and the panel of the sidebar. Its items address the thread itself and
	 * not a single reply of it, so each of them speaks about the pair the thread hangs on: the parent chat
	 * and the message the discussion grew from.
	 */
	class ThreadMenu extends BaseMenu {
		constructor(applicationContext) {
			super();
			this.id = 'im-thread-context-menu';
			const {
				emitter
			} = applicationContext;
			this.emitter = emitter;
		}
		getMenuItems() {
			const firstGroupItems = [this.getFollowItem(), this.getGoToMessageItem(), this.getMarkItem(), this.getCopyLinkItem()];
			return [...this.groupItems(firstGroupItems, MenuSectionCode$2.first), ...this.groupItems([this.getCopyIdItem()], MenuSectionCode$2.second)];
		}
		getMenuGroups() {
			return [{
				code: MenuSectionCode$2.first
			}, {
				code: MenuSectionCode$2.second
			}];
		}

		/**
		 * AC-017: the item and the toggle of the header switch one state. Both read
		 * `messages/comments/isUserSubscribed` of the root post and both write through `CommentsService`,
		 * so a change made by either of them is the change the other shows.
		 */
		getFollowItem() {
			const threadRoot = this.#getThreadRoot();
			if (!threadRoot || !im_v2_lib_channel.ThreadManager.canSubscribe(threadRoot.parentDialogId)) {
				return null;
			}
			const {
				postId
			} = threadRoot;
			const isSubscribed = this.store.getters['messages/comments/isUserSubscribed'](postId);
			return {
				title: isSubscribed ? main_core.Loc.getMessage('IM_LIB_MENU_THREAD_UNFOLLOW') : main_core.Loc.getMessage('IM_LIB_MENU_THREAD_FOLLOW'),
				// the icon speaks of the action the item performs, not of the state it is read in: the
				// open eye offers to follow, the crossed out one offers to stop
				icon: isSubscribed ? ui_iconSet_api_core.Outline.CROSSED_EYE : ui_iconSet_api_core.Outline.OBSERVER,
				dataset: {
					testid: 'im-thread-menu-follow'
				},
				onClick: () => {
					if (isSubscribed) {
						im_v2_provider_service_comments.CommentsService.unsubscribe(postId, im_v2_provider_service_comments.CommentSubscriptionSource.threadContextMenu);
						return;
					}
					im_v2_provider_service_comments.CommentsService.subscribe(postId, im_v2_provider_service_comments.CommentSubscriptionSource.threadContextMenu);
				}
			};
		}

		/**
		 * The gesture out of the thread leads to the message it grew from, in the parent chat. The wording
		 * is the one the same action carries in the menu of a message - the mock-up calls it differently,
		 * but the phrase is shared with the chats and belongs to neither of them alone.
		 */
		getGoToMessageItem() {
			const threadRoot = this.#getThreadRoot();
			if (!threadRoot) {
				return null;
			}
			return {
				title: main_core.Loc.getMessage('IM_LIB_MENU_GO_TO_MESSAGE'),
				icon: ui_iconSet_api_core.Outline.GO_TO_MESSAGE,
				dataset: {
					testid: 'im-thread-menu-go-to-message'
				},
				onClick: () => {
					im_v2_lib_analytics.Analytics.getInstance().thread.onGoToSourceMessage(this.context.dialogId);
					this.emitter.emit(im_v2_const.EventType.dialog.goToMessageContext, {
						messageId: threadRoot.postId,
						dialogId: threadRoot.parentDialogId
					});
				}
			};
		}

		/**
		 * AC-029: the read-later gesture of the thread as a whole. The plate of the thread lights up from
		 * the counter of the thread chat (`counters/getCounterByChatId`, `comments-panel.ts:99-101`), so the
		 * mark has to create a real unread inside the thread: marking the root post in the parent chat would
		 * light the parent feed up and leave the plate exactly as it was. `im.v2.Chat.Message.mark` is no
		 * option either - it writes `markedId` of a recent row, and a thread has none (CONTRACT-UNREAD-01).
		 * Guests are refused the gesture, the way the menu of a recent row refuses it (`recent.js:145`).
		 */
		getMarkItem() {
			if (this.store.getters['users/isGuest'](this.getCurrentUserId())) {
				return null;
			}
			const {
				chatId
			} = this.store.getters['chats/get'](this.context.dialogId, true);
			const messageId = this.#getMessageToUnreadFrom(chatId);
			if (!messageId) {
				return null;
			}
			return {
				title: main_core.Loc.getMessage('IM_LIB_MENU_UNREAD'),
				icon: ui_iconSet_api_core.Outline.NEW_MESSAGE,
				dataset: {
					testid: 'im-thread-menu-unread'
				},
				onClick: () => {
					// AC-029: the same gesture on a single reply keeps the sub-section of the menu of a
					// message; this one names the menu of the thread and speaks about the thread as a whole
					im_v2_lib_analytics.Analytics.getInstance().thread.onMark(this.context.dialogId);
					const messageService = new im_v2_provider_service_message.MessageService({
						chatId
					});
					messageService.unreadFromMessage(messageId);
				}
			};
		}

		// LINK-01: the link names the parent chat and the root message and asks for the thread to be
		// expanded there - the same address the menu of a reply builds, because a thread has no other one.
		getCopyLinkItem() {
			const threadRoot = this.#getThreadRoot();
			if (!threadRoot) {
				return null;
			}
			return {
				title: main_core.Loc.getMessage('IM_LIB_MENU_THREAD_COPY_LINK'),
				icon: ui_iconSet_api_core.Outline.LINK,
				dataset: {
					testid: 'im-thread-menu-copy-link'
				},
				onClick: () => {
					im_v2_lib_analytics.Analytics.getInstance().thread.onCopyLink(this.context.dialogId);
					const link = new URL(im_v2_lib_chat.ChatManager.buildMessageLink(threadRoot.parentDialogId, threadRoot.postId));
					link.searchParams.set(im_v2_const.GetParameter.openThread, im_v2_const.ThreadLinkFlag);
					if (BX.clipboard?.copy(link.toString())) {
						im_v2_lib_notifier.Notifier.message.onCopyLinkComplete();
					}
				}
			};
		}

		// AC-031 offers the identifier of the thread in its sidebar; the header of the thread reaches the
		// same action without opening one. Guests are refused it, as everywhere else in the messenger.
		getCopyIdItem() {
			if (this.store.getters['users/isGuest'](this.getCurrentUserId())) {
				return null;
			}
			return {
				title: main_core.Loc.getMessage('IM_LIB_MENU_THREAD_COPY_ID'),
				icon: ui_iconSet_api_core.Outline.COPY,
				dataset: {
					testid: 'im-thread-menu-copy-id'
				},
				onClick: async () => {
					im_v2_lib_analytics.Analytics.getInstance().thread.onCopyId(this.context.dialogId);
					await im_v2_lib_utils.Utils.text.copyToClipboard(this.context.dialogId);
					im_v2_lib_notifier.Notifier.chat.onCopyIdComplete();
				}
			};
		}

		/**
		 * The reply the unread range starts at. A thread that still holds unread replies keeps its own
		 * border: marking from a later message would narrow the range and shrink the counter the plate
		 * already shows (CONTRACT-UNREAD-01). A thread read to the end takes its last foreign reply - the
		 * form the ADR names for this gesture, "the last reply becomes unread again".
		 */
		#getMessageToUnreadFrom(chatId) {
			const firstUnread = this.store.getters['messages/getFirstUnread'](chatId);
			if (firstUnread > 0) {
				return firstUnread;
			}

			/**
			 * An own message is never sent to the server: `Unreader::unreadTo` excludes the author from the
			 * insert and refuses a range made of own messages alone with `NOTHING_TO_UNREAD`. A thread the
			 * user answered by themselves is left without the item instead of an error after the click
			 * (AC-045). The search itself belongs to the model, next to `getLastOwnMessageId` - it knows
			 * the collection and skips the drafts of the sending queue on its own.
			 */
			return this.store.getters['messages/getLastForeignMessageId'](chatId);
		}

		// Every item but the identifier and the read-later mark speaks about the pair the thread hangs on,
		// and those items are not offered while the pair is unknown - the panel outlives the loading of its
		// chat.
		#getThreadRoot() {
			const parentChat = this.store.getters['chats/getParent'](this.context.dialogId);
			const {
				chatId
			} = this.store.getters['chats/get'](this.context.dialogId, true);
			const postId = this.store.getters['messages/comments/getMessageIdByChatId'](chatId);
			if (!parentChat || !postId) {
				return null;
			}
			return {
				parentDialogId: parentChat.dialogId,
				postId
			};
		}
	}

	class UserMenu extends BaseMenu {
		constructor(applicationContext) {
			super();
			this.id = 'bx-im-user-context-menu';
			this.permissionManager = im_v2_lib_permission.PermissionManager.getInstance();
			const {
				emitter
			} = applicationContext;
			this.emitter = emitter;
		}
		getKickItem() {
			const canKick = this.permissionManager.canPerformActionByRole(im_v2_const.ActionByRole.kick, this.context.dialog.dialogId);
			if (!canKick) {
				return null;
			}
			return {
				title: this.#getKickItemText(),
				dataset: {
					testid: `im-user-menu-kick-${this.context.user.id}`
				},
				onClick: async () => {
					const userChoice = await im_v2_lib_confirm.showKickUserConfirm(this.context.dialog.dialogId, this.context.user.id);
					if (userChoice !== true) {
						return;
					}
					void this.#kickUser();
				}
			};
		}
		getMentionItem() {
			return {
				title: main_core.Loc.getMessage('IM_LIB_MENU_USER_MENTION'),
				onClick: () => {
					this.emitter.emit(im_v2_const.EventType.textarea.insertMention, {
						mentionText: this.context.user.name,
						mentionReplacement: im_v2_lib_utils.Utils.text.getMentionBbCode(this.context.user.id, this.context.user.name),
						dialogId: this.context.dialog.dialogId,
						isMentionSymbol: false
					});
				}
			};
		}
		getSendItem() {
			if (this.context.dialog.type === im_v2_const.ChatType.user) {
				return null;
			}
			return {
				title: main_core.Loc.getMessage('IM_LIB_MENU_USER_WRITE'),
				onClick: () => {
					void im_public.Messenger.openChat(this.context.user.id);
				}
			};
		}
		getProfileItem() {
			if (this.isBot() || this.isGuest() || this.isCurrentUserGuest()) {
				return null;
			}
			const profileUri = im_v2_lib_utils.Utils.user.getProfileLink(this.context.user.id);
			return {
				title: main_core.Loc.getMessage('IM_LIB_MENU_OPEN_PROFILE_V2'),
				onClick: () => {
					BX.SidePanel.Instance.open(profileUri);
				}
			};
		}
		isCollabChat() {
			const {
				type
			} = this.store.getters['chats/get'](this.context.dialog.dialogId, true);
			return type === im_v2_const.ChatType.collab;
		}
		isBot() {
			return this.context.user.type === im_v2_const.UserType.bot;
		}
		isGuest() {
			return this.store.getters['users/isGuest'](this.context.user.id);
		}
		isCurrentUserGuest() {
			return this.store.getters['users/isGuest'](this.getCurrentUserId());
		}
		#getKickItemText() {
			if (this.isCollabChat()) {
				return im_v2_lib_collab.CollabManager.getKickUserText();
			}
			return main_core.Loc.getMessage('IM_LIB_MENU_USER_KICK_FROM_CHAT');
		}
		#kickUser() {
			if (this.isCollabChat()) {
				return new im_v2_provider_service_chat.ChatService().kickUserFromCollab(this.context.dialog.dialogId, this.context.user.id);
			}
			return new im_v2_provider_service_chat.ChatService().kickUserFromChat(this.context.dialog.dialogId, this.context.user.id);
		}
	}

	const builtinSmileTypings = [':-)', ':)', ':-(', ':(', ';-)', ';)', ';-(', ';(', ':-D', ':D', ':-P', ':P', ':-O', ':O', ':-o', ':o'];
	const removeSourceFormatting = text => {
		return text.replaceAll(/-{54}(?:\r?\n[^\n]*?\[[^\n]*?](?: #(?:chat\d+|\d+:\d+)\/\d+)?)?\r?\n([\S\s]*?)-{54}(?:\r?\n)?/g, '$1').replaceAll(/^(?:>>)+/gm, '').replaceAll(/\[\/?(?:b|i|u|s|code|icode)]/gi, '').replaceAll(/\[(?:color|size|font)=[^\]]+]|\[\/(?:color|size|font)]/gi, '');
	};
	const isKnownTextSource = message => {
		return main_core.Type.isPlainObject(message) && main_core.Type.isString(message.text) && main_core.Type.isInteger(message.replyId) && message.replyId >= 0 && main_core.Type.isArray(message.files) && message.files.length === 0 && main_core.Type.isArray(message.attach) && message.attach.length === 0 && message.componentId === im_v2_const.MessageComponent.default;
	};
	const isEmojiOrSmileOnlyAiTaskSource = (message, quoteData = []) => {
		if (!main_core.Type.isArray(quoteData)) {
			return false;
		}
		const sources = [message, ...quoteData];
		if (!sources.every(source => isKnownTextSource(source))) {
			return false;
		}
		const text = sources.map(source => removeSourceFormatting(source.text)).join('\n');
		if (text.trim().length === 0) {
			return false;
		}
		const smiles = im_v2_lib_smileManager.SmileManager.getInstance().smileList?.smiles ?? [];
		const typings = [...builtinSmileTypings, ...smiles.map(smile => smile.typing).filter(typing => main_core.Type.isStringFilled(typing))].sort((first, second) => second.length - first.length).map(typing => im_v2_lib_utils.Utils.text.escapeRegex(typing));
		const withoutSmiles = typings.length > 0 ? text.replaceAll(new RegExp(typings.join('|'), 'g'), '') : text;
		return im_v2_lib_utils.Utils.text.isEmojiOnly(withoutSmiles);
	};

	let iconTemplate = null;

	/**
	 * The icon set of the design system carries no "pin for me" glyph yet, only the plain `pin`, so it
	 * lives here as markup and reaches the menu item through its `svg` option. `currentColor` carries
	 * in the `base-5` the menu gives the icons around it.
	 *
	 * The markup is read once and every menu gets a copy of the node: the paths never change, and the
	 * node itself cannot be shared - the menu that opens takes it into its own DOM.
	 */
	const renderPinForMeIcon = () => {
		iconTemplate ??= renderIconNode();
		return iconTemplate.cloneNode(true);
	};
	const renderIconNode = () => {
		return main_core.Tag.render`
		<svg width="24" height="24" viewBox="0 0 24 24" fill="none" style="color: var(--ui-color-base-5)" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
			<path fill-rule="evenodd" clip-rule="evenodd" d="M15.3702 8.16211C15.9402 7.32266 16.9832 7.30478 17.6065 7.7041C17.6118 7.70752 17.6169 7.71129 17.6221 7.71484L20.9024 9.94629C21.55 10.3886 21.8682 11.3764 21.3116 12.1963C20.754 13.0174 19.7193 13.0823 19.0704 12.6396L19.0596 12.6338L17.0616 16.6748L17.1427 16.7305C17.728 17.1647 18.0967 18.1022 17.5137 18.9609C16.9404 19.8053 15.9399 19.8458 15.3038 19.4492C15.296 19.4444 15.2879 19.4397 15.2803 19.4346L13.7696 18.4072L13.6612 18.333L11.9669 20.8301C11.7497 21.1498 11.314 21.2327 10.9942 21.0156C10.6747 20.7984 10.5916 20.3627 10.8087 20.043L12.505 17.5439L12.3682 17.4512L10.879 16.4375C10.8734 16.4337 10.8669 16.4297 10.8614 16.4258C10.2216 15.9623 9.96538 14.9739 10.4991 14.1875C11.0018 13.4468 11.9146 13.2993 12.5733 13.6338L12.7022 13.707L12.7843 13.7627L15.7999 10.4141L15.793 10.4092C15.7875 10.4054 15.7818 10.4014 15.7764 10.3975C15.1939 9.97555 14.7909 9.01566 15.3702 8.16211ZM16.6788 8.85254C16.6206 8.86148 16.5698 8.88814 16.5284 8.94922C16.4886 9.00804 16.4855 9.05782 16.4981 9.10938C16.5144 9.17543 16.5578 9.23362 16.5977 9.2627L17.252 9.70898C17.4187 9.82274 17.5276 10.0028 17.5518 10.2031C17.576 10.4038 17.5123 10.6057 17.377 10.7559L13.4161 15.1543C13.1817 15.4143 12.7904 15.4608 12.501 15.2637L11.9473 14.8857L11.8946 14.8672C11.8716 14.8629 11.8436 14.8614 11.8126 14.8672C11.7597 14.8771 11.7034 14.9058 11.6573 14.9736C11.6126 15.0395 11.6047 15.106 11.6163 15.167C11.629 15.2339 11.6618 15.2753 11.6798 15.29L13.1563 16.2939L13.1573 16.2949L16.044 18.2617C16.0832 18.2861 16.1424 18.2993 16.1973 18.29C16.2385 18.283 16.2955 18.2607 16.3546 18.1738C16.3858 18.1278 16.398 18.0922 16.4024 18.0684C16.4069 18.0439 16.406 18.0194 16.4005 17.9951C16.3884 17.9428 16.3536 17.8917 16.3126 17.8594L15.7706 17.4883C15.4822 17.2917 15.3826 16.9135 15.5372 16.6006L18.1622 11.293L18.1993 11.2266C18.2934 11.0788 18.4402 10.9699 18.6114 10.9248C18.8071 10.8735 19.0164 10.9095 19.1837 11.0234L19.8575 11.4834L19.8594 11.4844C19.8865 11.5025 19.942 11.5197 20.005 11.5098C20.0568 11.5014 20.1088 11.4758 20.1534 11.4102C20.198 11.3444 20.2033 11.285 20.1915 11.2314C20.1771 11.1669 20.1391 11.1208 20.1124 11.1025L16.8507 8.88281L16.7794 8.85547C16.7496 8.84931 16.7145 8.84715 16.6788 8.85254Z" fill="currentColor"/>
			<path d="M8.38093 13.1641C8.74495 13.0342 9.14548 13.2239 9.27546 13.5879C9.40514 13.9518 9.21549 14.3524 8.85164 14.4824C8.79093 14.5041 8.7313 14.5268 8.67292 14.5498C6.78912 15.2925 5.99101 16.7738 5.80476 18.2461H9.12019C9.50651 18.2464 9.81941 18.5599 9.81941 18.9463C9.81913 19.3324 9.50633 19.6462 9.12019 19.6465H5.56843C4.91809 19.6463 4.32447 19.1069 4.38289 18.3818L4.42293 18.0127C4.67543 16.1582 5.72774 14.2058 8.15925 13.2471C8.23192 13.2184 8.30603 13.1908 8.38093 13.1641Z" fill="currentColor"/>
			<path d="M11.4844 3.79102C13.3009 3.79102 14.461 4.87173 14.9571 6.2207C15.0903 6.58349 14.9039 6.98675 14.5411 7.12012C14.1785 7.25297 13.7761 7.06655 13.6427 6.7041C13.3183 5.82215 12.6295 5.19141 11.4844 5.19141C11.2799 5.19149 11.0225 5.23908 10.7657 5.32422C10.5066 5.41014 10.2978 5.51713 10.1817 5.60254C9.31422 6.2414 8.95158 7.54947 9.22175 8.78027C9.48645 9.98499 10.2861 10.8464 11.4844 10.8467C11.871 10.8467 12.1846 11.1603 12.1846 11.5469C12.1842 11.9331 11.8708 12.2461 11.4844 12.2461C9.42377 12.2458 8.21005 10.7035 7.85359 9.08008C7.50289 7.48235 7.91173 5.53598 9.35164 4.47559C9.61874 4.27896 9.97106 4.11257 10.3253 3.99512C10.6817 3.87699 11.0913 3.79109 11.4844 3.79102Z" fill="currentColor"/>
		</svg>
	`;
	};

	const MenuSectionCode$1 = {
		messageAudience: 'messageAudience',
		first: 'first',
		second: 'second',
		third: 'third'
	};
	const NestedMenuSectionCode = {
		first: 'first',
		second: 'second',
		third: 'third'
	};

	// Where the item is declared by the list that builds it. `nested` alone does not mean the item is
	// rendered inside a submenu: a short nested list is flattened onto the top level.
	const MenuItemPlacement = {
		topLevel: 'top_level',
		nested: 'nested'
	};
	// The nested menu is a popup of its own outside the menu container, so a click inside it is told
	// from a click in a foreign popup menu by this class and not by the shared container class.
	const NESTED_MENU_CLASS = 'bx-im-message-menu__nested-menu';
	const fileIdsFromList = block => {
		return main_core.Type.isArrayFilled(block.fileIds) ? block.fileIds : [];
	};

	// Builder block files are not duplicated in `message.files`, so the menu joins both sources
	// itself. One extractor per block type that carries files; other types contribute nothing.
	const FileIdsByBlockType = {
		file: fileIdsFromList,
		gallery: fileIdsFromList,
		audio: block => main_core.Type.isNumber(block.fileId) ? [block.fileId] : []
	};
	const getPinLimits = () => im_v2_application_core.Core.getApplicationData().pinLimits;

	// A warning before the request only: a server older than the client sends no limits at all, and
	// then the check is dropped instead of falling back to a number in the code.
	const isPinLimitReached = (count, limit) => {
		return main_core.Type.isNumber(limit) && count >= limit;
	};
	class MessageMenu extends BaseMenu {
		#areNestedItemsInSubMenu = false;
		#reactionPanel = null;
		#messageAudienceController = null;
		#reactionPanelClass = null;
		constructor(applicationContext) {
			super();
			this.id = 'bx-im-message-context-menu';
			this.diskService = new im_v2_provider_service_disk.DiskService();
			this.marketManager = im_v2_lib_market.MarketManager.getInstance();
			const {
				emitter
			} = applicationContext;
			this.emitter = emitter;
		}
		getMenuOptions() {
			const options = super.getMenuOptions();
			return {
				...options,
				items: this.#appendMessageAudienceItem(options.items),
				sections: [...options.sections, {
					code: MenuSectionCode$1.messageAudience
				}],
				className: this.getMenuClassName(),
				angle: true,
				offsetLeft: 11,
				minWidth: 238,
				autoHideHandler: this.#shouldHideMenu.bind(this)
			};
		}
		openMenu(context, target) {
			if (this.menuInstance) {
				this.close();
			}
			this.#resetMessageAudience();
			this.#createMessageAudience(context);
			super.openMenu(context, target);
			if (!this.#messageAudienceController) {
				return;
			}
			try {
				this.#messageAudienceController.onMenuOpened(this.menuInstance);
				this.menuInstance.adjustPositionTree();
				this.#openReactionPanel();
			} catch (error) {
				this.#handleMessageAudienceError(error);
			}
		}
		close() {
			this.#resetMessageAudience();
			super.close();
		}
		getMenuItems() {
			const firstGroupItems = [this.getReplyItem(), this.getCreateThreadItem(), this.getCopyItem(), this.getEditItem(), this.getDownloadFileItem(), this.getForwardItem(), this.getAskCopilotItem(), this.getCreateAiTaskItem(), this.isAiTaskFromMessageAvailable() ? null : this.getCreateTaskItem(), ...this.getAdditionalItems()];
			const secondGroupItems = [this.getDeleteItem(), this.getSelectItem()];
			return [...this.groupItems(firstGroupItems, MenuSectionCode$1.first), ...this.groupItems(secondGroupItems, MenuSectionCode$1.second)];
		}
		getMenuGroups() {
			return [{
				code: MenuSectionCode$1.first
			}, {
				code: MenuSectionCode$1.second
			}];
		}
		getNestedMenuGroups() {
			return [{
				code: NestedMenuSectionCode.first
			}, {
				code: NestedMenuSectionCode.second
			}];
		}
		getSelectItem() {
			if (this.isDeletedMessage() || !this.isRealMessage()) {
				return null;
			}
			return {
				title: main_core.Loc.getMessage('IM_DIALOG_CHAT_MENU_SELECT'),
				icon: ui_iconSet_api_core.Outline.CIRCLE_CHECK,
				onClick: () => {
					im_v2_lib_analytics.Analytics.getInstance().messageContextMenu.onSelect(this.context.dialogId);
					this.emitter.emit(im_v2_const.EventType.dialog.openBulkActionsMode, {
						messageId: this.context.id,
						dialogId: this.context.dialogId
					});
				}
			};
		}
		getReplyItem() {
			return {
				title: main_core.Loc.getMessage('IM_DIALOG_CHAT_MENU_REPLY'),
				onClick: () => {
					im_v2_lib_analytics.Analytics.getInstance().messageContextMenu.onReply(this.context.dialogId);
					this.emitter.emit(im_v2_const.EventType.textarea.replyMessage, {
						messageId: this.context.id,
						dialogId: this.context.dialogId
					});
				},
				icon: ui_iconSet_api_core.Outline.QUOTE
			};
		}
		getCreateThreadItem() {
			if (!im_v2_lib_channel.ThreadManager.canCreateThread(this.context.dialogId)) {
				return null;
			}
			if (!im_v2_lib_messageComponent.canHaveThreadEntry(this.context)) {
				return null;
			}

			// The addition of the menu to the core of AC-001: the item is offered where a thread can be
			// reopened from the plate under the message, and the plate lives on ordinary and file messages
			// alone. The silent entry in the time row keeps no such list on purpose.
			if (!im_v2_lib_messageComponent.isThreadEntryComponent(this.context)) {
				return null;
			}

			// AC-004: an existing thread is opened by the plate under the message, not created a second time
			const {
				chatId: threadChatId,
				replyCount
			} = this.store.getters['messages/comments/getByMessageId'](this.context.id);
			if (threadChatId > 0 && replyCount > 0) {
				return null;
			}
			return {
				title: main_core.Loc.getMessage('IM_LIB_MENU_CREATE_THREAD'),
				icon: ui_iconSet_api_core.Outline.THREAD,
				// through dataset and not through id: id also reconciles the item in updateItems(), and no
				// other item of the menus of im carries one
				dataset: {
					testid: 'im-message-menu-create-thread'
				},
				onClick: () => {
					im_v2_lib_analytics.Analytics.getInstance().messageContextMenu.onCreateThread(this.context.dialogId);

					// the same request the plate of an existing thread makes: the thread lives in a panel
					// of the sidebar of its chat
					this.emitter.emit(im_v2_const.EventType.sidebar.open, {
						panel: im_v2_const.SidebarDetailBlock.threadDetail,
						dialogId: this.context.dialogId,
						entityId: String(this.context.id)
					});
				}
			};
		}
		getForwardItem() {
			if (this.isDeletedMessage() || !this.isRealMessage()) {
				return null;
			}
			return {
				title: main_core.Loc.getMessage('IM_DIALOG_CHAT_MENU_FORWARD'),
				icon: ui_iconSet_api_core.Outline.FORWARD,
				onClick: () => {
					im_v2_lib_analytics.Analytics.getInstance().messageContextMenu.onForward(this.context.dialogId);
					this.emitter.emit(im_v2_const.EventType.dialog.showForwardPopup, {
						messagesIds: [this.context.id]
					});
				}
			};
		}
		getCopyItem() {
			if (this.isDeletedMessage() || this.context.text.trim().length === 0) {
				return null;
			}
			return {
				title: main_core.Loc.getMessage('IM_DIALOG_CHAT_MENU_COPY'),
				onClick: async () => {
					im_v2_lib_analytics.Analytics.getInstance().messageContextMenu.onCopyText({
						dialogId: this.context.dialogId,
						messageId: this.context.id
					});
					const textToCopy = im_v2_lib_parser.Parser.prepareCopy(this.context);
					await im_v2_lib_utils.Utils.text.copyToClipboard(textToCopy);
					im_v2_lib_notifier.Notifier.message.onCopyComplete();
				},
				icon: ui_iconSet_api_core.Outline.COPY
			};
		}
		getCopyLinkItem() {
			return {
				title: main_core.Loc.getMessage('IM_DIALOG_CHAT_MENU_COPY_LINK_MSGVER_1'),
				icon: ui_iconSet_api_core.Outline.LINK,
				onClick: () => {
					im_v2_lib_analytics.Analytics.getInstance().messageContextMenu.onCopyLink(this.context.dialogId);
					const textToCopy = im_v2_lib_chat.ChatManager.buildMessageLink(this.context.dialogId, this.context.id);
					if (BX.clipboard?.copy(textToCopy)) {
						im_v2_lib_notifier.Notifier.message.onCopyLinkComplete();
					}
				}
			};
		}
		getCopyFileItem() {
			if (this.context.files.length !== 1) {
				return null;
			}
			return {
				title: main_core.Loc.getMessage('IM_DIALOG_CHAT_MENU_COPY_FILE'),
				icon: ui_iconSet_api_core.Outline.COPY,
				onClick: () => {
					const fileId = this.context.files[0];
					im_v2_lib_analytics.Analytics.getInstance().messageContextMenu.onCopyFile({
						dialogId: this.context.dialogId,
						fileId
					});
					const textToCopy = im_v2_lib_parser.Parser.prepareCopyFile(this.context);
					if (BX.clipboard?.copy(textToCopy)) {
						im_v2_lib_notifier.Notifier.file.onCopyComplete();
					}
				}
			};
		}

		/**
		 * The items of the mark stand first in the "More" submenu, with no level of their own between
		 * them and the reader. An unpinned message offers both kinds, a pinned one only the way back.
		 */
		getPinItems() {
			if (this.isDeletedMessage()) {
				return [];
			}
			if (!im_v2_lib_feature.FeatureManager.isFeatureAvailable(im_v2_lib_feature.Feature.isPersonalPinAvailable)) {
				return [this.#getSingleKindPinItem()].filter(item => item !== null);
			}
			return [this.getUnpinForAllItem(), this.getUnpinForMeItem(), this.getPinForAllItem(), this.getPinForMeItem()].filter(item => item !== null);
		}

		/**
		 * Message menus of other modules build their own item list and still ask for a single pin item.
		 * They get the shared mark alone, whatever the state of the feature: the personal one comes to
		 * them only with getPinItems().
		 *
		 * @deprecated Use getPinItems().
		 */
		getPinItem() {
			if (this.isDeletedMessage()) {
				return null;
			}
			return this.#getSingleKindPinItem();
		}
		getPinForAllItem() {
			if (this.#isPinnedForAll()) {
				return null;
			}

			// Shown unavailable with a reason rather than taken off the menu: the personal mark next to it
			// is active, so the reader sees that only pinning for everyone is shut off.
			if (!this.#canPinForAll()) {
				return {
					title: main_core.Loc.getMessage('IM_DIALOG_CHAT_MENU_PIN_FOR_ALL'),
					subtitle: main_core.Loc.getMessage('IM_DIALOG_CHAT_MENU_PIN_FOR_ALL_LOCKED'),
					icon: ui_iconSet_api_core.Outline.PIN,
					design: ui_system_menu.MenuItemDesign.Disabled,
					isLocked: true,
					dataset: {
						testid: 'im-message-menu-pin-for-all-locked'
					}
				};
			}
			return {
				title: main_core.Loc.getMessage('IM_DIALOG_CHAT_MENU_PIN_FOR_ALL'),
				icon: ui_iconSet_api_core.Outline.PIN,
				dataset: {
					testid: 'im-message-menu-pin-for-all'
				},
				onClick: () => this.#pinForAll()
			};
		}
		getUnpinForAllItem() {
			if (!this.#canPinForAll() || !this.#isPinnedForAll()) {
				return null;
			}
			return {
				title: main_core.Loc.getMessage('IM_DIALOG_CHAT_MENU_UNPIN_FOR_ALL'),
				icon: ui_iconSet_api_core.Outline.UNPIN,
				dataset: {
					testid: 'im-message-menu-unpin-for-all'
				},
				onClick: () => this.#unpinForAll()
			};
		}

		// The personal mark asks for no right at all: it is available wherever the message itself is.
		getPinForMeItem() {
			if (this.#isPinnedForMe()) {
				return null;
			}
			return {
				title: main_core.Loc.getMessage('IM_DIALOG_CHAT_MENU_PIN_FOR_ME'),
				// the glyph of "pin and me": the icon set carries no such one yet
				svg: renderPinForMeIcon(),
				dataset: {
					testid: 'im-message-menu-pin-personal'
				},
				onClick: () => this.#pinForMe()
			};
		}
		getUnpinForMeItem() {
			if (!this.#isPinnedForMe()) {
				return null;
			}
			return {
				title: main_core.Loc.getMessage('IM_DIALOG_CHAT_MENU_UNPIN_FOR_ME'),
				icon: ui_iconSet_api_core.Outline.UNPIN,
				dataset: {
					testid: 'im-message-menu-unpin-personal'
				},
				onClick: () => this.#unpinForMe()
			};
		}
		getFavoriteItem() {
			if (this.isDeletedMessage()) {
				return null;
			}
			const isInFavorite = this.store.getters['sidebar/favorites/isFavoriteMessage'](this.context.chatId, this.context.id);
			const menuItemText = isInFavorite ? main_core.Loc.getMessage('IM_DIALOG_CHAT_MENU_REMOVE_FROM_SAVED') : main_core.Loc.getMessage('IM_DIALOG_CHAT_MENU_SAVE');
			return {
				title: menuItemText,
				icon: ui_iconSet_api_core.Outline.FAVORITE,
				onClick: () => {
					const messageService = new im_v2_provider_service_message.MessageService({
						chatId: this.context.chatId
					});
					if (isInFavorite) {
						messageService.removeMessageFromFavorite(this.context.id);
					} else {
						im_v2_lib_analytics.Analytics.getInstance().messageContextMenu.onAddFavorite({
							dialogId: this.context.dialogId,
							messageId: this.context.id
						});
						messageService.addMessageToFavorite(this.context.id);
					}
				}
			};
		}
		getMarkItem() {
			const canUnread = this.context.viewed && !this.isOwnMessage();
			const dialog = this.#getChat();
			const isMarked = this.context.id === dialog.markedId;
			if (!canUnread || isMarked) {
				return null;
			}
			return {
				title: main_core.Loc.getMessage('IM_DIALOG_CHAT_MENU_MARK'),
				icon: ui_iconSet_api_core.Outline.NEW_MESSAGE,
				onClick: () => {
					im_v2_lib_analytics.Analytics.getInstance().messageContextMenu.onMark(this.context.dialogId);
					const messageService = new im_v2_provider_service_message.MessageService({
						chatId: this.context.chatId
					});
					messageService.markMessage(this.context.id);
				}
			};
		}
		getCreateTaskItem(placement = MenuItemPlacement.topLevel) {
			if (this.isDeletedMessage() || this.#isStickerMessage()) {
				return null;
			}
			if (!im_v2_lib_entityCreator.EntityCreator.canCreateTaskForChat(this.context.dialogId)) {
				return null;
			}
			return {
				title: main_core.Loc.getMessage('IM_DIALOG_CHAT_MENU_CREATE_TASK_MSGVER_1'),
				icon: ui_iconSet_api_core.Outline.TASK,
				dataset: {
					testid: 'im-message-menu-create-task'
				},
				onClick: () => {
					im_v2_lib_analytics.Analytics.getInstance().messageContextMenu.onCreateTask(this.context.dialogId, {
						isInNestedMenu: this.#isItemInNestedMenu(placement)
					});
					const entityCreator = new im_v2_lib_entityCreator.EntityCreator(this.context.chatId);
					void entityCreator.createTaskForMessage(this.context.id);
				}
			};
		}
		isAiTaskFromMessageAvailable() {
			return im_v2_lib_feature.FeatureManager.isFeatureAvailable(im_v2_lib_feature.Feature.isAiTaskFromMessageAvailable);
		}
		getCreateAiTaskItem() {
			if (!this.isAiTaskFromMessageAvailable()) {
				return null;
			}
			if (this.isDeletedMessage() || this.#isStickerMessage() || this.#isSystemMessage() || this.#isCurrentUserGuest() || isEmojiOrSmileOnlyAiTaskSource(this.context, this.#getAiTaskQuoteData())) {
				return null;
			}
			const isBGPTv2 = im_v2_lib_feature.FeatureManager.isFeatureAvailable(im_v2_lib_feature.Feature.isBitrixGptV2Available);
			return {
				title: main_core.Loc.getMessage('IM_LIB_MENU_CREATE_AI_TASK'),
				icon: ui_iconSet_api_core.Outline.AI_STARS,
				design: isBGPTv2 ? ui_system_menu.MenuItemDesign.BitrixGPT : ui_system_menu.MenuItemDesign.Copilot,
				onClick: () => {
					im_v2_lib_analytics.Analytics.getInstance().messageContextMenu.onCreateAiTask(this.context.dialogId);
					const messageId = this.context.id;
					const chatId = this.context.chatId;
					void new im_v2_provider_service_aiTask.AiTaskService().createForMessage(messageId, {
						chatId
					});
				}
			};
		}
		getCreateMeetingItem() {
			if (this.isDeletedMessage() || !this.isRealMessage() || this.#isStickerMessage()) {
				return null;
			}
			if (!im_v2_lib_entityCreator.EntityCreator.canCreateMeetingForChat(this.context.dialogId)) {
				return null;
			}
			return {
				title: main_core.Loc.getMessage('IM_DIALOG_CHAT_MENU_CREATE_MEETING_MSGVER_1'),
				icon: ui_iconSet_api_core.Outline.CALENDAR_WITH_SLOTS,
				dataset: {
					testid: 'im-message-menu-create-meeting'
				},
				onClick: () => {
					im_v2_lib_analytics.Analytics.getInstance().messageContextMenu.onCreateEvent(this.context.dialogId);
					const entityCreator = new im_v2_lib_entityCreator.EntityCreator(this.context.chatId);
					void entityCreator.createMeetingForMessage(this.context.id);
				}
			};
		}
		getEditItem() {
			if (!im_v2_lib_message.MessageManager.isEditable(this.context.id)) {
				return null;
			}
			return {
				title: main_core.Loc.getMessage('IM_DIALOG_CHAT_MENU_EDIT'),
				icon: ui_iconSet_api_core.Outline.EDIT_L,
				dataset: {
					testid: 'im-message-menu-edit'
				},
				onClick: () => {
					im_v2_lib_analytics.Analytics.getInstance().messageContextMenu.onEdit(this.context.dialogId);
					this.emitter.emit(im_v2_const.EventType.textarea.editMessage, {
						messageId: this.context.id,
						dialogId: this.context.dialogId
					});
				}
			};
		}
		getAskCopilotItem() {
			if (!im_v2_lib_feature.FeatureManager.isFeatureAvailable(im_v2_lib_feature.Feature.isCopilotMentionAvailable)) {
				return null;
			}
			if (!this.canSendMessage() || this.isDeletedMessage()) {
				return null;
			}
			const isChannel = im_v2_lib_channel.ChannelManager.isChannel(this.context.dialogId);
			if (isChannel) {
				return null;
			}
			const copilotBotDialogId = this.store.getters['users/bots/getCopilotBotDialogId'];
			const {
				name: mentionText
			} = this.store.getters['users/get'](copilotBotDialogId, true);
			const title = main_core.Loc.getMessage('IM_DIALOG_CHAT_MENU_ASK_COPILOT_MSGVER_1', {
				'#COPILOT_NAME#': new im_v2_lib_copilot.CopilotManager().getName()
			});
			const isBGPTv2 = im_v2_lib_feature.FeatureManager.isFeatureAvailable(im_v2_lib_feature.Feature.isBitrixGptV2Available);
			const icon = isBGPTv2 ? ui_iconSet_api_core.Outline.BITRIX_GPT : ui_iconSet_api_core.Outline.COPILOT;
			const design = isBGPTv2 ? ui_system_menu.MenuItemDesign.BitrixGPT : ui_system_menu.MenuItemDesign.Copilot;
			return {
				title,
				icon,
				design,
				onClick: () => {
					im_v2_lib_analytics.Analytics.getInstance().messageContextMenu.onAskCopilot(this.context.dialogId);
					this.emitter.emit(im_v2_const.EventType.textarea.insertMention, {
						mentionText,
						mentionReplacement: im_v2_lib_utils.Utils.text.getMentionBbCode(copilotBotDialogId, mentionText),
						dialogId: this.context.dialogId
					});
					this.emitter.emit(im_v2_const.EventType.textarea.replyMessage, {
						messageId: this.context.id,
						dialogId: this.context.dialogId
					});
				}
			};
		}
		getDeleteItem() {
			if (this.isDeletedMessage()) {
				if (this.#isSystemMessage()) {
					return null;
				}
				if (!im_v2_provider_service_message.canDeleteMessageCompletely(this.context.id, this.context.chatId)) {
					return null;
				}
			}
			if (!this.isDeletedMessage() && (!this.#canDeleteOwn() || !this.#canDeleteOthers())) {
				return null;
			}
			return {
				title: main_core.Loc.getMessage('IM_DIALOG_CHAT_MENU_DELETE'),
				design: ui_system_menu.MenuItemDesign.Alert,
				icon: ui_iconSet_api_core.Outline.TRASHCAN,
				onClick: this.#onDelete.bind(this)
			};
		}
		#canDeleteOwn() {
			return !this.isOwnMessage() || im_v2_lib_permission.PermissionManager.getInstance().canPerformActionByRole(im_v2_const.ActionByRole.deleteOwnMessage, this.context.dialogId);
		}
		#canDeleteOthers() {
			return this.isOwnMessage() || im_v2_lib_permission.PermissionManager.getInstance().canPerformActionByRole(im_v2_const.ActionByRole.deleteOthersMessage, this.context.dialogId);
		}
		#getChat() {
			return this.store.getters['chats/getByChatId'](this.context.chatId);
		}
		getMarketItems() {
			const {
				dialogId,
				id
			} = this.context;
			const placements = this.marketManager.getAvailablePlacementsByType(im_v2_const.PlacementType.contextMenu, dialogId);
			const marketMenuItem = [];
			const context = {
				messageId: id,
				dialogId
			};
			placements.forEach(placement => {
				marketMenuItem.push({
					title: placement.title,
					icon: ui_iconSet_api_core.Outline.MARKET,
					onClick: () => {
						void im_v2_lib_market.MarketManager.openSlider(placement, context);
					}
				});
			});
			const MARKET_ITEMS_LIMIT = 10;
			return marketMenuItem.slice(0, MARKET_ITEMS_LIMIT);
		}
		getDownloadFileItem() {
			const files = this.#getAvailableFiles();
			if (!main_core.Type.isArrayFilled(files)) {
				return null;
			}
			if (files.length === 1) {
				return this.#getDownloadSingleFileItem(files[0]);
			}
			return this.#getDownloadSeveralFilesItem(files);
		}
		getSaveToDiskItem() {
			const files = this.#getAvailableFiles();
			if (!main_core.Type.isArrayFilled(files)) {
				return null;
			}
			const isSingleFile = files.length === 1;
			const menuItemText = isSingleFile ? main_core.Loc.getMessage('IM_DIALOG_CHAT_MENU_SAVE_ON_DISK_MSGVER_1') : main_core.Loc.getMessage('IM_DIALOG_CHAT_MENU_SAVE_ALL_ON_DISK');
			return {
				title: menuItemText,
				icon: ui_iconSet_api_core.Outline.FOLDER_24,
				dataset: {
					testid: 'im-message-menu-save-on-disk'
				},
				onClick: async function () {
					im_v2_lib_analytics.Analytics.getInstance().messageContextMenu.onSaveOnDisk({
						messageId: this.context.id,
						dialogId: this.context.dialogId
					});
					try {
						await this.diskService.save(files.map(file => file.id));
						im_v2_lib_notifier.Notifier.file.onDiskSaveComplete(isSingleFile);
					} catch (error) {
						MenuFileActions.notifyError(error);
					}
				}.bind(this)
			};
		}
		getAdditionalItems() {
			const items = this.getNestedItems();
			this.#areNestedItemsInSubMenu = this.#needNestedMenu(items);
			if (this.#areNestedItemsInSubMenu) {
				return [{
					title: main_core.Loc.getMessage('IM_DIALOG_CHAT_MENU_MORE'),
					subMenu: {
						items,
						sections: this.getNestedMenuGroups(),
						className: NESTED_MENU_CLASS
					}
				}];
			}
			return items;
		}
		getNestedItems() {
			const firstGroupItems = [...this.getPinItems(), this.getCopyLinkItem(), this.getCopyFileItem(), this.getMarkItem(), this.getFavoriteItem(), this.getSaveToDiskItem(), this.isAiTaskFromMessageAvailable() ? this.getCreateTaskItem(MenuItemPlacement.nested) : null, this.getCreateMeetingItem()];
			return [...this.groupItems(firstGroupItems, NestedMenuSectionCode.first), ...this.groupItems(this.getMarketItems(), NestedMenuSectionCode.second)];
		}
		isOwnMessage() {
			return this.context.authorId === im_v2_application_core.Core.getUserId();
		}
		isDeletedMessage() {
			return this.context.isDeleted;
		}
		isRealMessage() {
			return this.store.getters['messages/isRealMessage'](this.context.id);
		}
		canSendMessage() {
			const dialog = im_v2_application_core.Core.getStore().getters['chats/get'](this.context.dialogId, true);
			if (!dialog.isTextareaEnabled) {
				return false;
			}
			return im_v2_lib_permission.PermissionManager.getInstance().canPerformActionByRole(im_v2_const.ActionByRole.send, this.context.dialogId);
		}
		#appendMessageAudienceItem(items) {
			try {
				const messageAudienceItem = this.#messageAudienceController?.getMenuItem();
				if (messageAudienceItem) {
					return [...items, {
						...messageAudienceItem,
						sectionCode: MenuSectionCode$1.messageAudience
					}];
				}
			} catch (error) {
				this.#handleMessageAudienceError(error);
			}
			return items;
		}
		#createMessageAudience(context) {
			try {
				const extension = window.BX?.Messenger?.v2?.Lib;
				if (!extension?.MessageAudienceController || !extension?.MessageMenuReactionPanel) {
					return;
				}
				this.#reactionPanelClass = extension.MessageMenuReactionPanel;
				let controller = null;
				controller = new extension.MessageAudienceController({
					context,
					emitter: this.emitter,
					store: this.store,
					onItemsChange: () => {
						if (controller && this.#messageAudienceController === controller) {
							this.#refreshMenuItems();
						}
					}
				});
				this.#messageAudienceController = controller;
			} catch (error) {
				this.#handleMessageAudienceError(error);
			}
		}
		#resetMessageAudience() {
			const controller = this.#messageAudienceController;
			const panel = this.#reactionPanel;
			this.#messageAudienceController = null;
			this.#reactionPanel = null;
			this.#reactionPanelClass = null;
			try {
				controller?.close();
			} catch (error) {
				console.error('MessageMenu: failed to close message audience', error);
			}
			try {
				panel?.destroy();
			} catch (error) {
				console.error('MessageMenu: failed to close reaction panel', error);
			}
		}
		#handleMessageAudienceError(error) {
			console.error('MessageMenu: message audience failed', error);
			this.#resetMessageAudience();
			if (this.menuInstance) {
				this.menuInstance.updateItems(this.getMenuItems().filter(item => item !== null));
				this.menuInstance.adjustPositionTree();
			}
		}
		#refreshMenuItems() {
			if (!this.menuInstance) {
				return;
			}
			try {
				this.menuInstance.updateItems(this.#appendMessageAudienceItem(this.getMenuItems().filter(item => item !== null)));
				this.#messageAudienceController?.onMenuItemsRefreshed(this.menuInstance);
				this.menuInstance?.adjustPositionTree();
				this.#reactionPanel?.adjustPosition();
			} catch (error) {
				this.#handleMessageAudienceError(error);
			}
		}
		#shouldHideMenu(event) {
			const target = event.target;
			if (!(target instanceof Element)) {
				return true;
			}
			if (this.menuInstance?.getPopupContainer().contains(target)) {
				return false;
			}

			// Clicks in our own nested menu and in the reaction picker must not close the menu. The
			// picker is shown in document.body, and its expand button only unfolds the full set in
			// place - closing the menu here would destroy the panel the user has just opened.
			if (target.closest(`.${NESTED_MENU_CLASS}, .reactions-select-popover`)) {
				return false;
			}
			return !this.#messageAudienceController?.shouldKeepMenuOpen(event);
		}
		#openReactionPanel() {
			if (!this.#reactionPanelClass || !this.#canShowReactionPanel()) {
				return;
			}
			this.#reactionPanel = new this.#reactionPanelClass({
				onSelect: reaction => this.#handleReactionSelect(reaction)
			});
			this.#reactionPanel.show(this.menuInstance.getPopupContainer());
		}
		#canShowReactionPanel() {
			if (this.isDeletedMessage() || !this.isRealMessage() || this.context.error) {
				return false;
			}
			const canSetReactionsByRole = im_v2_lib_permission.PermissionManager.getInstance().canPerformActionByRole(im_v2_const.ActionByRole.setReaction, this.context.dialogId);
			if (!canSetReactionsByRole) {
				return false;
			}
			const user = this.store.getters['users/get'](this.context.dialogId);
			if (user?.type === im_v2_const.UserType.bot) {
				const bot = this.store.getters['users/bots/getByUserId'](this.context.authorId);
				return Boolean(bot?.reactionsEnabled);
			}
			return true;
		}
		#handleReactionSelect(reaction) {
			im_v2_lib_analytics.Analytics.getInstance().messageContextMenu.onReactionSelect(this.context.dialogId);
			im_v2_lib_reaction.ReactionManager.toggleReaction(this.context.id, reaction);
			this.close();
		}
		#isStickerMessage() {
			// A network sticker has no local pack, so it never gets a record in the sticker store.
			return this.store.getters['stickers/messages/isSticker'](this.context.id) || this.context.componentId === im_v2_const.MessageComponent.NetworkStickerMessage;
		}
		#isSystemMessage() {
			return this.context.authorId === 0;
		}
		#getAiTaskQuoteData() {
			const hasBuilderBlocks = this.store.getters['messages/builder/hasBlocks'];
			if (hasBuilderBlocks?.(this.context.id)) {
				return null;
			}
			const quotes = [];
			const visitedIds = new Set([this.context.id]);
			let replyId = this.context.replyId;
			while (replyId) {
				if (visitedIds.has(replyId)) {
					return null;
				}
				const quote = this.store.getters['messages/getById']?.(replyId);
				if (!quote || hasBuilderBlocks?.(replyId)) {
					return null;
				}
				visitedIds.add(replyId);
				quotes.push(quote);
				replyId = quote.replyId;
			}
			return quotes;
		}
		#isItemInNestedMenu(placement) {
			return placement === MenuItemPlacement.nested && this.#areNestedItemsInSubMenu;
		}
		#needNestedMenu(additionalItems) {
			const NESTED_MENU_MIN_ITEMS = 3;
			const menuItems = additionalItems.filter(item => item !== null);
			return menuItems.length >= NESTED_MENU_MIN_ITEMS;
		}

		// Block files join the menu only under the option that renders the blocks themselves. With the
		// option off the menu stays what it was before the blocks feature: plain attachments only.
		#getBlockFileIds() {
			if (!im_v2_lib_feature.FeatureManager.isFeatureAvailable(im_v2_lib_feature.Feature.isMessageFileAudioBlockAvailable)) {
				return [];
			}
			const blocks = this.store.getters['messages/builder/getBlocks'](this.context.id) ?? [];
			return blocks.flatMap(block => FileIdsByBlockType[block.type]?.(block) ?? []);
		}

		// Every file of the message: plain attachments plus the files of its builder blocks.
		#allFileIds() {
			const messageFileIds = main_core.Type.isArray(this.context.files) ? this.context.files : [];
			return [...new Set([...messageFileIds, ...this.#getBlockFileIds()])];
		}

		// A block can point at a file the store has no model for (deleted, no access). Such a file is not
		// rendered in the message either, so the file items are built from the resolved models only.
		// A video note obeys the portal download policy on top of that, and an allowed one still needs a
		// link: a live update can bring the model back with an empty `urlDownload`.
		#getAvailableFiles() {
			return this.#allFileIds().map(fileId => this.store.getters['files/get'](fileId)).filter(file => file !== null).filter(file => !im_v2_lib_feature.VideoNoteDownloadManager.isForbiddenFor(file)).filter(file => !file.isVideoNote || im_v2_lib_feature.VideoNoteDownloadManager.hasUsableDownloadUrl(file));
		}
		async #onDelete() {
			const {
				id: messageId,
				dialogId,
				chatId
			} = this.context;
			im_v2_lib_analytics.Analytics.getInstance().messageContextMenu.onDelete({
				messageId,
				dialogId
			});
			if (await this.#isDeletionCancelled()) {
				return;
			}
			const messageService = new im_v2_provider_service_message.MessageService({
				chatId
			});
			messageService.deleteMessages([messageId]);
		}
		async #isDeletionCancelled() {
			if (await this.#isDeletionConfirmed()) {
				return false;
			}
			const {
				id: messageId,
				dialogId
			} = this.context;
			im_v2_lib_analytics.Analytics.getInstance().messageContextMenu.onCancelDelete({
				messageId,
				dialogId
			});
			return true;
		}

		// Confirmed without a question everywhere the deletion takes nothing but the message itself.
		// A channel post keeps the confirm it has always had; a message of a thread-capable chat gets one
		// of its own as soon as the thread under it holds replies.
		async #isDeletionConfirmed() {
			if (im_v2_lib_channel.ChannelManager.isChannel(this.context.dialogId)) {
				return im_v2_lib_confirm.showDeleteChannelPostConfirm();
			}
			const replyCount = this.#getThreadReplyCount();
			if (replyCount === 0) {
				return true;
			}
			return im_v2_lib_confirm.showDeleteMessageWithThreadConfirm(replyCount);
		}

		// The aggregate of the server (DTO-01), not `messageCount`: the latter holds the system root and
		// is not decreased by deletions, so a thread whose only reply is gone would still be called
		// non-empty and the confirm would name a reply that no longer exists.
		#getThreadReplyCount() {
			if (!im_v2_lib_channel.ThreadManager.areThreadsAvailable(this.context.dialogId)) {
				return 0;
			}
			const {
				replyCount
			} = this.store.getters['messages/comments/getByMessageId'](this.context.id);
			return replyCount;
		}
		#getDownloadSingleFileItem(file) {
			return {
				title: main_core.Loc.getMessage('IM_DIALOG_CHAT_MENU_DOWNLOAD_FILE'),
				icon: ui_iconSet_api_core.Outline.DOWNLOAD,
				dataset: {
					testid: 'im-message-menu-download-file'
				},
				onClick: async function () {
					im_v2_lib_analytics.Analytics.getInstance().messageContextMenu.onFileDownload({
						messageId: this.context.id,
						dialogId: this.context.dialogId
					});
					await MenuFileActions.download(file);
				}.bind(this)
			};
		}
		#getDownloadSeveralFilesItem(files) {
			return {
				title: main_core.Loc.getMessage('IM_DIALOG_CHAT_MENU_DOWNLOAD_FILES'),
				icon: ui_iconSet_api_core.Outline.DOWNLOAD,
				dataset: {
					testid: 'im-message-menu-download-files'
				},
				onClick: async () => {
					im_v2_lib_analytics.Analytics.getInstance().messageContextMenu.onFileDownload({
						messageId: this.context.id,
						dialogId: this.context.dialogId
					});
					im_v2_lib_utils.Utils.file.downloadFiles(files);
					const needToShowPopup = im_v2_lib_promo.PromoManager.getInstance().needToShow(im_v2_const.PromoId.downloadSeveralFiles);
					if (needToShowPopup && im_v2_lib_utils.Utils.browser.isChrome() && !im_v2_lib_utils.Utils.platform.isBitrixDesktop()) {
						await im_v2_lib_confirm.showDownloadAllFilesConfirm();
						void im_v2_lib_promo.PromoManager.getInstance().markAsWatched(im_v2_const.PromoId.downloadSeveralFiles);
					}
				}
			};
		}

		// With the feature off there is nothing to choose between: one item over the shared mark.
		#getSingleKindPinItem() {
			if (!this.#canPinForAll()) {
				return null;
			}
			const isPinned = this.#isPinnedForAll();
			return {
				title: isPinned ? main_core.Loc.getMessage('IM_DIALOG_CHAT_MENU_UNPIN') : main_core.Loc.getMessage('IM_DIALOG_CHAT_MENU_PIN'),
				icon: ui_iconSet_api_core.Outline.PIN,
				dataset: {
					testid: 'im-message-menu-pin'
				},
				onClick: () => isPinned ? this.#unpinForAll() : this.#pinForAll()
			};
		}

		/**
		 * The notification waits for the answer, so it never stands over a mark that did not go through.
		 * Analytics counts the press instead of the answer and so stays ahead of the waiting.
		 */
		async #pinForAll() {
			const reachedLimit = this.#getReachedPinLimit();
			if (reachedLimit !== null) {
				im_v2_lib_notifier.Notifier.chat.onMessagesPinLimitError(reachedLimit);
				im_v2_lib_analytics.Analytics.getInstance().messageContextMenu.onReachingPinsLimit(this.context.dialogId, im_v2_lib_analytics.MessagePinType.common);
				return;
			}
			const messageService = new im_v2_provider_service_message.MessageService({
				chatId: this.context.chatId
			});
			im_v2_lib_analytics.Analytics.getInstance().messageContextMenu.onPin(this.context.dialogId, im_v2_lib_analytics.MessagePinType.common);
			const isPinned = await messageService.pinMessage(this.context.chatId, this.context.id);
			if (isPinned) {
				im_v2_lib_notifier.Notifier.chat.onMessagePinned(false);
			}
		}
		async #unpinForAll() {
			const messageService = new im_v2_provider_service_message.MessageService({
				chatId: this.context.chatId
			});
			im_v2_lib_analytics.Analytics.getInstance().messageContextMenu.onUnpin(this.context.dialogId, im_v2_lib_analytics.MessagePinType.common);
			const isUnpinned = await messageService.unpinMessage(this.context.chatId, this.context.id);
			if (!isUnpinned) {
				return;
			}

			// the way back is offered here too: the menu is as far from the list as it gets
			im_v2_lib_notifier.Notifier.chat.onMessageUnpinned(false, () => {
				void messageService.pinMessage(this.context.chatId, this.context.id);
			});
		}
		async #pinForMe() {
			const reachedLimit = this.#getReachedPersonalPinLimit();
			if (reachedLimit !== null) {
				im_v2_lib_notifier.Notifier.chat.onPersonalPinsLimitError(reachedLimit);
				im_v2_lib_analytics.Analytics.getInstance().messageContextMenu.onReachingPinsLimit(this.context.dialogId, im_v2_lib_analytics.MessagePinType.personal);
				return;
			}
			const messageService = new im_v2_provider_service_message.MessageService({
				chatId: this.context.chatId
			});
			im_v2_lib_analytics.Analytics.getInstance().messageContextMenu.onPin(this.context.dialogId, im_v2_lib_analytics.MessagePinType.personal);
			const isPinned = await messageService.pinMessagePersonally(this.context.chatId, this.context.id);
			if (isPinned) {
				im_v2_lib_notifier.Notifier.chat.onMessagePinned(true);
			}
		}
		async #unpinForMe() {
			const messageService = new im_v2_provider_service_message.MessageService({
				chatId: this.context.chatId
			});
			im_v2_lib_analytics.Analytics.getInstance().messageContextMenu.onUnpin(this.context.dialogId, im_v2_lib_analytics.MessagePinType.personal);
			const isUnpinned = await messageService.unpinMessagePersonally(this.context.chatId, this.context.id);
			if (!isUnpinned) {
				return;
			}
			im_v2_lib_notifier.Notifier.chat.onMessageUnpinned(true, () => {
				void messageService.pinMessagePersonally(this.context.chatId, this.context.id);
			});
		}
		#canPinForAll() {
			return im_v2_lib_permission.PermissionManager.getInstance().canPerformActionByRole(im_v2_const.ActionByRole.pinMessage, this.context.dialogId);
		}
		#isPinnedForAll() {
			return this.store.getters['messages/pin/isPinned']({
				chatId: this.context.chatId,
				messageId: this.context.id
			});
		}
		#isPinnedForMe() {
			return this.store.getters['messages/pin/isPersonalPinned']({
				chatId: this.context.chatId,
				messageId: this.context.id
			});
		}

		// Each kind is counted against its own ceiling; the reached one is named in the notification.
		#getReachedPinLimit() {
			const limit = getPinLimits()?.maxPinsPerChat;
			const pins = this.store.getters['messages/pin/getPinned'](this.context.chatId);
			return isPinLimitReached(pins.length, limit) ? limit : null;
		}
		#getReachedPersonalPinLimit() {
			const limit = getPinLimits()?.maxPersonalPinsPerChat;
			const personalPins = this.store.getters['messages/pin/getPersonalPinned'](this.context.chatId);
			return isPinLimitReached(personalPins.length, limit) ? limit : null;
		}
		#isCurrentUserGuest() {
			return this.store.getters['users/isGuest'](this.getCurrentUserId());
		}
	}

	class AiAssistantMessageMenu extends MessageMenu {
		getMenuItems() {
			const firstGroupItems = [this.getCopyItem(), this.getDownloadFileItem(), this.getForwardItem(), this.getCreateAiTaskItem(), this.isAiTaskFromMessageAvailable() ? null : this.getCreateTaskItem(), ...this.getAdditionalItems()];
			return this.groupItems(firstGroupItems, MenuSectionCode$1.first);
		}
		getNestedItems() {
			const firstGroupItems = [this.getCopyFileItem(), this.getMarkItem(), this.getFavoriteItem(), this.getSaveToDiskItem(), this.isAiTaskFromMessageAvailable() ? this.getCreateTaskItem(MenuItemPlacement.nested) : null, this.getCreateMeetingItem()];
			return [...this.groupItems(firstGroupItems, NestedMenuSectionCode.first), ...this.groupItems([this.getSendFeedbackItem()], NestedMenuSectionCode.second), ...this.groupItems(this.getMarketItems(), NestedMenuSectionCode.third)];
		}
		getNestedMenuGroups() {
			return [{
				code: NestedMenuSectionCode.first
			}, {
				code: NestedMenuSectionCode.second
			}, {
				code: NestedMenuSectionCode.third
			}];
		}
		getSendFeedbackItem() {
			const isAiAssistantBot = im_v2_application_core.Core.getStore().getters['users/bots/isAiAssistant'](this.context.authorId);
			if (!isAiAssistantBot) {
				return null;
			}
			return {
				title: main_core.Loc.getMessage('IM_LIB_MENU_AI_ASSISTANT_FEEDBACK'),
				icon: ui_iconSet_api_core.Outline.FEEDBACK,
				onClick: () => {
					void new im_v2_lib_feedback.FeedbackManager().openAiAssistantForm({});
				}
			};
		}
	}

	class ChannelMessageMenu extends MessageMenu {
		getMenuItems() {
			const firstGroupItems = [this.getCopyItem(), this.getEditItem(), this.getDownloadFileItem(), this.getForwardItem(), this.getAskCopilotItem(), this.getCreateAiTaskItem(), this.isAiTaskFromMessageAvailable() ? null : this.getCreateTaskItem(), ...this.getAdditionalItems()];
			const secondGroupItems = [this.getDeleteItem(), this.getSelectItem()];
			return [...this.groupItems(firstGroupItems, MenuSectionCode$1.first), ...this.groupItems(secondGroupItems, MenuSectionCode$1.second)];
		}
		getNestedItems() {
			const firstGroupItems = [...this.getPinItems(), this.getCopyLinkItem(), this.getCopyFileItem(), this.getMarkItem(), this.getFavoriteItem(), this.getSaveToDiskItem(), this.isAiTaskFromMessageAvailable() ? this.getCreateTaskItem(MenuItemPlacement.nested) : null, this.getCreateMeetingItem()];
			return this.groupItems(firstGroupItems, NestedMenuSectionCode.first);
		}
		getNestedMenuGroups() {
			return [{
				code: NestedMenuSectionCode.first
			}];
		}
	}

	class CommentsMessageMenu extends MessageMenu {
		getMenuItems() {
			const message = this.context;
			const contextDialogId = this.context.dialogId;
			if (im_v2_lib_channel.ChannelManager.isCommentsPostMessage(message, contextDialogId)) {
				return this.#getCommentsPostMenuItems();
			}
			return this.getDefaultMenuItems();
		}
		getNestedItems() {
			const firstGroupItems = [this.getCopyFileItem(), this.getFavoriteItem(), this.getSaveToDiskItem(), this.isAiTaskFromMessageAvailable() ? this.getCreateTaskItem(MenuItemPlacement.nested) : null, this.getCreateMeetingItem()];
			return this.groupItems(firstGroupItems, NestedMenuSectionCode.first);
		}
		getMenuGroups() {
			return [{
				code: MenuSectionCode$1.first
			}, {
				code: MenuSectionCode$1.second
			}, {
				code: MenuSectionCode$1.third
			}];
		}
		getNestedMenuGroups() {
			return [{
				code: NestedMenuSectionCode.first
			}];
		}
		getOpenInChannelItem() {
			return {
				title: main_core.Loc.getMessage('IM_LIB_MENU_COMMENTS_OPEN_IN_CHANNEL'),
				icon: ui_iconSet_api_core.Outline.GO_TO_MESSAGE,
				onClick: () => {
					this.emitter.emit(im_v2_const.EventType.dialog.closeComments);
				}
			};
		}
		#getCommentsPostMenuItems() {
			const firstGroupItems = [this.getCopyItem(), this.getCopyFileItem()];
			const secondGroupItems = [this.getDownloadFileItem(), this.getSaveToDiskItem()];
			return [...this.groupItems(firstGroupItems, MenuSectionCode$1.first), ...this.groupItems(secondGroupItems, MenuSectionCode$1.second), ...this.groupItems([this.getOpenInChannelItem()], MenuSectionCode$1.third)];
		}

		/**
		 * The client rule repeats the server one: the ban on forwarding out of a discussion is lifted by
		 * the threads feature alone, so an offered action is one the server will accept. Overrides the base
		 * item instead of wrapping it, so the rule holds for callers in the base class as well.
		 */
		getForwardItem() {
			if (!im_v2_lib_feature.FeatureManager.isFeatureAvailable(im_v2_lib_feature.Feature.isChatThreadsAvailable)) {
				return null;
			}
			return super.getForwardItem();
		}

		// The seam for the menu of a thread: it keeps the dispatch above (a post of a discussion has the same
		// menu everywhere) and replaces the items of a comment with the items of a reply.
		getDefaultMenuItems() {
			const firstGroupItems = [this.getReplyItem(), this.getCopyItem(), this.getEditItem(), this.getDownloadFileItem(), this.getForwardItem(), this.getAskCopilotItem(), this.getCreateAiTaskItem(), this.isAiTaskFromMessageAvailable() ? null : this.getCreateTaskItem(), ...this.getAdditionalItems()];
			return [...this.groupItems(firstGroupItems, MenuSectionCode$1.first), ...this.groupItems([this.getDeleteItem()], MenuSectionCode$1.second)];
		}
	}

	class CopilotMessageMenu extends MessageMenu {
		getMenuItems() {
			const firstGroupItems = [this.getCopyItem(), this.getMarkItem(), this.getFavoriteItem(), this.getForwardItem(), this.getCreateAiTaskItem(), this.getSendFeedbackItem()];
			const secondGroupItems = [this.getSelectItem()];
			return [...this.groupItems(firstGroupItems, MenuSectionCode$1.first), ...this.groupItems(secondGroupItems, MenuSectionCode$1.second)];
		}
		getSelectItem() {
			if (this.store.getters['copilot/isChatOpenedInWidget'](this.context.dialogId)) {
				return null;
			}
			return super.getSelectItem();
		}
		getSendFeedbackItem() {
			const copilotManager = new im_v2_lib_copilot.CopilotManager();
			if (!copilotManager.isCopilotBot(this.context.authorId)) {
				return null;
			}
			return {
				title: main_core.Loc.getMessage('IM_LIB_MENU_AI_ASSISTANT_FEEDBACK'),
				icon: ui_iconSet_api_core.Outline.FEEDBACK,
				onClick: () => {
					im_v2_lib_analytics.Analytics.getInstance().messageContextMenu.onSendFeedback(this.context.dialogId);
					void this.#openForm();
				}
			};
		}
		async #openForm() {
			void new im_v2_lib_feedback.FeedbackManager().openCopilotForm({
				userCounter: this.#getUserCounter(),
				message: this.context
			});
		}
		#getUserCounter() {
			const chat = this.store.getters['chats/get'](this.context.dialogId);
			return chat.userCounter;
		}
	}

	class TaskCommentsMessageMenu extends MessageMenu {
		getMenuItems() {
			const firstGroupItems = [this.getReplyItem(), this.getCreateThreadItem(), this.getCopyItem(), this.getEditItem(), this.getDownloadFileItem(), this.getForwardItem(), this.getAskCopilotItem(), this.getCreateAiTaskItem(), this.isAiTaskFromMessageAvailable() ? null : this.getCreateTaskItem(), this.getAddResultItem(), this.getRemoveResultItem(), ...this.getAdditionalItems()];
			const secondGroupItems = [this.getDeleteItem(), this.getSelectItem()];
			return [...this.groupItems(firstGroupItems, MenuSectionCode$1.first), ...this.groupItems(secondGroupItems, MenuSectionCode$1.second)];
		}
		getNestedItems() {
			const firstGroupItems = [...this.getPinItems(), this.getCopyLinkItem(), this.getCopyFileItem(), this.getFavoriteItem(), this.getSaveToDiskItem(), this.isAiTaskFromMessageAvailable() ? this.getCreateTaskItem(MenuItemPlacement.nested) : null, this.getCreateMeetingItem()];
			return this.groupItems(firstGroupItems, NestedMenuSectionCode.first);
		}
		getMenuGroups() {
			return [{
				code: MenuSectionCode$1.first
			}, {
				code: MenuSectionCode$1.second
			}];
		}
		getNestedMenuGroups() {
			return [{
				code: NestedMenuSectionCode.first
			}];
		}
		getAddResultItem() {
			return null;
		}
		getRemoveResultItem() {
			return null;
		}
	}

	/**
	 * The menu of a reply in a thread. Inherits the discussion mechanics from the comments menu - the same
	 * chat type, the same dispatch of a post above the discussion, the same forward gate - and adds the
	 * actions a reply is missing (AC-033): going to the message, the read-later mark, copying the link and
	 * the bulk selection.
	 */
	class ThreadMessageMenu extends CommentsMessageMenu {
		getDefaultMenuItems() {
			const firstGroupItems = [this.getGoToMessageItem(), this.getReplyItem(), this.getCopyItem(), this.getEditItem(), this.getDownloadFileItem(), this.getForwardItem(), this.getAskCopilotItem(), this.getCreateTaskItem(), ...this.getAdditionalItems()];
			const secondGroupItems = [this.getDeleteItem(), this.getSelectItem()];
			return [...this.groupItems(firstGroupItems, MenuSectionCode$1.first), ...this.groupItems(secondGroupItems, MenuSectionCode$1.second)];
		}

		// Pinning is left out on purpose: the pin panel of a thread is taken by its root message.
		getNestedItems() {
			const firstGroupItems = [this.getCopyLinkItem(), this.getCopyFileItem(), this.getMarkItem(), this.getFavoriteItem(), this.getSaveToDiskItem(), this.getCreateMeetingItem()];
			return this.groupItems(firstGroupItems, NestedMenuSectionCode.first);
		}

		/**
		 * The dispatch above is kept, so the root message of a thread collects the menu of a post of a
		 * discussion - and its channel item belongs to neither half of a thread. The wording is the one
		 * AC-006 keeps for channels alone, and the action closes the channel overlay, which the panel of a
		 * thread does not live on. Comments of a channel keep the item: only this class drops it.
		 */
		getOpenInChannelItem() {
			return null;
		}

		/**
		 * The read-later mark of a thread. Overrides the base item rather than wrapping it, so no caller can
		 * reach the recent-based one: a thread has no recent row, and the base item would both fail on the
		 * server and read its availability from `markedId`, which stays zero here (CONTRACT-UNREAD-01).
		 * Availability repeats the base rule without that field: an own message is refused by the server,
		 * and a message that was never read has nothing to mark.
		 */
		getMarkItem() {
			if (this.isDeletedMessage() || !this.isRealMessage() || this.isOwnMessage() || !this.context.viewed) {
				return null;
			}
			return {
				title: main_core.Loc.getMessage('IM_DIALOG_CHAT_MENU_MARK'),
				icon: ui_iconSet_api_core.Outline.NEW_MESSAGE,
				onClick: () => {
					im_v2_lib_analytics.Analytics.getInstance().messageContextMenu.onMark(this.context.dialogId);
					const messageService = new im_v2_provider_service_message.MessageService({
						chatId: this.context.chatId
					});
					messageService.unreadFromMessage(this.context.id);
				}
			};
		}

		/**
		 * AC-033: from a reply the gesture leads to the message the discussion hangs on - in the wording of
		 * a thread the entries are replies and "the message" is its root. The panel floats over the parent
		 * chat, whose feed is not positioned on that message when the thread was opened from the thread
		 * list. The parent chat is the open layout, so the layout stays and its feed does the scrolling.
		 */
		getGoToMessageItem() {
			const threadRoot = this.#getThreadRoot();
			if (!threadRoot) {
				return null;
			}
			return {
				title: main_core.Loc.getMessage('IM_LIB_MENU_GO_TO_MESSAGE'),
				icon: ui_iconSet_api_core.Outline.GO_TO_MESSAGE,
				onClick: () => {
					this.emitter.emit(im_v2_const.EventType.dialog.goToMessageContext, {
						messageId: threadRoot.postId,
						dialogId: threadRoot.parentDialogId
					});
				}
			};
		}

		/**
		 * LINK-01: the link names the parent chat and the root message of the thread and asks for the thread
		 * to be expanded there - a reply of its own is not addressable, a link to one is out of scope.
		 * `buildMessageLink` picks between the chat and the task addressing of the parent, and the flag of
		 * the thread applies over either of them.
		 */
		getCopyLinkItem() {
			const threadRoot = this.#getThreadRoot();
			if (!threadRoot) {
				return null;
			}
			return {
				title: main_core.Loc.getMessage('IM_DIALOG_CHAT_MENU_COPY_LINK_MSGVER_1'),
				icon: ui_iconSet_api_core.Outline.LINK,
				onClick: () => {
					im_v2_lib_analytics.Analytics.getInstance().messageContextMenu.onCopyLink(this.context.dialogId);
					const link = new URL(im_v2_lib_chat.ChatManager.buildMessageLink(threadRoot.parentDialogId, threadRoot.postId));
					link.searchParams.set(im_v2_const.GetParameter.openThread, im_v2_const.ThreadLinkFlag);
					if (BX.clipboard?.copy(link.toString())) {
						im_v2_lib_notifier.Notifier.message.onCopyLinkComplete();
					}
				}
			};
		}

		// Both the gesture out of the panel and the link name the same pair: the chat that carries the
		// thread and the message it hangs on. Neither item is offered while the pair is unknown.
		#getThreadRoot() {
			const parentChat = this.store.getters['chats/getParent'](this.context.dialogId);
			const postId = this.store.getters['messages/comments/getMessageIdByChatId'](this.context.chatId);
			if (!parentChat || !postId) {
				return null;
			}
			return {
				parentDialogId: parentChat.dialogId,
				postId
			};
		}
	}

	// noinspection ES6PreferShortImport

	class MessageMenuManager {
		static #instance = null;
		#defaultMenuByCallback = new Map();
		#customMenuByCallback = new Map();
		#menuByMessageType = new Map();
		#menuInstance = null;
		static getInstance() {
			if (!this.#instance) {
				this.#instance = new MessageMenuManager();
			}
			return this.#instance;
		}
		constructor() {
			this.#registerDefaultMenus();
		}
		openMenu(payload) {
			this.destroyMenuInstance();
			const {
				messageContext,
				target,
				applicationContext
			} = payload;
			const MenuClass = this.#resolveMenuClass(messageContext);
			this.#menuInstance = new MenuClass(applicationContext);
			this.#menuInstance.openMenu(messageContext, target);
		}
		registerMenuByCallback(callback, menuClass) {
			this.#customMenuByCallback.set(callback, menuClass);
		}
		unregisterMenuByCallback(callback) {
			this.#customMenuByCallback.delete(callback);
		}
		destroyMenuInstance() {
			if (!this.#menuInstance) {
				return;
			}
			this.#menuInstance.destroy();
			this.#menuInstance = null;
		}
		shouldUseNativeContextMenu(target) {
			return Boolean(target.closest(`[${im_v2_const.DataAttribute.useNativeContextMenu}]`));
		}
		registerMenuByMessageType(messageType, menuClass) {
			if (this.#hasMenuForMessageType(messageType)) {
				return;
			}
			this.#menuByMessageType.set(messageType, menuClass);
		}
		#resolveMenuClass(context) {
			if (!this.#isCustomMenuAllowed(context)) {
				return this.#getDefaultMenuClass(context);
			}
			const customMenu = this.#getCustomMenuClass(context);
			return customMenu ?? this.#getDefaultMenuClass(context);
		}
		#registerDefaultMenus() {
			this.#defaultMenuByCallback.set(this.#isChannel.bind(this), ChannelMessageMenu);
			// Before #isComment(): the class is taken from the first predicate that answers, and a thread is
			// of the very same chat type as the comments of a post, so #isComment() catches both.
			this.#defaultMenuByCallback.set(this.#isThread.bind(this), ThreadMessageMenu);
			this.#defaultMenuByCallback.set(this.#isComment.bind(this), CommentsMessageMenu);
			this.#defaultMenuByCallback.set(this.#isCopilot.bind(this), CopilotMessageMenu);
			this.#defaultMenuByCallback.set(this.#isAiAssistant.bind(this), AiAssistantMessageMenu);
			this.#defaultMenuByCallback.set(this.#isTaskComments.bind(this), TaskCommentsMessageMenu);
		}
		#isCustomMenuAllowed(context) {
			return !im_v2_lib_channel.ChannelManager.isCommentsPostMessage(context, context.dialogId);
		}
		#getDefaultMenuClass(context) {
			const MenuClass = this.#getClassByMap(this.#defaultMenuByCallback, context);
			return MenuClass ?? MessageMenu;
		}
		#getCustomMenuClass(context) {
			if (this.#hasMenuForMessageType(context.componentId)) {
				return this.#getMenuForMessageType(context.componentId);
			}
			return this.#getClassByMap(this.#customMenuByCallback, context);
		}
		#getClassByMap(menuMap, context) {
			const menuMapEntries = menuMap.entries();
			for (const [callback, MenuClass] of menuMapEntries) {
				if (callback(context)) {
					return MenuClass;
				}
			}
			return null;
		}
		#getChatType(dialogId) {
			const chat = im_v2_application_core.Core.getStore().getters['chats/get'](dialogId, true);
			return chat.type;
		}
		#isChannel(context) {
			return im_v2_lib_channel.ChannelManager.isChannel(context.dialogId);
		}

		// Told apart from the comments of a post by the parent, not by the type of the chat itself.
		#isThread(context) {
			return im_v2_lib_channel.ThreadManager.isThread(context.dialogId);
		}
		#isComment(context) {
			const type = this.#getChatType(context.dialogId);
			return type === im_v2_const.ChatType.comment;
		}
		#isCopilot(context) {
			return new im_v2_lib_copilot.CopilotManager().isCopilotChat(context.dialogId);
		}
		#isAiAssistant(context) {
			return im_v2_application_core.Core.getStore().getters['users/bots/isAiAssistant'](context.dialogId);
		}
		#isTaskComments(context) {
			const type = this.#getChatType(context.dialogId);
			return type === im_v2_const.ChatType.taskComments;
		}
		#hasMenuForMessageType(messageType) {
			return this.#menuByMessageType.has(messageType);
		}
		#getMenuForMessageType(messageType) {
			return this.#menuByMessageType.get(messageType);
		}
	}

	class BaseFileContextMenu extends BaseMenu {
		id = im_v2_const.PopupType.messageBaseFileMenu;
		constructor() {
			super();
			this.id = 'bx-im-message-file-context-menu';
			this.diskService = new im_v2_provider_service_disk.DiskService();
		}
		getMenuItems() {
			return [this.getDownloadFileItem(), this.getSaveToDiskItem()];
		}
		getDownloadFileItem() {
			const file = this.#getMessageFile();
			if (!file) {
				return null;
			}
			return {
				title: main_core.Loc.getMessage('IM_MESSAGE_FILE_MENU_DOWNLOAD_FILE'),
				dataset: {
					testid: 'im-message-file-menu-download-file'
				},
				onClick: async function () {
					this.menuInstance.close();
					await MenuFileActions.download(file);
				}.bind(this)
			};
		}
		getSaveToDiskItem() {
			const file = this.#getMessageFile();
			if (!file) {
				return null;
			}
			const fileIds = this.#getSavableFileIds();
			if (!main_core.Type.isArrayFilled(fileIds)) {
				return null;
			}
			return {
				title: main_core.Loc.getMessage('IM_MESSAGE_FILE_MENU_SAVE_ON_DISK_MSGVER_1'),
				dataset: {
					testid: 'im-message-file-menu-save-on-disk'
				},
				onClick: async function () {
					this.menuInstance.close();
					try {
						await this.diskService.save(fileIds);
						im_v2_lib_notifier.Notifier.file.onDiskSaveComplete();
					} catch (error) {
						MenuFileActions.notifyError(error);
					}
				}.bind(this)
			};
		}

		// Both items go through here, so one gate closes them together: a video note follows the portal
		// download policy, and an allowed one still needs a link a stale model may no longer carry.
		#getMessageFile() {
			if (!this.context.fileId) {
				return null;
			}
			const file = this.store.getters['files/get'](this.context.fileId);
			if (im_v2_lib_feature.VideoNoteDownloadManager.isForbiddenFor(file)) {
				return null;
			}
			if (file?.isVideoNote && !im_v2_lib_feature.VideoNoteDownloadManager.hasUsableDownloadUrl(file)) {
				return null;
			}
			return file;
		}

		// The item saves the whole message, not the file of its own tile, and the server rejects a batch
		// with a forbidden video note as a whole. Dropping such a note keeps the rest of the message savable.
		#getSavableFileIds() {
			const fileIds = main_core.Type.isArray(this.context.files) ? this.context.files : [];
			return fileIds.filter(fileId => {
				return !im_v2_lib_feature.VideoNoteDownloadManager.isForbiddenFor(this.store.getters['files/get'](fileId));
			});
		}
	}

	const MenuSectionCode = {
		first: 'first',
		second: 'second'
	};
	class StickerPackMenu extends BaseMenu {
		static events = {
			showPackForm: 'showPackForm',
			closeParentPopup: 'closeParentPopup'
		};
		constructor() {
			super();
			this.id = im_v2_const.PopupType.stickerPackContextMenu;
		}
		getMenuOptions() {
			return {
				...super.getMenuOptions(),
				angle: false
			};
		}
		getMenuItems() {
			if (this.context.isRecent) {
				return [this.getClearRecentItem()];
			}
			return [...this.groupItems([this.getEditPackItem()], MenuSectionCode.first), ...this.groupItems([this.getUnlinkPackItem(), this.getDeletePackItem()], MenuSectionCode.second)];
		}
		getMenuGroups() {
			return this.getMenuItems().map(menuItem => {
				return {
					code: menuItem.sectionCode
				};
			});
		}
		getEditPackItem() {
			if (!im_v2_lib_permission.PermissionManager.getInstance().canPerformActionByUserType(im_v2_const.ActionByUserType.changeStickerPack)) {
				return null;
			}
			if (!this.#isPackOwner()) {
				return null;
			}
			return {
				title: main_core.Loc.getMessage('IM_LIB_MENU_EDIT_STICKER_PACK'),
				icon: ui_iconSet_api_core.Outline.EDIT_M,
				onClick: () => {
					this.emit(StickerPackMenu.events.showPackForm);
				}
			};
		}
		getDeletePackItem() {
			if (!this.#canDeletePack()) {
				return null;
			}
			return {
				title: main_core.Loc.getMessage('IM_LIB_MENU_REMOVE_STICKER_PACK'),
				design: ui_system_menu.MenuItemDesign.Alert,
				icon: ui_iconSet_api_core.Outline.TRASHCAN,
				onClick: async () => {
					const confirmResult = await im_v2_lib_confirm.showStickerPackDeleteConfirm();
					if (!confirmResult) {
						return;
					}
					this.emit(StickerPackMenu.events.closeParentPopup);
					await im_v2_provider_service_sticker.StickerService.getInstance().deletePack({
						id: this.context.pack.id,
						type: this.context.pack.type
					});
					im_v2_lib_notifier.Notifier.sticker.onRemovePackComplete();
				}
			};
		}
		getUnlinkPackItem() {
			if (!this.#canUnlinkPack()) {
				return null;
			}
			return {
				title: main_core.Loc.getMessage('IM_LIB_MENU_UNLINK_STICKER_PACK'),
				design: ui_system_menu.MenuItemDesign.Alert,
				icon: ui_iconSet_api_core.Outline.TRASHCAN,
				onClick: async () => {
					const confirmResult = await im_v2_lib_confirm.showStickerPackUnlinkConfirm();
					if (!confirmResult) {
						return;
					}
					this.emit(StickerPackMenu.events.closeParentPopup);
					await im_v2_provider_service_sticker.StickerService.getInstance().unlinkPack({
						id: this.context.pack.id,
						type: this.context.pack.type
					});
					im_v2_lib_notifier.Notifier.sticker.onRemovePackComplete();
				}
			};
		}
		getClearRecentItem() {
			return {
				title: main_core.Loc.getMessage('IM_LIB_MENU_CLEAR_RECENT_STICKERS'),
				icon: ui_iconSet_api_core.Outline.BROOM,
				onClick: () => {
					void im_v2_provider_service_sticker.StickerService.getInstance().clearRecent();
				}
			};
		}
		#isPackOwner() {
			return this.context.pack.authorId === im_v2_application_core.Core.getUserId();
		}
		#isVendorStickerPack() {
			return this.context.packType === im_v2_const.StickerPackType.vendor;
		}
		#canUnlinkPack() {
			if (this.#isVendorStickerPack()) {
				return false;
			}
			if (!this.context.pack.isAdded) {
				return false;
			}
			return !this.#isPackOwner();
		}
		#canDeletePack() {
			if (this.#isVendorStickerPack()) {
				return false;
			}
			return this.#isPackOwner();
		}
	}

	class StickerMenu extends BaseMenu {
		static events = {
			closeParentPopup: 'closeParentPopup'
		};
		constructor() {
			super();
			this.id = im_v2_const.PopupType.stickerContextMenu;
		}
		getMenuOptions() {
			return {
				...super.getMenuOptions(),
				angle: false
			};
		}
		getMenuItems() {
			return [this.getSendItem(), this.getRemoveFromRecentItem(), this.getDeleteFromPackItem()];
		}
		getSendItem() {
			return {
				title: main_core.Loc.getMessage('IM_LIB_MENU_SEND_STICKER'),
				icon: ui_iconSet_api_core.Outline.SEND,
				onClick: async () => {
					this.emit(StickerMenu.events.closeParentPopup);

					// draft is loaded lazily so the shared menu bundle does not pull it (and ui.dexie) eagerly
					const {
						DraftManager
					} = await main_core.Runtime.loadExtension('im.v2.lib.draft');
					const isReplyWithMediaAvailable = im_v2_lib_feature.FeatureManager.isFeatureAvailable(im_v2_lib_feature.Feature.isReplyWithMediaAvailable);
					const replyId = isReplyWithMediaAvailable ? DraftManager.getInstance().getReplyMessageId(this.context.dialogId) : undefined;
					void im_v2_provider_service_sending.SendingService.getInstance().sendMessageWithSticker({
						dialogId: this.context.dialogId,
						stickerParams: {
							id: this.context.sticker.id,
							packId: this.context.sticker.packId,
							packType: this.context.sticker.packType
						},
						replyId
					});
					if (replyId > 0) {
						main_core_events.EventEmitter.emit(im_v2_const.EventType.textarea.closePanel, {
							dialogId: this.context.dialogId
						});
					}
				}
			};
		}
		getDeleteFromPackItem() {
			if (this.context.isRecent) {
				return null;
			}
			const isPacksOwner = this.#isPackOwner();
			if (!isPacksOwner) {
				return null;
			}
			return {
				title: main_core.Loc.getMessage('IM_LIB_MENU_REMOVE_STICKER'),
				design: ui_system_menu.MenuItemDesign.Alert,
				icon: ui_iconSet_api_core.Outline.TRASHCAN,
				onClick: () => {
					void im_v2_provider_service_sticker.StickerService.getInstance().deleteStickerFromPack({
						ids: [this.context.sticker.id],
						packId: this.context.sticker.packId,
						packType: this.context.sticker.packType
					});
				}
			};
		}
		getRemoveFromRecentItem() {
			if (!this.context.isRecent) {
				return null;
			}
			return {
				title: main_core.Loc.getMessage('IM_LIB_MENU_REMOVE_RECENT_STICKER'),
				icon: ui_iconSet_api_core.Outline.CIRCLE_MINUS,
				design: ui_system_menu.MenuItemDesign.Alert,
				onClick: () => {
					void im_v2_provider_service_sticker.StickerService.getInstance().removeFromRecent({
						id: this.context.sticker.id,
						packId: this.context.sticker.packId,
						packType: this.context.sticker.packType
					});
				}
			};
		}
		#isPackOwner() {
			const pack = im_v2_application_core.Core.getStore().getters['stickers/packs/getByIdentifier']({
				id: this.context.sticker.packId,
				type: this.context.sticker.packType
			});
			if (!pack) {
				return false;
			}
			return pack.authorId === im_v2_application_core.Core.getUserId();
		}
	}

	exports.AiAssistantMessageMenu = AiAssistantMessageMenu;
	exports.BaseFileContextMenu = BaseFileContextMenu;
	exports.BaseMenu = BaseMenu;
	exports.MenuFileActions = MenuFileActions;
	exports.MessageMenu = MessageMenu;
	exports.MessageMenuManager = MessageMenuManager;
	exports.ReadAllMenu = ReadAllMenu;
	exports.ReadAllOperation = ReadAllOperation;
	exports.RecentMenu = RecentMenu;
	exports.StickerMenu = StickerMenu;
	exports.StickerPackMenu = StickerPackMenu;
	exports.TaskCommentsMessageMenu = TaskCommentsMessageMenu;
	exports.ThreadMenu = ThreadMenu;
	exports.UserMenu = UserMenu;

})(this.BX.Messenger.v2.Lib = this.BX.Messenger.v2.Lib || {}, BX, BX.Event, BX.Main, BX.UI.System, BX.Messenger.v2.Application, BX.Messenger.v2.Const, BX.Messenger.v2.Service, BX.UI.IconSet, BX.Messenger.v2.Lib, BX.Messenger.v2.Lib, BX.Messenger.v2.Lib, BX.Messenger.v2.Service, BX.UI.Accessibility, BX.UI.Dialogs, BX.Messenger.v2.Lib, BX.Messenger.v2.Lib, BX.Messenger.v2.Lib, BX.Messenger.v2.Lib, BX.Messenger.v2.Lib, BX.Messenger.v2.Lib, BX.Messenger.v2.Lib, BX.Messenger.v2.Lib, BX.Messenger.v2.Service, BX.Messenger.v2.Service, BX.Messenger.v2.Lib, BX.Messenger.v2.Service, BX.Messenger.v2.Service, BX.Messenger.v2.Lib, BX.Messenger.v2.Lib, BX.Messenger.v2.Lib, BX.Messenger.v2.Lib, BX.Messenger.v2.Lib, BX.Messenger.v2.Lib, BX.Messenger.v2.Lib, BX.Messenger.v2.Lib, BX.Messenger.v2.Lib, BX.Messenger.v2.Lib, BX.Messenger.v2.Service, BX.Messenger.v2.Lib, BX.Messenger.v2.Provider.Service, BX.Messenger.v2.Service);
//# sourceMappingURL=registry.bundle.js.map
