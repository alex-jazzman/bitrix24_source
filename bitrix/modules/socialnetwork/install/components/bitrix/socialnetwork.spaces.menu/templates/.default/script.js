/* eslint-disable */
this.BX = this.BX || {};
this.BX.Socialnetwork = this.BX.Socialnetwork || {};
(function (exports, main_core, main_core_events, pull_client, tasks_scrum_meetings, tasks_scrum_methodology, im_public, ui_entitySelector, ui_buttons, socialnetwork_logo, socialnetwork_controller, ui_popupcomponentsmaker, socialnetwork_groupPrivacy, main_popup) {
	'use strict';

	class PullRequests extends main_core_events.EventEmitter {
		#entityId;
		#currentUserId;
		constructor(entityId, currentUserId) {
			super();
			this.setEventNamespace('BX.Socialnetwork.Spaces.Menu.PullRequests');
			this.#entityId = parseInt(entityId, 10);
			this.#currentUserId = parseInt(currentUserId, 10);
		}
		getModuleId() {
			return 'socialnetwork';
		}
		getMap() {
			return {
				workgroup_user_add: this.#update.bind(this),
				workgroup_user_delete: this.#update.bind(this),
				workgroup_user_update: this.#update.bind(this),
				workgroup_update: this.#update.bind(this),
				user_spaces_counter: this.#updateCounters.bind(this),
				space_feature_change: this.#updateMenuItem.bind(this)
			};
		}
		#update(data) {
			if (parseInt(data.params.GROUP_ID, 10) === this.#entityId) {
				this.emit('update');
			}
		}
		#updateCounters(data) {
			if (data.userId && parseInt(data.userId, 10) === this.#currentUserId) {
				// eslint-disable-next-line no-param-reassign
				data.space = data.spaces.find(space => space.id === this.#entityId);
				if (!data.space) {
					// no counters for this space
					// eslint-disable-next-line no-param-reassign
					data.space = {
						id: this.#entityId,
						metrics: {
							countersTasksTotal: 0,
							countersCalendarTotal: 0,
							countersLiveFeedTotal: 0
						}
					};
				}
				this.emit('updateCounters', data);
			}
		}
		#updateMenuItem(data) {
			if (data.GROUP_ID === this.#entityId && data.USER_ID === this.#currentUserId) {
				this.emit('updateMenuItem', data);
			}
		}
	}

	// The class of intranet is passed at the click: intranet may be absent from the portal or its extension not loaded.
	// Nothing of the button is shown: the loader stays off and the hint goes to the clicked element of the spaces.
	function createSpacesControlButtonClass(ControlButton) {
		return class SpacesControlButton extends ControlButton {
			hintBindElement = null;

			// The events only add a comment after a meeting or a post made from the menu of the button, which is not shown.
			// The subscription in the top window would keep every instance of the reloaded frame of the spaces.
			subscribeEvents() {}
			showLoader() {}
			hideLoader() {}
			showHintPopup(message) {
				const button = this.button;
				this.button = this.hintBindElement ?? button;
				try {
					super.showHintPopup(message);
				} finally {
					this.button = button;
				}
			}
		};
	}

	class CreateChatFooter extends ui_entitySelector.DefaultFooter {
		#buttons;
		constructor(dialog, options) {
			super(dialog, options);
			this.#buttons = {
				createChatButton: null,
				cancelButton: null
			};
			this.handleDialogDestroy = this.handleDialogDestroy.bind(this);
			this.handleSelectedItemsUpdated = this.handleSelectedItemsUpdated.bind(this);
			this.bindEvents();
		}
		getContent() {
			this.options.containerClass = 'sn-ui-selector-footer-create-chat';
			return main_core.Tag.render`
			<div>
				${this.renderCreateChatButton()}
				${this.renderCancelButton()}
			</div>
		`;
		}
		renderCreateChatButton() {
			this.#buttons.createChatButton = new ui_buttons.Button({
				text: main_core.Loc.getMessage('SOCNET_ENTITY_SELECTOR_CREATE'),
				round: true,
				color: ui_buttons.ButtonColor.PRIMARY,
				size: ui_buttons.ButtonSize.SMALL,
				events: {
					click: this.createChatButtonClickHandler.bind(this)
				}
			});
			this.#buttons.createChatButton.setDisabled(true);
			return this.#buttons.createChatButton.getContainer();
		}
		createChatButtonClickHandler() {
			const userIds = this.getDialog().getSelectedItems().map(item => item.getId());
			this.#buttons.createChatButton.setWaiting(true);
			this.createChatAction(userIds).then(async response => {
				const chatId = 'chat' + response.data;
				const {
					Messenger
				} = await main_core.Runtime.loadExtension('im.public.iframe');
				Messenger.openChat(chatId);
				this.#buttons.createChatButton.setWaiting(false);
				this.getDialog().deselectAll();
				this.getDialog().hide();
			});
		}
		createChatAction(userIds) {
			return BX.ajax.runAction('socialnetwork.api.chat.create', {
				data: {
					userIds
				}
			});
		}
		renderCancelButton() {
			this.#buttons.cancelButton = new ui_buttons.Button({
				text: main_core.Loc.getMessage('SOCNET_ENTITY_SELECTOR_CANCEL'),
				round: true,
				color: ui_buttons.ButtonColor.LIGHT_BORDER,
				size: ui_buttons.ButtonSize.SMALL,
				events: {
					click: this.cancelButtonClickHandler.bind(this)
				}
			});
			return this.#buttons.cancelButton.getContainer();
		}
		cancelButtonClickHandler() {
			this.getDialog().hide();
		}
		bindEvents() {
			this.getDialog().subscribe('onDestroy', this.handleDialogDestroy);
			this.getDialog().subscribe('Item:onSelect', this.handleSelectedItemsUpdated);
			this.getDialog().subscribe('Item:onDeselect', this.handleSelectedItemsUpdated);
		}
		unbindEvents() {
			this.getDialog().unsubscribe('onDestroy', this.handleDialogDestroy);
			this.getDialog().unsubscribe('Item:onSelect', this.handleSelectedItemsUpdated);
			this.getDialog().unsubscribe('Item:onDeselect', this.handleSelectedItemsUpdated);
		}
		handleSelectedItemsUpdated() {
			if (!this.#buttons.createChatButton) {
				return;
			}
			this.#buttons.createChatButton.setDisabled(this.getDialog().getSelectedItems().length === 0);
		}
		handleDialogDestroy() {
			this.unbindEvents();
		}
	}

	class UserSelector extends main_core_events.EventEmitter {
		#bindElement;
		#title;
		#preselectedItems;
		#onClose;
		#onLoad;
		#groupId;
		#createChat;
		constructor(options) {
			super(options);
			this.setEventNamespace('SocialNetwork.Spaces.UserSelector');
			this.#bindElement = options.bindElement;
			this.#title = options.title;
			this.#preselectedItems = options.preselectedItems ?? [];
			this.#onClose = options.onClose ?? (() => {});
			this.#onLoad = options.onLoad ?? (() => {});
			this.#groupId = options.groupId ?? 0;
			this.#createChat = options.createChat ?? false;
		}
		getDialog() {
			if (!this.dialog) {
				const title = this.#title;
				class UserSelectorDialogHeader extends ui_entitySelector.BaseHeader {
					render() {
						return main_core.Tag.render`
						<div class="sn-spaces__entity-dialog-header">${title}</div>
					`;
					}
				}
				this.dialog = new ui_entitySelector.Dialog({
					targetNode: this.#bindElement,
					width: 400,
					dropdownMode: true,
					header: UserSelectorDialogHeader,
					enableSearch: true,
					context: 'socialnetwork.spaces',
					preselectedItems: this.#preselectedItems,
					entities: [{
						id: 'user',
						substituteEntityId: this.#createChat ? 'project-user' : null,
						options: {
							footerInviteIntranetOnly: true,
							showInvitationFooter: !this.#createChat,
							projectId: this.#groupId
						}
					}],
					searchTabOptions: this.#createChat && {
						stubOptions: {
							title: main_core.Loc.getMessage('SN_SPACES_USER_SELECTOR_SEARCH_TAB_EMPTY_TITLE'),
							subtitle: main_core.Loc.getMessage('SN_SPACES_USER_SELECTOR_SEARCH_TAB_EMPTY_TEXT')
						}
					},
					events: {
						onHide: this.#onClose,
						onLoad: this.#onLoad,
						'SearchTab:onLoad': this.#onLoad
					}
				});
				if (this.#createChat) {
					this.dialog.setFooter(CreateChatFooter);
				}
				this.#bindSliderEvents();
			}
			return this.dialog;
		}
		reload() {
			this.dialog.loadState = 'UNSENT';
			this.dialog.load();
		}
		#bindSliderEvents() {
			main_core_events.EventEmitter.subscribe('SidePanel.Slider:onOpenStart', event => {
				const slider = event.target;
				if (this.#getImBar()) {
					main_core.Dom.style(this.#getImBar(), 'zIndex', slider.getZindex());
				}
			});
			main_core_events.EventEmitter.subscribe('SidePanel.Slider:onBeforeCloseComplete', event => {
				const slider = event.target;
				if (this.#isInviteSlider(slider) && this.#getImBar()) {
					main_core.Dom.style(this.#getImBar(), 'zIndex', '');
				}
			});
		}
		#isInviteSlider(slider) {
			return slider.options.data?.entitySelectorId === this.dialog.getId();
		}
		#getImBar() {
			return document.getElementById('bx-im-bar');
		}
	}

	class Chat {
		#entityType;
		#entityId;
		#groupMembersList;
		#controlButton = null;
		constructor(params) {
			this.#entityType = params.entityType;
			this.#entityId = params.entityId;
			this.#groupMembersList = params.groupMembersList;
		}
		startVideoCall(bindElement = null) {
			const controlButton = this.#getControlButton(bindElement);
			if (controlButton) {
				controlButton.startVideoCall();
				return;
			}
			this.#startLegacyVideoCall();
		}

		// One instance per chat, as its state guards against a repeated click while the request is in flight.
		#getControlButton(bindElement) {
			if (!this.#controlButton) {
				const ControlButton = main_core.Reflection.getClass('BX.Intranet.ControlButton');
				if (!main_core.Type.isFunction(ControlButton)) {
					return null;
				}
				const SpacesControlButton = createSpacesControlButtonClass(ControlButton);
				this.#controlButton = new SpacesControlButton({
					container: document.createElement('div'),
					entityType: this.#entityType === 'group' ? 'workgroup' : 'user',
					entityId: this.#entityId,
					analyticsLabel: {
						entity: this.#entityType
					}
				});
			}
			if (bindElement) {
				this.#controlButton.hintBindElement = bindElement;
			}
			return this.#controlButton;
		}
		#startLegacyVideoCall() {
			// eslint-disable-next-line promise/catch-or-return
			main_core.ajax.runAction('intranet.controlbutton.getVideoCallChat', {
				data: {
					entityType: this.#entityType === 'group' ? 'workgroup' : 'user',
					entityId: this.#entityId
				},
				analyticsLabel: {
					entity: this.#entityType
				}
			}).then(response => {
				if (response.data) {
					im_public.Messenger.startVideoCall(`chat${response.data}`, true);
				}
				this.chatLockCounter = 0;
			}, response => {
				if (response.errors[0].code === 'lock_error' && this.chatLockCounter < 4) {
					this.chatLockCounter++;
					this.#startLegacyVideoCall();
				}
			});
		}
		openChat() {
			// eslint-disable-next-line promise/catch-or-return
			main_core.ajax.runAction('intranet.controlbutton.getChat', {
				data: {
					entityType: this.#entityType === 'group' ? 'workgroup' : 'user',
					entityId: this.#entityId
				},
				analyticsLabel: {
					entity: this.#entityType
				}
			}).then(response => {
				if (response.data) {
					im_public.Messenger.openChat(`chat${parseInt(response.data, 10)}`);
				}
				this.chatLockCounter = 0;
			}, response => {
				if (response.errors[0].code === 'lock_error' && this.chatLockCounter < 4) {
					this.chatLockCounter++;
					this.openChat();
				}
			});
		}
		createChat(node) {
			this.getDialog(node).show();
		}
		getDialog(node) {
			if (!this.userSelector) {
				this.userSelector = new UserSelector({
					bindElement: node,
					createChat: true,
					title: main_core.Loc.getMessage('SN_SPACES_CREATE_CHAT'),
					onLoad: this.#updateMemberNodes.bind(this),
					groupId: this.#entityId
				});
			}
			return this.userSelector.getDialog();
		}
		update(groupDataPromise) {
			// eslint-disable-next-line promise/catch-or-return
			groupDataPromise.then(response => {
				this.#groupMembersList = response.groupMembersList;
				this.userSelector?.reload();
			});
		}
		#updateMemberNodes() {
			const membersIds = this.#groupMembersList.filter(user => user.isMember).map(item => parseInt(item.id));
			this.getDialog().getItems().forEach(item => {
				const isHidden = !membersIds.includes(item.getId());
				item.setHidden(isHidden);
				if (isHidden && item.isSelected()) {
					item.deselect();
				}
			});
		}
	}

	class Invite extends main_core_events.EventEmitter {
		#node;
		#invitedUsers;
		#cannotInvite;
		constructor(options) {
			super(options);
			this.setEventNamespace('SocialNetwork.Spaces.Invite');
			this.#node = options.node;
			this.#invitedUsers = this.#prepareInvited(options.groupMembersList);
			this.#cannotInvite = this.#prepareCannotInvite(options.groupMembersList);
		}
		show() {
			this.getDialog().show();
		}
		close() {
			this.getDialog().hide();
		}
		#onClose() {
			const users = [...this.dialog.getSelectedItems()].map(item => item.id);
			if (!this.#arraysAreEqual(users, this.#invitedUsers)) {
				this.#invitedUsers = users;
				this.emit('usersSelected', this.#invitedUsers);
			}
			this.emit('onClose');
		}
		#arraysAreEqual(arr1, arr2) {
			return [...arr1].sort().toString() === [...arr2].sort().toString();
		}
		isShown() {
			this.getDialogPopup().isShown();
		}
		getDialogPopup() {
			return this.getDialog().getPopup();
		}
		getDialog() {
			if (!this.dialog) {
				const userSelector = new UserSelector({
					bindElement: this.#node,
					title: main_core.Loc.getMessage('SN_SPACES_MENU_SPACE_INVITE_MEMBERS'),
					preselectedItems: this.#prepareItems(),
					onClose: this.#onClose.bind(this),
					onLoad: this.#updateCannotInviteNodes.bind(this)
				});
				this.dialog = userSelector.getDialog();
				this.dialog.getPopup().setAngle({
					position: 'top',
					offset: this.#node.offsetWidth + parseInt(getComputedStyle(this.#node).marginLeft)
				});
			}
			return this.dialog;
		}
		update(groupDataPromise) {
			groupDataPromise.then(response => {
				this.#invitedUsers = this.#prepareInvited(response.groupMembersList);
				this.#cannotInvite = this.#prepareCannotInvite(response.groupMembersList);
				this.#updateCannotInviteNodes();
			});
		}
		#updateCannotInviteNodes() {
			this.dialog?.getItems().forEach(item => {
				const isNotInInvited = !this.#invitedUsers.includes(item.getId());
				const isHidden = this.#cannotInvite.includes(item.getId());
				item.setHidden(isHidden);
				if ((isHidden || isNotInInvited) && item.isSelected()) {
					item.deselect();
				}
			});
		}
		#prepareInvited(users) {
			return users.filter(user => user.invited).map(user => parseInt(user.id));
		}
		#prepareCannotInvite(users) {
			return users.filter(user => !user.invited).map(user => parseInt(user.id));
		}
		#prepareItems() {
			return this.#invitedUsers.map(userId => ['user', parseInt(userId)]);
		}
	}

	class ChatAction extends main_core_events.EventEmitter {
		#canUse;
		constructor(params) {
			super();
			this.setEventNamespace('BX.Socialnetwork.Spaces.Settings.ChatAction');
			this.#canUse = params.canUse === true;
		}
		render() {
			const videoCallId = 'spaces-settings-video-call';
			const openChatId = 'spaces-settings-open-chat';
			const createChatId = 'spaces-settings-create-chat';
			const disabled = this.#canUse ? '' : '--disabled';
			const node = main_core.Tag.render`
			<div class="sn-spaces__popup-communication">
				<div
					data-id="${videoCallId}"
					class="sn-spaces__popup-communication-item ${disabled}"
				>
					<div
						class="ui-icon-set --video-1"
						style="--ui-icon-set__icon-size: 26px;"
					></div>
					<div class="sn-spaces__popup-communication-item_text">
						${main_core.Loc.getMessage('SN_SPACES_MENU_CHAT_VIDEO_CALL_HD')}
					</div>
				</div>
				<div
					data-id="${openChatId}"
					class="sn-spaces__popup-communication-item ${disabled}"
				>
					<div
						class="ui-icon-set --chat-1"
						style="--ui-icon-set__icon-size: 26px;"
					></div>
					<div class="sn-spaces__popup-communication-item_text">
						${main_core.Loc.getMessage('SN_SPACES_MENU_CHAT_OPEN')}
					</div>
				</div>
				<div
					data-id="${createChatId}"
					class="sn-spaces__popup-communication-item ${disabled}" 
				>
					<div
						class="ui-icon-set --add-chat"
						style="--ui-icon-set__icon-size: 26px;"
					></div>
					<div class="sn-spaces__popup-communication-item_text">
						${main_core.Loc.getMessage('SN_SPACES_MENU_CHAT_CREATE')}
					</div>
				</div>
			</div>
		`;
			main_core.Event.bind(node.querySelector(`[data-id='${videoCallId}']`), 'click', () => this.emit('videoCall'));
			main_core.Event.bind(node.querySelector(`[data-id='${openChatId}']`), 'click', () => this.emit('openChat'));
			main_core.Event.bind(node.querySelector(`[data-id='${createChatId}']`), 'click', () => this.emit('createChat'));
			return node;
		}
	}

	class Follow extends main_core_events.EventEmitter {
		#follow;
		#canUse;
		#disabled;
		#node;
		constructor(params) {
			super();
			this.setEventNamespace('BX.Socialnetwork.Spaces.Settings.Follow');
			this.#follow = params.follow;
			this.#canUse = params.canUse === true;
			this.#disabled = false;
			this.#bindEvents();
		}
		render() {
			const followId = 'spaces-settings-follow';
			const iconClass = this.#follow ? '--sound-on' : '--sound-off';
			const disabled = this.#canUse ? '' : '--disabled';
			this.#node = main_core.Tag.render`
			<div
				data-id="${followId}"
				class="sn-spaces__popup-item --mini ${disabled}"
			>
				<div class="sn-spaces__popup-icon-round">
					<div
						class="ui-icon-set ${iconClass}"
						style="--ui-icon-set__icon-size: 22px;"
					></div>
				</div>
				<div class="sn-spaces__popup-icon-round-name">
					${this.#getLabel(this.#follow)}
				</div>
			</div>
		`;
			main_core.Event.bind(this.#node, 'click', this.#toggle.bind(this));
			return this.#node;
		}
		unDisable() {
			this.#disabled = false;
		}
		#toggle() {
			if (this.#disabled) {
				return;
			}
			this.#disabled = true;
			this.#follow = !this.#follow;
			this.emit('update', this.#follow);
			this.#changeIcon(this.#follow);
			this.#changeLabel(this.#follow);
		}
		#changeIcon(follow) {
			const iconNode = this.#node.querySelector('.ui-icon-set');
			if (follow) {
				main_core.Dom.removeClass(iconNode, '--sound-off');
				main_core.Dom.addClass(iconNode, '--sound-on');
			} else {
				main_core.Dom.removeClass(iconNode, '--sound-on');
				main_core.Dom.addClass(iconNode, '--sound-off');
			}
		}
		#changeLabel(follow) {
			const nameNode = this.#node.querySelector('.sn-spaces__popup-icon-round-name');
			nameNode.textContent = this.#getLabel(follow);
		}
		#getLabel(follow) {
			return follow ? main_core.Loc.getMessage('SN_SPACES_MENU_FOLLOW_N') : main_core.Loc.getMessage('SN_SPACES_MENU_FOLLOW_Y');
		}
		#bindEvents() {
			main_core_events.EventEmitter.subscribe('followChanged', function (event) {
				this.#follow = event.data.isFollowed;
				this.#changeLabel(this.#follow);
				this.#changeIcon(this.#follow);
			}.bind(this));
		}
	}

	class Info extends main_core_events.EventEmitter {
		#groupId;
		#title;
		#logo;
		#privacyCode;
		#privacyPopup;
		#actions;
		#layout;
		constructor(params) {
			super();
			this.setEventNamespace('BX.Socialnetwork.Spaces.Settings.Info');
			this.#layout = {};
			this.#groupId = params.groupId;
			this.#title = params.title;
			this.#logo = params.logo;
			this.#privacyCode = params.privacyCode;
			this.#actions = params.actions;
		}
		update(groupData) {
			const {
				name,
				privacyCode,
				avatar
			} = groupData;
			if (name) {
				this.#setTitle(name);
			}
			if (privacyCode) {
				this.#setPrivacy(privacyCode);
			}
			if (avatar) {
				this.#setAvatar(avatar);
			}
		}
		render() {
			this.#layout.wrapNode = main_core.Tag.render`
			<div class="sn-spaces__popup-item --main">
				<div class="sn-spaces__popup-settings_logo">
					${this.#renderSpaceAvatar()}
				</div>
				<div class="sn-spaces__popup-settings_info">
					${this.#renderTitle()}
					${this.#renderEditTitle()}
					${this.#renderPrivacy()}
				</div>
				${this.#renderMoreButton()}
			</div>
		`;
			main_core.Event.bind(this.#layout.wrapNode, 'click', event => {
				if (event.target === this.#layout.wrapNode || event.target === this.#layout.moreButtonNode) {
					this.emit('more');
				}
			});
			return this.#layout.wrapNode;
		}
		#renderSpaceAvatar() {
			const logo = new socialnetwork_logo.Logo(this.#logo);
			const avatarNode = main_core.Tag.render`
			<div class="sn-spaces__space-logo ${logo.getClass() ?? ''}">
				${logo.render()}
			</div>
		`;
			this.#layout.avatar?.replaceWith(avatarNode);
			this.#layout.avatar = avatarNode;
			return this.#layout.avatar;
		}
		#renderMoreButton() {
			this.#layout.moreButtonNode = main_core.Tag.render`
			<div 
				data-id="spaces-settings-space-info-btn"
				class="ui-icon-set --chevron-right"
				title="${main_core.Loc.getMessage('SN_SPACES_MENU_INFO_MORE_BTN')}"
			></div>
		`;
			return this.#layout.moreButtonNode;
		}
		#startEditTitle() {
			main_core.Dom.addClass(this.#layout.titleNode, '--hidden');
			main_core.Dom.removeClass(this.#layout.editTitleNode, '--hidden');
			const input = this.#layout.editTitleInput;
			input.focus();
			input.setSelectionRange(input.value.length, input.value.length);
		}
		#stopEditTitle() {
			main_core.Dom.addClass(this.#layout.editTitleNode, '--hidden');
			main_core.Dom.removeClass(this.#layout.titleNode, '--hidden');
		}
		#setTitle(value) {
			this.#title = value;
			this.#layout.editTitleInput.value = this.#title;
			this.#layout.titleTextNode.textContent = main_core.Text.encode(this.#title);
		}
		#renderTitle() {
			this.#layout.titleNode = main_core.Tag.render`
			<div class="sn-spaces__popup-settings_title">
				${this.#renderTitleText()}
				${this.#actions.canEdit ? this.#renderPencilIcon() : ''}
			</div>
		`;
			return this.#layout.titleNode;
		}
		#renderTitleText() {
			this.#layout.titleTextNode = main_core.Tag.render`
			<div
				data-id="spaces-settings-space-info-name"
				class="sn-spaces__popup-settings_name"
			>
				${main_core.Text.encode(this.#title)}
			</div>
		`;
			return this.#layout.titleTextNode;
		}
		#renderEditTitle() {
			const uiClasses = 'ui-ctl ui-ctl-textbox ui-ctl--w100 ui-ctl--transp ' + 'ui-ctl-no-border ui-ctl-xs ui-ctl-no-padding';
			this.#layout.editTitleNode = main_core.Tag.render`
			<div
				data-id="spaces-settings-space-info-edit"
				class="sn-spaces__popup-settings_title --hidden"
			>
				<div class="${uiClasses}">
					${this.#renderEditTitleInput()}
				</div>
			</div>
		`;
			const input = this.#layout.editTitleInput;
			main_core.Event.bind(input, 'keydown', event => {
				if (event.key === 'Escape' || event.key === 'Enter') {
					input.blur();
					event.stopImmediatePropagation();
				}
			});
			main_core.Event.bind(input, 'blur', () => {
				if (this.#title !== input.value) {
					this.#setTitle(input.value);
					socialnetwork_controller.Controller.changeTitle(this.#groupId, this.#title);
					this.emit('changeTitle', this.#title);
				}
				this.#stopEditTitle();
			});
			return this.#layout.editTitleNode;
		}
		#renderEditTitleInput() {
			this.#layout.editTitleInput = main_core.Tag.render`
			<input
				type="text"
				class="ui-ctl-element sn-spaces__popup-settings_name-input"
				value="${main_core.Text.encode(this.#title)}"
			>
		`;
			return this.#layout.editTitleInput;
		}
		#renderPrivacy() {
			this.#privacyPopup = this.#createPrivacyPopup();
			const node = main_core.Tag.render`
			<div
				data-id="spaces-settings-space-info-privacy"
				class="sn-spaces__popup-settings_select-private"
			>
				${this.#renderPrivacyText()}
				${this.#actions.canEdit ? this.#renderPrivacyIcon() : ''}
			</div>
		`;
			if (this.#actions.canEdit) {
				main_core.Event.bind(node, 'click', this.#showPrivacy.bind(this));
			}
			return node;
		}
		#createPrivacyPopup() {
			const privacyPopup = new socialnetwork_groupPrivacy.GroupPrivacy({
				privacyCode: this.#privacyCode
			});
			privacyPopup.subscribe('onShow', () => this.emit('setAutoHide', false));
			privacyPopup.subscribe('onAfterClose', () => this.emit('setAutoHide', true));
			privacyPopup.subscribe('changePrivacy', this.#changePrivacy.bind(this));
			return privacyPopup;
		}
		#showPrivacy(event) {
			this.#privacyPopup.show(event.target);
		}
		#renderPrivacyText() {
			this.#layout.privacyTextNode = main_core.Tag.render`
			<div class="sn-spaces__popup-settings_select-private-text">
				${this.#privacyPopup.getLabel()}
			</div>
		`;
			return this.#layout.privacyTextNode;
		}
		#renderPencilIcon() {
			const node = main_core.Tag.render`
			<div
				data-id="spaces-settings-space-info-title-edit" 
				class="ui-icon-set --pencil-40"
				style="--ui-icon-set__icon-size: 18px;"
			></div>
		`;
			main_core.Event.bind(node, 'click', this.#startEditTitle.bind(this));
			return node;
		}
		#renderPrivacyIcon() {
			return main_core.Tag.render`
			<div
				class="ui-icon-set --chevron-down"
				style="--ui-icon-set__icon-size: 14px;"
			></div>
		`;
		}
		#changePrivacy(baseEvent) {
			const privacyCode = baseEvent.getData();
			this.#setPrivacy(privacyCode);
			socialnetwork_controller.Controller.changePrivacy(this.#groupId, privacyCode);
			this.emit('changePrivacy', privacyCode);
		}
		#setPrivacy(privacyCode) {
			this.#privacyCode = privacyCode;
			this.#privacyPopup.setPrivacy(this.#privacyCode);
			this.#layout.privacyTextNode.textContent = this.#privacyPopup.getLabel();
		}
		#setAvatar(avatar) {
			this.#logo = {
				id: avatar,
				type: 'image'
			};
			this.#renderSpaceAvatar();
		}
	}

	class Members extends main_core_events.EventEmitter {
		#amount;
		#list;
		#counters;
		#actions;
		constructor(params) {
			super();
			this.setEventNamespace('BX.Socialnetwork.Spaces.Settings.Members');
			this.#amount = params.amount;
			this.#list = params.list;
			this.#counters = params.counters;
			this.#actions = params.actions;
		}
		render() {
			const inviteBtnId = 'spaces-settings-create-members-btn';
			const node = main_core.Tag.render`
			<div class="sn-spaces__popup-item_expandable">
				<div class="sn-spaces__popup-item --expandable">
					<div class="sn-spaces__popup-item_icon-block">
						<div class="sn-spaces__popup-item_icon">
							<div
								class="ui-icon-set --persons-3"
								style="--ui-icon-set__icon-size: 27px;"
							></div>
						</div>
					</div>
					<div class="sn-spaces__popup-item_main-info">
						<div class="sn-spaces__popup-item_members">
							<div class="sn-spaces__popup-item_members-info">
								${main_core.Loc.getMessage('SN_SPACES_MENU_MEMBERS_LABEL')}: ${parseInt(this.#amount, 10)}
							</div>
							${this.#canInvite() ? this.#renderInviteBtn(inviteBtnId) : ''}
						</div>
						${this.#renderList()}
					</div>
				</div>
				${this.#canInvite() && this.#hasCounters() ? this.#renderCounters() : ''}
			</div>
		`;
			const inviteNode = node.querySelector(`[data-id='${inviteBtnId}']`);
			main_core.Event.bind(node.querySelector('.--expandable'), 'click', event => {
				if (!inviteNode || !event.target.isEqualNode(inviteNode)) {
					this.emit('showUsers', 'all');
				}
			});
			return node;
		}
		#renderInviteBtn(inviteBtnId) {
			const node = main_core.Tag.render`
			<div 
				data-id="${inviteBtnId}" 
				class="ui-popupcomponentmaker__btn --border sn----spaces__popup-settings_btn"
			>
				${main_core.Loc.getMessage('SN_SPACES_MENU_MEMBERS_INVITE_BTN')}
			</div>
		`;
			main_core.Event.bind(node, 'click', () => this.emit('invite'));
			return node;
		}
		#renderList() {
			const groupedMembers = this.#prepareList();
			const visibleAmount = 3;
			const moderators = groupedMembers.moderators.slice(0, visibleAmount);
			const users = groupedMembers.users.slice(0, visibleAmount);
			const amount = this.#amount - (1 + moderators.length + users.length);
			return main_core.Tag.render`
			<div class="sn-spaces__popup-item_lists">
				<div class="sn-spaces__popup-item_list">
					${this.#renderOwner(groupedMembers.owner)}
				</div>
				<div
					class="sn-spaces__popup-item_list"
					style="${moderators.length > 0 ? '' : 'display: none;'}"
				>
					${moderators.map(member => {
			return this.#renderModerator(member);
		})}
				</div>
				<div
					class="sn-spaces__popup-item_list"
					style="${users.length > 0 ? '' : 'display: none;'}"
				>
					${users.map(member => {
			return this.#renderUser(member);
		})}
				</div>
				<div
					class="sn-spaces__popup-item_list-quantity"
					style="${amount > 0 ? '' : 'display: none;'}"
				>+${amount}</div>
			</div>
		`;
		}
		#renderCounters() {
			const outCounter = parseInt(this.#counters.workgroup_requests_out, 10);
			const inCounter = parseInt(this.#counters.workgroup_requests_in, 10);
			const outId = 'spaces-settings-members-counter-out';
			const inId = 'spaces-settings-members-counter-in';
			const renderOut = () => {
				if (!this.#hasOutCounters()) {
					return '';
				}
				return main_core.Tag.render`
				<div data-id="${outId}" class="sn-spaces__popup-item --primary">
					<div class="sn-spaces__popup-item_counter">${outCounter}</div>
					<span class="">${main_core.Loc.getMessage('SN_SPACES_MENU_MEMBERS_GREEN_LABEL')}</span>
					<div
						class="ui-icon-set --chevron-right"
						style="--ui-icon-set__icon-size: 14px;"
					></div>
				</div>
			`;
			};
			const renderIn = () => {
				if (!this.#hasInCounters()) {
					return '';
				}
				return main_core.Tag.render`
				<div data-id="${inId}" class="sn-spaces__popup-item --warning">
					<div class="sn-spaces__popup-item_counter">${inCounter}</div>
					<span class="">${main_core.Loc.getMessage('SN_SPACES_MENU_MEMBERS_RED_LABEL')}</span>
					<div
						class="ui-icon-set --chevron-right"
						style="--ui-icon-set__icon-size: 14px;"
					></div>
				</div>
			`;
			};
			const node = main_core.Tag.render`
			<div>
				${renderOut()}
				${renderIn()}
			</div>
		`;
			main_core.Event.bind(node.querySelector(`[data-id='${outId}']`), 'click', () => this.emit('showUsers', 'out'));
			main_core.Event.bind(node.querySelector(`[data-id='${inId}']`), 'click', () => this.emit('showUsers', 'in'));
			return node;
		}
		#renderOwner(member) {
			const crownIconSrc = '/bitrix/components/bitrix/socialnetwork.spaces.menu/' + 'templates/.default/images/sn-spaces__popup-icon_super-admin.svg';
			const uiClasses = member.photo ? '' : 'ui-icon ui-icon-common-user ui-icon-xs';
			return main_core.Tag.render`
			<div class="sn-spaces__popup-item_list-item --super-admin ${uiClasses}">
				${this.#renderAvatar(member.photo)}
				<img src="${crownIconSrc}" class="sn-spaces__popup-icon_svg" alt="crown">
			</div>
		`;
		}
		#renderModerator(member) {
			const crownIconSrc = '/bitrix/components/bitrix/socialnetwork.spaces.menu/' + 'templates/.default/images/sn-spaces__popup-icon_admin.svg';
			const uiClasses = member.photo ? '' : 'ui-icon ui-icon-common-user ui-icon-xs';
			return main_core.Tag.render`
			<div class="sn-spaces__popup-item_list-item --admin ${uiClasses}">
				${this.#renderAvatar(member.photo)}
				<img src="${crownIconSrc}" class="sn-spaces__popup-icon_svg" alt="crown">
			</div>
		`;
		}
		#renderUser(member) {
			const uiClasses = member.photo ? '' : 'ui-icon ui-icon-common-user ui-icon-xs';
			return main_core.Tag.render`
			<div class="sn-spaces__popup-item_list-item ${uiClasses}">
				${this.#renderAvatar(member.photo)}
			</div>
		`;
		}
		#renderAvatar(photo) {
			if (photo) {
				return main_core.Tag.render`
				<i
					class="sn-spaces__popup-item_list-item-img"
					style="background-image: url('${encodeURI(photo)}');"
				></i>
			`;
			}
			return main_core.Tag.render`<i></i>`;
		}
		#prepareList() {
			const members = {
				owner: null,
				moderators: [],
				users: []
			};
			this.#list.forEach(member => {
				if (member.isOwner) {
					members.owner = member;
				} else if (member.isModerator) {
					members.moderators.push(member);
				} else {
					members.users.push(member);
				}
			});
			return members;
		}
		#canInvite() {
			return this.#actions.canEdit || this.#actions.canInvite;
		}
		#hasCounters() {
			const outCounter = parseInt(this.#counters.workgroup_requests_out, 10);
			const inCounter = parseInt(this.#counters.workgroup_requests_in, 10);
			return outCounter > 0 || inCounter > 0;
		}
		#hasOutCounters() {
			return parseInt(this.#counters.workgroup_requests_out, 10) > 0;
		}
		#hasInCounters() {
			return parseInt(this.#counters.workgroup_requests_in, 10) > 0;
		}
	}

	class Pin extends main_core_events.EventEmitter {
		#pin;
		#disabled;
		#canUse;
		#node;
		constructor(params) {
			super();
			this.setEventNamespace('BX.Socialnetwork.Spaces.Settings.Pin');
			this.#pin = params.pin;
			this.#canUse = params.canUse === true;
			this.#disabled = false;
			this.#bindEvents();
		}
		render() {
			const pinId = 'spaces-settings-pin';
			const iconClass = this.#pin ? '--pin-2' : '--pin-1';
			const disabled = this.#canUse ? '' : '--disabled';
			this.#node = main_core.Tag.render`
			<div
				data-id="${pinId}"
				class="sn-spaces__popup-item --mini ${disabled}"
			>
				<div class="sn-spaces__popup-icon-round">
					<div
						class="ui-icon-set ${iconClass}"
						style="--ui-icon-set__icon-size: 22px;"
					></div>
				</div>
				<div class="sn-spaces__popup-icon-round-name">
					${this.#getLabel(this.#pin)}
				</div>
			</div>
		`;
			main_core.Event.bind(this.#node, 'click', this.#toggle.bind(this));
			return this.#node;
		}
		unDisable() {
			this.#disabled = false;
		}
		#toggle() {
			if (this.#disabled) {
				return;
			}
			this.#disabled = true;
			this.#pin = !this.#pin;
			this.emit('update', this.#pin);
			this.#changeIcon(this.#pin);
			this.#changeLabel(this.#pin);
		}
		#changeIcon(pin) {
			const iconNode = this.#node.querySelector('.ui-icon-set');
			if (pin) {
				main_core.Dom.removeClass(iconNode, '--pin-1');
				main_core.Dom.addClass(iconNode, '--pin-2');
			} else {
				main_core.Dom.removeClass(iconNode, '--pin-2');
				main_core.Dom.addClass(iconNode, '--pin-1');
			}
		}
		#changeLabel(pin) {
			const nameNode = this.#node.querySelector('.sn-spaces__popup-icon-round-name');
			nameNode.textContent = this.#getLabel(pin);
		}
		#getLabel(pin) {
			return pin ? main_core.Loc.getMessage('SN_SPACES_MENU_PIN_N') : main_core.Loc.getMessage('SN_SPACES_MENU_PIN_Y');
		}
		#bindEvents() {
			main_core_events.EventEmitter.subscribe('pinChanged', function (event) {
				this.#pin = event.data.isPinned;
				this.#changeLabel(this.#pin);
				this.#changeIcon(this.#pin);
			}.bind(this));
		}
	}

	class Roles extends main_core_events.EventEmitter {
		#canEdit;
		constructor(params) {
			super();
			this.setEventNamespace('BX.Socialnetwork.Spaces.Settings.Roles');
			this.#canEdit = params.canEdit === true;
		}
		render() {
			const rolesId = 'spaces-settings-roles';
			const disabled = this.#canEdit ? '' : '--disabled';
			const node = main_core.Tag.render`
			<div
				data-id="${rolesId}"
				class="sn-spaces__popup-item --mini ${disabled}"
			>
				<div class="sn-spaces__popup-icon-round">
					<div
						class="ui-icon-set --crown-1"
						style="--ui-icon-set__icon-size: 22px;"
					></div>
				</div>
				<div class="sn-spaces__popup-icon-round-name">
					${main_core.Loc.getMessage('SN_SPACES_MENU_ROLES')}
				</div>
			</div>
		`;
			main_core.Event.bind(node, 'click', () => {
				if (this.#canEdit) {
					this.emit('click');
				}
			});
			return node;
		}
	}

	class GroupSettings {
		#cache = new main_core.Cache.MemoryCache();
		#menu;
		#info;
		#groupData;
		#groupSettings;
		#layout = {
			members: null
		};
		constructor(params) {
			this.#setParams(params);
			this.#menu = this.#createMenu();
		}
		show() {
			this.#menu.show();
			this.#adjustPopup();
		}
		update(groupDataPromise) {
			// eslint-disable-next-line promise/catch-or-return
			groupDataPromise.then(groupData => {
				this.#groupData = groupData;
				this.#info.update(groupData);
			});
			this.#renderMembers(groupDataPromise);
		}
		#adjustPopup() {
			const popup = this.#menu.getPopup();
			const popupContainer = popup.getPopupContainer();
			const popupRect = popupContainer.getBoundingClientRect();
			if (Math.abs(popupRect.right - popup.bindElement.getBoundingClientRect().right) >= 2) {
				return;
			}
			const left = popupRect.left;
			const leftAdjusted = popupRect.right + 20 - popupRect.width;
			const angleContainer = popup.angle.element;
			main_core.Dom.style(popupContainer, 'left', `${leftAdjusted}px`);
			main_core.Dom.style(angleContainer, 'left', `${parseInt(main_core.Dom.style(angleContainer, 'left'), 10) - (leftAdjusted - left)}px`);
		}
		#setParams(params) {
			this.#cache.set('params', params);
		}
		#getParam(param) {
			return this.#cache.get('params')[param];
		}
		#createMenu() {
			const groupDataPromise = socialnetwork_controller.Controller.getGroupData(this.#getParam('groupId'), ['AVATAR', 'ACTIONS', 'NUMBER_OF_MEMBERS', 'LIST_OF_MEMBERS', 'GROUP_MEMBERS_LIST', 'PRIVACY_TYPE', 'PIN', 'USER_DATA', 'COUNTERS', 'DESCRIPTION', 'EFFICIENCY', 'SUBJECT_DATA', 'DATE_CREATE']);
			// eslint-disable-next-line promise/catch-or-return
			groupDataPromise.then(groupData => {
				this.#groupData = groupData;
			});
			return new ui_popupcomponentsmaker.PopupComponentsMaker({
				id: 'spaces-settings-menu',
				target: this.#getParam('bindElement'),
				content: [{
					html: [{
						html: this.#renderInfo(groupDataPromise),
						backgroundColor: '#fafafa'
					}]
				}, {
					html: [{
						html: this.#renderChat(),
						withoutBackground: true
					}]
				}, {
					html: [{
						html: this.#renderMembers(groupDataPromise),
						withoutBackground: true
					}]
				}, {
					html: [{
						html: this.#renderFollow(groupDataPromise),
						backgroundColor: '#fafafa'
					}, {
						html: this.#renderPin(groupDataPromise),
						backgroundColor: '#fafafa'
					}, {
						html: this.#renderRoles(groupDataPromise),
						backgroundColor: '#fafafa'
					}]
				}]
			});
		}
		#renderInfo(groupDataPromise) {
			return new Promise(resolve => {
				// eslint-disable-next-line promise/catch-or-return
				groupDataPromise.then(groupData => {
					this.#info = new Info({
						groupId: groupData.id,
						title: groupData.name,
						logo: this.#getParam('logo'),
						privacyCode: groupData.privacyCode,
						actions: groupData.actions
					});
					this.#info.subscribe('setAutoHide', baseEvent => {
						this.#menu.getPopup().setAutoHide(baseEvent.getData());
					});
					this.#info.subscribe('more', this.#openSettingsSlider.bind(this));
					resolve(this.#info.render());
				});
			});
		}
		#renderChat() {
			return new Promise(resolve => {
				const chat = new ChatAction({
					canUse: this.#getParam('isMember')
				});
				chat.subscribe('videoCall', () => {
					this.#menu.close();
					this.#getParam('chat').startVideoCall(this.#getParam('bindElement'));
				});
				chat.subscribe('openChat', () => {
					this.#menu.close();
					this.#getParam('chat').openChat();
				});
				chat.subscribe('createChat', () => {
					this.#menu.close();
					this.#getParam('chat').createChat(this.#getParam('bindElement'));
				});
				resolve({
					node: chat.render(),
					options: {
						disabled: !this.#getParam('isMember')
					}
				});
			});
		}
		#renderMembers(groupDataPromise) {
			return new Promise(resolve => {
				// eslint-disable-next-line promise/catch-or-return
				groupDataPromise.then(groupData => {
					const members = new Members({
						amount: groupData.numberOfMembers,
						list: groupData.listOfMembers,
						counters: groupData.counters,
						actions: groupData.actions
					});
					members.subscribe('showUsers', baseEvent => {
						this.#menu.close();
						socialnetwork_controller.Controller.openGroupUsers(baseEvent.getData());
					});
					members.subscribe('invite', () => {
						this.#menu.close();
						socialnetwork_controller.Controller.openGroupInvite();
					});
					const layoutMembers = members.render();
					if (this.#layout.members) {
						this.#layout.members.replaceWith(layoutMembers);
					}
					this.#layout.members = layoutMembers;
					resolve(this.#layout.members);
				});
			});
		}
		#renderFollow(groupDataPromise) {
			return new Promise(resolve => {
				// eslint-disable-next-line promise/catch-or-return
				groupDataPromise.then(groupData => {
					const follow = new Follow({
						follow: groupData.isSubscribed,
						canUse: this.#getParam('isMember')
					});
					follow.subscribe('update', baseEvent => {
						this.#changeSubscribe(this.#groupData.id, baseEvent.getData(), follow);
					});
					resolve({
						node: follow.render(),
						options: {
							disabled: !this.#getParam('isMember')
						}
					});
				});
			});
		}
		#renderPin(groupDataPromise) {
			return new Promise(resolve => {
				// eslint-disable-next-line promise/catch-or-return
				groupDataPromise.then(groupData => {
					const pin = new Pin({
						pin: groupData.isPin,
						canUse: this.#getParam('isMember')
					});
					pin.subscribe('update', baseEvent => {
						this.#changePin(this.#groupData.id, baseEvent.getData(), pin);
					});
					resolve({
						node: pin.render(),
						options: {
							disabled: !this.#getParam('isMember')
						}
					});
				});
			});
		}
		#renderRoles(groupDataPromise) {
			return new Promise(resolve => {
				// eslint-disable-next-line promise/catch-or-return
				groupDataPromise.then(groupData => {
					const roles = new Roles({
						canEdit: groupData.actions.canEditFeatures
					});
					roles.subscribe('click', () => {
						this.#menu.close();
						socialnetwork_controller.Controller.openGroupFeatures();
					});
					resolve({
						node: roles.render(),
						options: {
							disabled: !groupData.actions.canEditFeatures
						}
					});
				});
			});
		}
		#changeSubscribe(groupId, isSubscribed, follow) {
			socialnetwork_controller.Controller.setSubscription(groupId, isSubscribed).then(() => {
				follow?.unDisable();
			}).catch(error => {
				follow?.unDisable();
				this.#consoleError('changeSubscribe', error);
			});
		}
		#changePin(groupId, isPinned, pin) {
			socialnetwork_controller.Controller.changePin(groupId, isPinned).then(() => {
				pin?.unDisable();
			}).catch(error => {
				pin?.unDisable();
				this.#consoleError('changePin', error);
			});
		}
		async #openSettingsSlider() {
			(await this.#getGroupSettings()).openInSlider();
			this.#menu.close();
		}
		async #getGroupSettings() {
			this.#groupSettings ??= await this.#createGroupSettings();
			return this.#groupSettings;
		}
		async #createGroupSettings() {
			const {
				GroupSettings
			} = await top.BX.Runtime.loadExtension('socialnetwork.group-settings');
			return new GroupSettings({
				groupData: this.#groupData,
				logo: this.#getParam('logo')
			});
		}
		#consoleError(action, error) {
			// eslint-disable-next-line no-console
			console.error(`GroupSettings: ${action} error`, error);
		}
	}

	class UserSettings {
		#cache = new main_core.Cache.MemoryCache();
		#menu;
		constructor(params) {
			this.#setParams(params);
		}
		show() {}
		#setParams(params) {
			this.#cache.set('params', params);
		}
		#getParam(param) {
			return this.#cache.get('params')[param];
		}
	}

	class Settings {
		#cache = new main_core.Cache.MemoryCache();
		#settings;
		constructor(params) {
			this.#setParams(params);
		}
		show() {
			if (!this.#settings) {
				if (this.#getParam('type') === 'user') {
					this.#settings = new UserSettings({
						bindElement: this.#getParam('bindElement'),
						userId: this.#getParam('entityId')
					});
				} else {
					this.#settings = new GroupSettings({
						bindElement: this.#getParam('bindElement'),
						availableFeatures: this.#getParam('availableFeatures'),
						isMember: this.#getParam('isMember'),
						groupId: this.#getParam('entityId'),
						logo: this.#getParam('logo'),
						chat: this.#getParam('chat')
					});
				}
			}
			this.#settings.show();
		}
		update(groupDataPromise) {
			this.#settings?.update(groupDataPromise);
		}
		#setParams(params) {
			this.#cache.set('params', params);
		}
		#getParam(param) {
			return this.#cache.get('params')[param];
		}
	}

	class VideoCall extends main_core_events.EventEmitter {
		#menu;
		constructor(params) {
			super();
			this.setEventNamespace('BX.Socialnetwork.Spaces.VideoCall');
			this.#menu = this.#createMenu(params.bindElement);
		}
		show() {
			this.#menu.toggle();
		}
		#createMenu(bindElement) {
			const menu = new main_popup.Menu({
				id: 'spaces-video-call-menu',
				bindElement,
				closeByEsc: true,
				angle: {
					position: 'top',
					offset: 31
				}
			});
			menu.addMenuItem({
				dataset: {
					id: 'spaces-menu-video-call-hd'
				},
				text: main_core.Loc.getMessage('SN_SPACES_MENU_VIDEO_CALL_HD'),
				className: 'sn-spaces-menu-video-call-hd-icon',
				onclick: () => {
					this.emit('hd');
					menu.close();
				}
			});
			menu.addMenuItem({
				delimiter: true
			});
			menu.addMenuItem({
				dataset: {
					id: 'spaces-menu-video-call-chat'
				},
				text: main_core.Loc.getMessage('SN_SPACES_MENU_VIDEO_CALL_CHAT'),
				className: 'sn-spaces-menu-video-call-chat-icon',
				onclick: () => {
					this.emit('chat');
					menu.close();
				}
			});
			menu.addMenuItem({
				dataset: {
					id: 'spaces-menu-create-chat'
				},
				text: main_core.Loc.getMessage('SN_SPACES_MENU_CREATE_CHAT'),
				className: 'sn-spaces-menu-create-chat-icon',
				onclick: () => {
					this.emit('createChat');
					menu.close();
				}
			});
			return menu;
		}
	}

	class Menu {
		#cache = new main_core.Cache.MemoryCache();
		#videoCall;
		#scrumMeetings;
		#scrumMethodology;
		#invite;
		#layout;
		#logo;
		#settings;
		#pathToDiscussions;
		#chat;
		#discussionAhaMomentShown = false;
		#groupInvitedList = [];
		constructor(params) {
			this.#layout = {};

			// eslint-disable-next-line no-param-reassign
			params.entityId = main_core.Type.isUndefined(params.entityId) ? 0 : parseInt(params.entityId, 10);
			this.#setParams(params);
			this.#initServices(params);
			this.#subscribeToPull();
		}
		renderLogoTo(container) {
			if (!main_core.Type.isDomNode(container)) {
				throw new Error('BX.Socialnetwork.Spaces.Menu: HTMLElement for space not found');
			}
			this.#layout.avatar = container;
			this.#renderSpaceAvatar();
		}
		renderUserLogoTo(container) {
			if (!main_core.Type.isDomNode(container)) {
				throw new Error('BX.Socialnetwork.Spaces.Menu: HTMLElement for space not found');
			}
			main_core.Dom.addClass(container, ['sonet-common-workgroup-avatar', '--common-space']);
			main_core.Dom.append(main_core.Tag.render`<i></i>`, container);
		}
		renderToolbarTo(container) {
			if (this.#getParam('isMember')) {
				main_core.Dom.append(this.#renderVideoCall(), container);
			}
			if (this.#getParam('canInvite')) {
				main_core.Dom.append(this.#renderInvite(), container);
			}
			main_core.Dom.append(this.#renderSettings(), container);
		}
		renderScrumToolbarTo(container) {
			const availableFeatures = this.#getParam('availableFeatures');
			if (this.#getParam('isMember') && availableFeatures.tasks && availableFeatures.calendar) {
				main_core.Dom.append(this.#renderScrumVideoCall(), container);
			}
			if (availableFeatures.tasks) {
				main_core.Dom.append(this.#renderScrumElements(), container);
			}
			if (this.#getParam('canInvite')) {
				main_core.Dom.append(this.#renderInvite(), container);
			}
			main_core.Dom.append(this.#renderSettings(), container);
		}
		renderUserToolbarTo(container) {
			main_core.Dom.append(this.#renderUserVideoCall(), container);
			main_core.Dom.append(this.#renderUserSettings(), container);
		}
		#subscribeToPull() {
			const pullRequests = new PullRequests(this.#getParam('entityId'), this.#getParam('currentUserId'));
			pullRequests.subscribe('update', this.#update.bind(this));
			pullRequests.subscribe('updateCounters', this.#updateCounters.bind(this));
			pullRequests.subscribe('updateMenuItem', this.#updateMenuItem.bind(this));
			pull_client.PULL.subscribe(pullRequests);
		}
		#update() {
			const groupDataPromise = socialnetwork_controller.Controller.getGroupData(this.#getParam('entityId'), ['AVATAR', 'ACTIONS', 'NUMBER_OF_MEMBERS', 'LIST_OF_MEMBERS', 'GROUP_MEMBERS_LIST', 'PRIVACY_TYPE', 'PIN', 'USER_DATA', 'COUNTERS', 'DESCRIPTION', 'EFFICIENCY', 'SUBJECT_DATA', 'DATE_CREATE']);
			this.#settings?.update(groupDataPromise);
			this.#getInvite().update(groupDataPromise);
			this.#chat.update(groupDataPromise);

			// eslint-disable-next-line promise/catch-or-return
			groupDataPromise.then(groupData => {
				const {
					avatar
				} = groupData;
				if (avatar) {
					this.#setAvatar(avatar);
				}
			});
		}
		#updateCounters(baseEvent) {
			const data = baseEvent.getData();
			if (main_core.Type.isUndefined(data.space)) {
				return;
			}
			const userId = data.userId;
			const spaceId = parseInt(data.space.id, 10);
			const tasksTotal = data.space.metrics.countersTasksTotal;
			const calendarTotal = data.space.metrics.countersCalendarTotal;
			const discussionsTotal = data.space.metrics.countersLiveFeedTotal;
			const menu = spaceId === 0 ? BX.Main.interfaceButtonsManager.getById(`spaces_user_menu_${userId}`) : BX.Main.interfaceButtonsManager.getById(`spaces_group_menu_${spaceId}`);
			if (menu) {
				const btn = `spaces_top_menu_${userId}_${spaceId}`;
				const tasksBtn = `${btn}_tasks`;
				const calendarBtn = `${btn}_calendar`;
				const discussionBtn = `${btn}_discussions`;
				menu.updateCounter(tasksBtn, tasksTotal);
				menu.updateCounter(calendarBtn, calendarTotal);
				menu.updateCounter(discussionBtn, discussionsTotal);
			}
		}
		#updateMenuItem(baseEvent) {
			const data = baseEvent.getData();
			if (main_core.Type.isUndefined(data.FEATURE)) {
				return;
			}
			const feature = data.FEATURE;
			const spaceId = parseInt(data.GROUP_ID, 10);
			if (!spaceId) {
				return;
			}
			const featureName = feature.featureName;
			const featureId = `spaces_group_menu_${spaceId}_${featureName}`;
			const menu = BX.Main.interfaceButtonsManager.getById(`spaces_group_menu_${spaceId}`);
			const menuItem = menu.getItemById(featureId);
			if (data.ACTION === 'add') {
				const itemMenuData = this.#prepareData(baseEvent);
				menu.addMenuItem(itemMenuData);
			}
			if (data.ACTION === 'delete') {
				const activeItem = menu.getActive();
				if (activeItem.DATA_ID === featureName) {
					const uri = new main_core.Uri(this.#pathToDiscussions);
					top.BX.Socialnetwork.Spaces.space.reloadPageContent(uri.toString());
				}
				menu.deleteMenuItem(menuItem);
			}
			if (data.ACTION === 'change') {
				const featureText = feature.customName ?? feature.name;
				menu.updateMenuItemText(menuItem, featureText);
			}
		}
		#prepareData(baseEvent) {
			const data = baseEvent.getData();
			if (main_core.Type.isUndefined(data.FEATURE)) {
				return;
			}
			const feature = data.FEATURE;
			const spaceId = parseInt(data.GROUP_ID, 10);
			const featureName = feature.featureName;
			const featureId = `spaces_group_menu_${spaceId}_${featureName}`;
			let name = feature.name;
			if (feature.customName) {
				name = feature.customName.length > 0 ? feature.customName : feature.name;
			}
			return {
				counterId: featureId,
				dataId: featureName,
				id: featureId,
				onClick: `top.BX.Socialnetwork.Spaces.space.reloadPageContent("/spaces/group/${spaceId}/${featureName}/");`,
				text: name,
				url: ''
			};
		}
		#setAvatar(avatar) {
			this.#logo = {
				id: avatar,
				type: 'image'
			};
			this.#renderSpaceAvatar();
		}
		#setParams(params) {
			this.#cache.set('params', params);
			if (params.groupMembersList) {
				this.#groupInvitedList = params.groupMembersList.filter(user => user.invited).map(user => parseInt(user.id, 10));
			}
			this.#logo = params.logo;
			this.#pathToDiscussions = params.pathToDiscussions;
		}
		#initServices(params) {
			this.#chat = new Chat({
				entityType: this.#getParam('type'),
				entityId: this.#getParam('entityId'),
				groupMembersList: this.#getParam('groupMembersList')
			});
		}
		#getParam(param) {
			return this.#cache.get('params')[param];
		}
		#renderSpaceAvatar() {
			const logo = new socialnetwork_logo.Logo(this.#logo);
			const avatarNode = main_core.Tag.render`
			<div class="sn-spaces__space-logo ${logo.getClass() ?? ''}">
				${logo.render()}
			</div>
		`;
			this.#layout.avatar.replaceWith(avatarNode);
			this.#layout.avatar = avatarNode;
			return this.#layout.avatar;
		}
		#renderVideoCall() {
			const {
				node,
				chevronDown
			} = main_core.Tag.render`
			<div
				ref="node"
				data-id="spaces-video-call-menu"
				class="sn-spaces__menu-toolbar_btn"
			>
				<div class="ui-icon-set --video-1"></div>
				<div
					ref="chevronDown"
					class="ui-icon-set --chevron-down"
					style="--ui-icon-set__icon-size: 14px;"
				></div>
			</div>
		`;
			main_core.Event.bind(node, 'click', this.#videoCallClick.bind(this, chevronDown));
			return node;
		}
		#renderScrumVideoCall() {
			const node = main_core.Tag.render`
			<div data-id="spaces-scrum-video-call-menu" class="sn-spaces__menu-toolbar_btn">
				<div class="ui-icon-set --video-1"></div>
				<div class="ui-icon-set --chevron-down" style="--ui-icon-set__icon-size: 14px;"></div>
			</div>
		`;
			main_core.Event.bind(node, 'click', this.#scrumVideoCallClick.bind(this));
			return node;
		}
		#renderScrumElements() {
			const node = main_core.Tag.render`
			<div data-id="spaces-scrum-elements-menu" class="sn-spaces__menu-toolbar_btn">
				<div class="ui-icon-set --elements"></div>
			</div>
		`;
			main_core.Event.bind(node, 'click', this.#scrumElementsClick.bind(this));
			return node;
		}
		#renderUserVideoCall() {
			const node = main_core.Tag.render`
			<div data-id="spaces-video-call-menu" class="sn-spaces__menu-toolbar_btn">
				<div class="ui-icon-set --video-1"></div>
				<div class="ui-icon-set --chevron-down" style="--ui-icon-set__icon-size: 14px;"></div>
			</div>
		`;
			main_core.Event.bind(node, 'click', this.#userVideoCallClick.bind(this));
			return node;
		}
		#renderInvite() {
			if (!this.#layout.inviteNode) {
				this.#layout.inviteNode = main_core.Tag.render`
				<div data-id="spaces-invite-menu" class="sn-spaces__menu-toolbar_btn">
					<div class="ui-icon-set --person-plus"></div>
				</div>
			`;
				main_core.Event.bind(this.#layout.inviteNode, 'click', this.#inviteClick.bind(this));
				if (this.#getParam('isNew')) {
					setTimeout(() => this.#showSpotlight(this.#layout.inviteNode), 500);
				}
			}
			return this.#layout.inviteNode;
		}
		#renderSettings() {
			const node = main_core.Tag.render`
			<div data-id="spaces-settings-menu" class="sn-spaces__menu-toolbar_btn">
				<div class="ui-icon-set --more"></div>
			</div>
		`;
			main_core.Event.bind(node, 'click', this.#settingsClick.bind(this));
			return node;
		}
		#renderUserSettings() {
			const node = main_core.Tag.render`
			<div data-id="spaces-settings-menu" class="sn-spaces__menu-toolbar_btn">
				<div class="ui-icon-set --more"></div>
			</div>
		`;
			main_core.Event.bind(node, 'click', this.#userSettingsClick.bind(this));
			return node;
		}
		#videoCallClick(bindElement) {
			if (!this.#videoCall) {
				this.#videoCall = new VideoCall({
					bindElement: bindElement
				});
				this.#videoCall.subscribe('hd', () => {
					this.#chat.startVideoCall(bindElement);
				});
				this.#videoCall.subscribe('chat', () => {
					this.#chat.openChat();
				});
				this.#videoCall.subscribe('createChat', () => {
					this.#chat.createChat(bindElement);
				});
			}
			this.#videoCall.show();
		}
		#scrumVideoCallClick(event) {
			if (!this.#scrumMeetings) {
				this.#scrumMeetings = new tasks_scrum_meetings.Meetings({
					groupId: this.#getParam('entityId')
				});
			}
			this.#scrumMeetings.showMenu(event.target);
		}
		#scrumElementsClick(event) {
			if (!this.#scrumMethodology) {
				this.#scrumMethodology = new tasks_scrum_methodology.Methodology({
					groupId: this.#getParam('entityId'),
					teamSpeedPath: this.#getParam('pathToScrumTeamSpeed'),
					burnDownPath: this.#getParam('pathToScrumBurnDown'),
					pathToTask: this.#getParam('pathToGroupTasksTask')
				});
			}
			this.#scrumMethodology.showMenu(event.target);
		}
		#userVideoCallClick(event) {}
		#inviteClick() {
			const invite = this.#getInvite();
			if (invite.isShown()) {
				invite.close();
			} else {
				invite.show();
			}
		}
		#getInvite() {
			if (!this.#invite) {
				this.#invite = new Invite({
					node: this.#layout.inviteNode,
					groupMembersList: this.#getParam('groupMembersList')
				});
				this.#invite.subscribe('onClose', this.#onInviteClose.bind(this));
				this.#invite.subscribe('usersSelected', this.#onUsersSelected.bind(this));
			}
			return this.#invite;
		}
		#onUsersSelected(event) {
			const users = event.data;
			this.#inviteUsers(users);
		}
		#onInviteClose() {
			if (this.#getParam('isNew') && !this.#discussionAhaMomentShown) {
				const startDiscussionButton = document.querySelector('[data-id=spaces-discussions-add-main-btn]');
				if (!startDiscussionButton) {
					return;
				}
				this.#showSpotlight(startDiscussionButton, {
					title: main_core.Loc.getMessage('SN_SPACES_DISCUSSION_AHA_MOMENT_TITLE'),
					text: main_core.Loc.getMessage('SN_SPACES_DISCUSSION_AHA_MOMENT_TEXT')
				});
				this.#discussionAhaMomentShown = true;
			}
		}
		#showSpotlight(node, ahaMoment = null) {
			// eslint-disable-next-line promise/catch-or-return
			main_core.Runtime.loadExtension(['spotlight', 'ui.tour']).then(() => {
				const spotlight = new BX.SpotLight({
					targetElement: node,
					targetVertex: 'middle-center'
				});
				main_core.Dom.addClass(node, '--active');
				spotlight.bindEvents({
					onTargetEnter: () => {
						main_core.Dom.removeClass(node, '--active');
						spotlight.close();
					}
				});
				spotlight.setColor('#2fc6f6');
				spotlight.show();
				if (ahaMoment) {
					this.#showAhaMoment(node, {
						title: ahaMoment.title,
						text: ahaMoment.text,
						spotlight
					});
				}
			});
		}
		async #showAhaMoment(node, params) {
			const {
				Guide
			} = await main_core.Runtime.loadExtension('ui.tour');
			const guide = new Guide({
				simpleMode: true,
				onEvents: true,
				steps: [{
					target: node,
					title: params.title,
					text: params.text,
					position: 'bottom',
					condition: {
						top: true,
						bottom: false,
						color: 'primary'
					}
				}]
			});
			guide.showNextStep();
			const guidePopup = guide.getPopup();
			guidePopup.setWidth(380);
			guidePopup.getContentContainer().style.paddingRight = getComputedStyle(guidePopup.closeIcon)['width'];
			guidePopup.setAngle({
				offset: node.offsetWidth / 2 - 5
			});
			guidePopup.subscribe('onClose', () => params.spotlight.close());
			guidePopup.subscribe('onDestroy', () => params.spotlight.close());
			guidePopup.setAutoHide(true);
		}
		#inviteUsers(users) {
			const invited = users.filter(userId => !this.#groupInvitedList.includes(userId));
			const removed = this.#groupInvitedList.filter(userId => !users.includes(userId));
			this.#groupInvitedList = users;

			// eslint-disable-next-line promise/catch-or-return
			socialnetwork_controller.Controller.inviteUsers(this.#getParam('entityId'), users).then(() => {
				BX.UI.Notification.Center.notify({
					content: this.#getInvitationMessage(invited, removed)
				});
			}, error => console.log(error));
		}
		#getInvitationMessage(invited, removed) {
			const hasInvited = invited.length > 0;
			const hasRemoved = removed.length > 0;
			if (hasInvited && !hasRemoved) {
				return main_core.Loc.getMessage('SN_SPACES_INVITATIONS_SENT');
			}
			if (!hasInvited && hasRemoved) {
				return main_core.Loc.getMessage('SN_SPACES_INVITATIONS_REMOVED');
			}
			if (hasInvited && hasRemoved) {
				return main_core.Loc.getMessage('SN_SPACES_INVITATIONS_CHANGED');
			}
			return main_core.Loc.getMessage('SN_SPACES_INVITATIONS_SENT');
		}
		#settingsClick(event) {
			if (!this.#settings) {
				this.#settings = new Settings({
					bindElement: event.target,
					availableFeatures: this.#getParam('availableFeatures'),
					isMember: this.#getParam('isMember'),
					type: this.#getParam('type'),
					entityId: this.#getParam('entityId'),
					logo: this.#logo,
					chat: this.#chat
				});
			}
			this.#settings.show();
		}
		#userSettingsClick(event) {}
	}

	exports.Menu = Menu;

})(this.BX.Socialnetwork.Spaces = this.BX.Socialnetwork.Spaces || {}, BX, BX.Event, BX, BX.Tasks.Scrum, BX.Tasks.Scrum, BX.Messenger.v2.Lib, BX.UI.EntitySelector, BX.UI, BX.Socialnetwork, BX.Socialnetwork, BX.UI, BX.Socialnetwork, BX.Main);
//# sourceMappingURL=script.js.map
