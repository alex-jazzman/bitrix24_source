/* eslint-disable */
this.BX = this.BX || {};
this.BX.OpenLines = this.BX.OpenLines || {};
this.BX.OpenLines.v2 = this.BX.OpenLines.v2 || {};
this.BX.OpenLines.v2.Component = this.BX.OpenLines.v2.Component || {};
(function (exports, imopenlines_v2_css_tokens, im_v2_lib_logger, im_public, imopenlines_v2_provider_service, im_v2_application_core, im_v2_component_content_elements, im_v2_component_dialog_chat, im_v2_lib_menu, im_v2_lib_sidebar, imopenlines_v2_const, imopenlines_v2_lib_queue, main_core, ui_iconSet_api_core, im_v2_const, im_v2_lib_notifier, imopenlines_v2_lib_utils, imopenlines_v2_lib_quickReply, ui_notification, ui_dialogs_messagebox, ui_iconSet_api_vue, im_v2_component_elements_popup, ui_entitySelector, ui_vue3_components_button, im_v2_component_search, im_v2_component_elements_searchItemLayout, im_v2_component_elements_button, im_v2_component_sidebar, ui_system_menu, im_v2_lib_layout, im_v2_component_textarea, imopenlines_v2_lib_toolbarButtons, im_v2_component_elements_loader, ui_system_input_vue, im_v2_lib_utils, ui_vue3_directives_hint, imopenlines_v2_lib_quickCommand, im_v2_component_elements_scrollWithGradient, main_popup, ui_system_chip_vue, im_v2_lib_directives, main_core_events, im_v2_lib_theme) {
	'use strict';

	const isLinesMessageContext = context => {
		const chat = im_v2_application_core.Core.getStore().getters['chats/get'](context.dialogId, true);
		return chat?.type === im_v2_const.ChatType.lines;
	};
	const MenuSectionCode$1 = {
		first: 'first',
		second: 'second'};
	const NestedMenuSectionCode = {
		first: 'first',
		second: 'second'
	};
	class OpenLinesMessageMenu extends im_v2_lib_menu.MessageMenu {
		getMenuItems() {
			const firstGroupItems = [this.getReplyItem(), this.getCopyItem(), this.getCopyFileItem(), this.getCopyImageLinkItem(), this.getForwardItem(), this.getDownloadFileItem(), this.getEditItem(), this.isRealMessage() ? this.getCreateTaskItem() : null, this.isRealMessage() ? this.getCreateMeetingItem() : null, this.getStartSessionItem(), this.getMultiDialogItem(), this.getMoreItem()];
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
		getMoreItem() {
			if (this.isDeletedMessage() || !this.isRealMessage()) {
				return null;
			}
			const nestedActions = [this.getMarkItem(), this.getFavoriteItem(), ...this.getPinItems(), this.getSaveAsQuickReplyItem()];
			const items = [...this.groupItems(nestedActions, NestedMenuSectionCode.first), ...this.groupItems(this.getMarketItems(), NestedMenuSectionCode.second)];
			if (items.length === 0) {
				return null;
			}
			return {
				title: main_core.Loc.getMessage('IM_DIALOG_CHAT_MENU_MORE'),
				dataset: {
					testid: 'openlines-message-menu-more-item'
				},
				subMenu: {
					items,
					sections: this.getNestedMenuGroups()
				}
			};
		}
		getSaveAsQuickReplyItem() {
			if (this.isDeletedMessage() || this.context.text.trim().length === 0) {
				return null;
			}
			return {
				icon: ui_iconSet_api_core.Outline.STRESS,
				title: main_core.Loc.getMessage('IMOL_DIALOG_CHAT_MENU_SAVE_QUICK_REPLY'),
				dataset: {
					testid: 'openlines-message-menu-quick-reply-item'
				},
				onClick: () => {
					void imopenlines_v2_lib_quickReply.QuickReplyManager.getInstance().saveFromMessage(this.context.dialogId, this.context.id).then(id => {
						if (!id) {
							return;
						}
						void im_v2_application_core.Core.getStore().dispatch('openLines/quickReply/update', {
							id,
							text: this.context.text,
							name: this.context.text,
							canEdit: true
						});
						BX.UI.Notification.Center.notify({
							content: main_core.Loc.getMessage('IMOL_DIALOG_CHAT_MENU_SAVE_QUICK_REPLY_SUCCESS')
						});
					});
				}
			};
		}
		getCopyImageLinkItem() {
			const links = this.#getImageLinksToSend();
			if (links.length === 0) {
				return null;
			}
			return {
				dataset: {
					testid: 'imopenlines-message-menu-copy-image-link'
				},
				icon: ui_iconSet_api_core.Outline.LINK,
				title: main_core.Loc.getMessage('IMOL_DIALOG_CHAT_MENU_COPY_IMAGE_LINK'),
				onClick: () => {
					if (BX.clipboard?.copy(links.join('\n'))) {
						im_v2_lib_notifier.Notifier.message.onCopyLinkComplete();
					}
				}
			};
		}

		// Images of the network channel live only in the attach: there is no file on the disk to copy.
		#getImageLinksToSend() {
			if (this.isDeletedMessage() || !this.#isNetworkConnector(this.context.dialogId)) {
				return [];
			}
			const attachList = this.context.attach ?? [];
			return attachList.flatMap(config => config.blocks ?? []).flatMap(block => block[im_v2_const.AttachType.Image] ?? []).map(image => imopenlines_v2_lib_utils.buildSendableImageLink(image.link, image.name)).filter(link => main_core.Type.isStringFilled(link));
		}
		getStartSessionItem() {
			if (!this.#canShowStartSessionMenu()) {
				return null;
			}
			return {
				icon: ui_iconSet_api_core.Outline.CLOSE_CHAT,
				title: main_core.Loc.getMessage('IMOL_DIALOG_CHAT_MENU_START_SESSION'),
				onClick: () => {
					const messageService = new imopenlines_v2_provider_service.MessageService();
					void messageService.startSession(this.context.dialogId, this.context.id);
				}
			};
		}
		getMultiDialogItem() {
			const dialogId = this.context.dialogId;
			if (!this.#canShowMultiDialogMenu(dialogId)) {
				return null;
			}
			return {
				icon: ui_iconSet_api_core.Outline.MESSAGES_MULTI,
				title: main_core.Loc.getMessage('IMOL_DIALOG_CHAT_MENU_MULTI_DIALOG'),
				dataset: {
					testid: 'openlines-message-menu-multi-dialog-item'
				},
				onClick: () => {
					const messageService = new imopenlines_v2_provider_service.MessageService();
					void messageService.addSession(this.context.dialogId, this.context.id);
				}
			};
		}
		#isMultiDialog(dialogId) {
			const currentSession = im_v2_application_core.Core.getStore().getters['openLines/currentSession/getByDialogId'](dialogId);
			return Boolean(currentSession?.multidialog);
		}
		#isNetworkConnector(dialogId) {
			const currentConnector = im_v2_application_core.Core.getStore().getters['openLines/connector/getByDialogId'](dialogId);
			return currentConnector?.connectorId === imopenlines_v2_const.Connector.network;
		}
		#isMessageFromClient() {
			const author = im_v2_application_core.Core.getStore().getters['users/get'](this.context.authorId);
			return author?.type === im_v2_const.UserType.extranet;
		}
		#canShowMultiDialogMenu(dialogId) {
			return !this.isDeletedMessage() && this.#isMultiDialog(dialogId) && this.#isNetworkConnector(dialogId) && this.#isMessageFromClient();
		}
		#isCurrentUserExternal() {
			const currentUserId = this.getCurrentUserId();
			if (im_v2_application_core.Core.getStore().getters['users/isGuest'](currentUserId)) {
				return true;
			}
			const currentUser = im_v2_application_core.Core.getStore().getters['users/get'](currentUserId);
			return currentUser?.type === im_v2_const.UserType.extranet;
		}
		#isSystemMessage() {
			return this.context.authorId === 0;
		}
		#canShowStartSessionMenu() {
			return !this.isDeletedMessage() && this.isRealMessage() && !this.#isSystemMessage() && this.#isMessageFromClient() && !this.#isCurrentUserExternal();
		}
	}

	// both confirmations answer with the same word, exactly as the legacy chat did
	const CONFIRM_OK_CODE = 'IMOL_CONTENT_CLOSE_CONFIRM_OK';
	const ConfirmType = {
		finish: {
			textCode: 'IMOL_CONTENT_CLOSE_CONFIRM_FINISH_TEXT'
		},
		spam: {
			textCode: 'IMOL_CONTENT_CLOSE_CONFIRM_SPAM_TEXT'
		}
	};

	/**
	 * The single place that decides whether a closing action needs the operator to confirm it.
	 * Asking happens before the finish service is called: the service optimistically drops
	 * the dialog from the local state and from the recent list.
	 *
	 * Resolves to `true` when the action has been performed and to `false` when the operator
	 * cancelled it. A transport error is rethrown, so showing it stays with the caller.
	 */
	class SessionCloseGuard {
		#finishService = new imopenlines_v2_provider_service.SessionFinishService();
		finishChat(dialogId, initiator = null) {
			return this.#run(dialogId, ConfirmType.finish, () => this.#finishService.finishChat(dialogId), initiator);
		}
		markSpamChat(dialogId, initiator = null) {
			return this.#run(dialogId, ConfirmType.spam, () => this.#finishService.markSpamChat(dialogId), initiator);
		}
		async #run(dialogId, type, closeChat, initiator) {
			if (this.#needsCloseConfirm(dialogId)) {
				const isConfirmed = await this.#ask(type, initiator);
				if (!isConfirmed) {
					return false;
				}
			}
			await closeChat();
			return true;
		}
		#needsCloseConfirm(dialogId) {
			const lineId = imopenlines_v2_lib_utils.resolveLineId(dialogId);
			return im_v2_application_core.Core.getStore().getters['openLines/lineSettings/needsCloseConfirm'](lineId);
		}
		#ask(type, initiator) {
			const question = main_core.Loc.getMessage(type.textCode);
			return new Promise(resolve => {
				let isConfirmed = false;
				const confirmBox = ui_dialogs_messagebox.MessageBox.create({
					message: question,
					modal: true,
					buttons: ui_dialogs_messagebox.MessageBoxButtons.OK_CANCEL,
					okCaption: main_core.Loc.getMessage(CONFIRM_OK_CODE),
					popupOptions: {
						className: 'ui-message-box bx-imol-close-confirm-popup',
						// the confirmation has no visible title, so the question itself names the dialog
						ariaLabel: question,
						closeByEsc: true,
						// an initiator that does not survive until the popup opens (a menu item) has to be
						// named explicitly, otherwise there is nothing to return the focus to
						focusTrap: initiator ? {
							restoreFocus: initiator
						} : true,
						// every way out of the popup goes through onClose, so the answer resolves exactly once
						events: {
							onClose: () => resolve(isConfirmed)
						}
					},
					onOk: messageBox => {
						isConfirmed = true;
						messageBox.close();
					},
					onCancel: messageBox => {
						messageBox.close();
					}
				});

				// create() instead of the static show(): the buttons are only reachable through the instance,
				// and they have to be named before the popup renders them
				confirmBox.getOkButton().setDataSet({
					testid: 'openlines-close-confirm-popup-ok-btn'
				});
				confirmBox.getCancelButton().setDataSet({
					testid: 'openlines-close-confirm-popup-cancel-btn'
				});
				confirmBox.show();
			});
		}
	}

	// search runs over the whole structure, only the rendered list is capped
	const DEPARTMENT_LIST_LIMIT = 50;

	// @vue/component
	const DepartmentSearch = {
		name: 'DepartmentSearch',
		components: {
			BIcon: ui_iconSet_api_vue.BIcon,
			SearchItemLayout: im_v2_component_elements_searchItemLayout.SearchItemLayout
		},
		props: {
			query: {
				type: String,
				default: ''
			},
			selectedItems: {
				type: Array,
				default: () => []
			}
		},
		emits: ['clickItem'],
		computed: {
			OutlineIcons: () => ui_iconSet_api_vue.Outline,
			departments() {
				return this.$store.getters['openLines/department/getList']();
			},
			filteredDepartments() {
				if (this.query.length === 0) {
					return this.departments.slice(0, DEPARTMENT_LIST_LIMIT);
				}
				const processedQuery = this.query.toLowerCase();
				return this.departments.filter(department => department.name.toLowerCase().includes(processedQuery)).slice(0, DEPARTMENT_LIST_LIMIT);
			},
			hasDepartments() {
				return this.filteredDepartments.length > 0;
			}
		},
		created() {
			void new imopenlines_v2_provider_service.DepartmentService().loadList();
		},
		methods: {
			isSelected(departmentId) {
				return this.selectedItems.includes(departmentId);
			},
			selectDepartment(department, nativeEvent) {
				this.$emit('clickItem', {
					departmentId: department.id,
					name: department.name,
					nativeEvent
				});
			},
			loc(key) {
				return this.$Bitrix.Loc.getMessage(key);
			}
		},
		template: `
		<div v-if="hasDepartments" class="bx-imol-add-to-chat-entity-selector__department-list">
			<div class="bx-imol-add-to-chat-entity-selector__department-list-title">
				{{ loc('IMOL_ENTITY_SELECTOR_ADD_TO_CHAT_DEPARTMENT_SECTION') }}
			</div>
			<SearchItemLayout
				v-for="department in filteredDepartments"
				:key="department.id"
				:selected="isSelected(department.id)"
				@click="selectDepartment(department, $event)"
			>
				<template #avatar>
					<div class="bx-imol-add-to-chat-entity-selector__department-avatar">
						<BIcon :name="OutlineIcons.DEPARTMENT" />
					</div>
				</template>
				<template #header>
					<div class="bx-imol-add-to-chat-entity-selector__department-title">{{ department.name }}</div>
				</template>
				<template #subtitle>
					{{ loc('IMOL_ENTITY_SELECTOR_ADD_TO_CHAT_DEPARTMENT_ITEM_SUBTITLE') }}
				</template>
			</SearchItemLayout>
		</div>
	`
	};

	const DEPARTMENT_ID_PREFIX = 'department';
	const SEARCH_ENTITY_USER$1 = 'user';
	const SEARCH_ENTITY_DEPARTMENT = 'department';

	// @vue/component
	const AddToChatContent = {
		name: 'AddToChatContent',
		components: {
			AddToChatSearch: im_v2_component_search.AddToChatSearch,
			DepartmentSearch,
			UiButton: ui_vue3_components_button.Button
		},
		props: {
			dialogId: {
				type: String,
				required: true
			}
		},
		emits: ['close'],
		data() {
			return {
				isLoading: false,
				searchQuery: '',
				selectedUserIds: new Set(),
				selectedDepartmentIds: new Set()
			};
		},
		computed: {
			ButtonSize: () => ui_vue3_components_button.ButtonSize,
			ButtonColor: () => ui_vue3_components_button.ButtonColor,
			ButtonStyle: () => ui_vue3_components_button.AirButtonStyle,
			dialog() {
				return this.$store.getters['chats/get'](this.dialogId, true);
			},
			chatId() {
				return this.dialog.chatId;
			},
			selectedUserTagIds() {
				return [...this.selectedUserIds];
			},
			selectedDepartmentTagIds() {
				return [...this.selectedDepartmentIds];
			},
			isInviteButtonDisabled() {
				return this.selectedUserIds.size === 0 && this.selectedDepartmentIds.size === 0;
			}
		},
		created() {
			this.chatService = new imopenlines_v2_provider_service.ChatServiceOl();
			this.membersSelector = this.getTagSelector();
		},
		mounted() {
			this.membersSelector.renderTo(this.$refs['tag-selector']);
			this.membersSelector.focusTextBox();
		},
		methods: {
			getTagSelector() {
				let timeoutId = null;
				return new ui_entitySelector.TagSelector({
					maxHeight: 111,
					showAddButton: false,
					showTextBox: true,
					addButtonCaption: this.loc('IMOL_ENTITY_SELECTOR_ADD_TO_CHAT_ADD'),
					addButtonCaptionMore: this.loc('IMOL_ENTITY_SELECTOR_ADD_TO_CHAT_ADD_MORE'),
					showCreateButton: false,
					events: {
						onBeforeTagAdd: () => {
							clearTimeout(timeoutId);
						},
						onAfterTagAdd: event => {
							const {
								tag
							} = event.getData();
							this.addToSelection(tag);
							this.focusSelector();
						},
						onKeyUp: event => {
							const {
								event: keyboardEvent
							} = event.getData();
							this.getEmitter().emit(im_v2_const.EventType.search.keyPressed, {
								keyboardEvent
							});
						},
						onBeforeTagRemove: () => {
							clearTimeout(timeoutId);
						},
						onAfterTagRemove: event => {
							const {
								tag
							} = event.getData();
							this.removeFromSelection(tag);
							this.focusSelector();
						},
						onInput: () => {
							this.searchQuery = this.membersSelector.getTextBoxValue().trim().toLowerCase();
						},
						onBlur: () => {
							const inputText = this.membersSelector.getTextBoxValue();
							if (inputText.length > 0) {
								return;
							}
							timeoutId = setTimeout(() => {
								this.membersSelector.hideTextBox();
								this.membersSelector.showAddButton();
							}, 200);
						},
						onContainerClick: () => {
							this.focusSelector();
						}
					}
				});
			},
			focusSelector() {
				this.membersSelector.hideAddButton();
				this.membersSelector.showTextBox();
				this.membersSelector.focusTextBox();
			},
			addToSelection(tag) {
				if (tag.entityId === SEARCH_ENTITY_DEPARTMENT) {
					this.selectedDepartmentIds.add(this.getDepartmentIdFromTagId(tag.id));
				} else {
					this.selectedUserIds.add(tag.id);
				}
			},
			removeFromSelection(tag) {
				if (tag.entityId === SEARCH_ENTITY_DEPARTMENT) {
					this.selectedDepartmentIds.delete(this.getDepartmentIdFromTagId(tag.id));
				} else {
					this.selectedUserIds.delete(tag.id);
				}
			},
			getDepartmentIdFromTagId(tagId) {
				return Number(tagId.slice(DEPARTMENT_ID_PREFIX.length));
			},
			onSelectUser(event) {
				const {
					dialogId,
					nativeEvent
				} = event;
				if (this.selectedUserIds.has(dialogId)) {
					this.membersSelector.removeTag({
						id: dialogId,
						entityId: SEARCH_ENTITY_USER$1
					});
				} else {
					this.membersSelector.addTag(this.getUserTag(dialogId));
				}
				this.clearSearch(nativeEvent);
			},
			onSelectDepartment(event) {
				const {
					departmentId,
					name,
					nativeEvent
				} = event;
				const tagId = `${DEPARTMENT_ID_PREFIX}${departmentId}`;
				if (this.selectedDepartmentIds.has(departmentId)) {
					this.membersSelector.removeTag({
						id: tagId,
						entityId: SEARCH_ENTITY_DEPARTMENT
					});
				} else {
					this.membersSelector.addTag({
						id: tagId,
						entityId: SEARCH_ENTITY_DEPARTMENT,
						title: name
					});
				}
				this.clearSearch(nativeEvent);
			},
			clearSearch(nativeEvent) {
				this.membersSelector.clearTextBox();
				if (!nativeEvent.altKey) {
					this.searchQuery = '';
				}
			},
			getUserTag(dialogId) {
				const user = this.$store.getters['users/get'](dialogId, true);
				const isExtranet = user.type === im_v2_const.UserType.extranet;
				const entityType = isExtranet ? 'extranet' : 'employee';
				return {
					id: dialogId,
					entityId: SEARCH_ENTITY_USER$1,
					entityType,
					title: user.name,
					avatar: user.avatar.length > 0 ? user.avatar : null
				};
			},
			onInviteClick() {
				if (this.isInviteButtonDisabled || this.isLoading) {
					return;
				}
				this.isLoading = true;
				this.chatService.addMembers(this.chatId, [...this.selectedUserIds], [...this.selectedDepartmentIds]).then(() => {
					this.$emit('close');
				}).catch(() => {
					BX.UI.Notification.Center.notify({
						content: this.loc('IMOL_ENTITY_SELECTOR_ADD_TO_CHAT_ERROR')
					});
				}).finally(() => {
					this.isLoading = false;
				});
			},
			getEmitter() {
				return this.$Bitrix.eventEmitter;
			},
			loc(key) {
				return this.$Bitrix.Loc.getMessage(key);
			}
		},
		template: `
		<div class="bx-imol-add-to-chat-entity-selector__container">
			<div class="bx-imol-add-to-chat-entity-selector__input" ref="tag-selector"></div>
			<div class="bx-imol-add-to-chat-entity-selector__search-result-container">
				<DepartmentSearch
					:query="searchQuery"
					:selectedItems="selectedDepartmentTagIds"
					@clickItem="onSelectDepartment"
				/>
				<AddToChatSearch
					:query="searchQuery"
					:dialogId="dialogId"
					:selectedItems="selectedUserTagIds"
					@clickItem="onSelectUser"
				/>
			</div>
			<div class="bx-imol-add-to-chat-entity-selector__buttons">
				<UiButton
					:size="ButtonSize.LARGE"
					:text="loc('IMOL_ENTITY_SELECTOR_ADD_TO_CHAT_INVITE_BUTTON')"
					:loading="isLoading"
					:disabled="isInviteButtonDisabled"
					:style="ButtonStyle.FILLED"
					@click="onInviteClick"
				/>
				<UiButton
					:size="ButtonSize.LARGE"
					:text="loc('IMOL_ENTITY_SELECTOR_ADD_TO_CHAT_CANCEL_BUTTON')"
					:style="ButtonStyle.PLAIN"
					@click="$emit('close')"
				/>
			</div>
		</div>
	`
	};

	const POPUP_ID$6 = 'imol-add-to-chat-popup';

	// @vue/component
	const AddToChat = {
		name: 'AddToChat',
		components: {
			MessengerPopup: im_v2_component_elements_popup.MessengerPopup,
			AddToChatContent
		},
		props: {
			showPopup: {
				type: Boolean,
				required: true
			},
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
			POPUP_ID: () => POPUP_ID$6,
			config() {
				return {
					titleBar: this.$Bitrix.Loc.getMessage('IMOL_ENTITY_SELECTOR_ADD_TO_CHAT_TITLE'),
					closeIcon: true,
					bindElement: this.bindElement,
					offsetTop: 15,
					offsetLeft: -300,
					padding: 0,
					contentPadding: 0,
					contentBackground: 'var(--ui-color-bg-content-primary)',
					className: 'bx-imol-add-to-chat-entity-selector__popup'
				};
			}
		},
		template: `
		<MessengerPopup
			v-if="showPopup"
			:config="config"
			@close="$emit('close')"
			:id="POPUP_ID"
		>
			<AddToChatContent :dialogId="dialogId" @close="$emit('close')"/>
		</MessengerPopup>
	`
	};

	const QUEUE_ID_PREFIX = 'queue';

	// @vue/component
	const QueueSearch = {
		name: 'QueueSearch',
		components: {
			BIcon: ui_iconSet_api_vue.BIcon,
			SearchItemLayout: im_v2_component_elements_searchItemLayout.SearchItemLayout
		},
		props: {
			query: {
				type: String,
				default: ''
			},
			selectedItems: {
				type: Array,
				default: () => []
			}
		},
		emits: ['clickItem'],
		computed: {
			OutlineIcons: () => ui_iconSet_api_vue.Outline,
			isLinesOperator() {
				return this.$store.getters['openLines/queue/isLinesOperator'];
			},
			queues() {
				if (!this.isLinesOperator) {
					return [];
				}
				return this.$store.getters['openLines/queue/getListOfActive']();
			},
			filteredQueues() {
				if (this.query.length === 0) {
					return this.queues;
				}
				const processedQuery = this.query.toLowerCase();
				return this.queues.filter(queue => queue.lineName.toLowerCase().includes(processedQuery));
			},
			hasQueues() {
				return this.filteredQueues.length > 0;
			}
		},
		methods: {
			isSelected(queueId) {
				const queueFullId = `${QUEUE_ID_PREFIX}${queueId}`;
				return this.selectedItems.includes(queueFullId);
			},
			selectQueue(queue, nativeEvent) {
				this.$emit('clickItem', {
					queueId: queue.id,
					nativeEvent
				});
			},
			loc(key) {
				return this.$Bitrix.Loc.getMessage(key);
			}
		},
		template: `
		<div v-if="hasQueues" class="bx-imol-chat-transfer-entity-selector__queue-list">
			<div class="bx-imol-chat-transfer-entity-selector__queue-list-title">
				{{ loc('IMOL_ENTITY_SELECTOR_CHAT_TRANSFER_QUEUE_SECTION') }}
			</div>
			<SearchItemLayout
				v-for="queue in filteredQueues"
				:key="queue.id"
				:selected="isSelected(queue.id)"
				@click="selectQueue(queue, $event)"
			>
				<template #avatar>
					<div
						class="bx-imol-chat-transfer-entity-selector__queue-avatar"
						:style="{ backgroundColor: queue.color }"
					>
						<BIcon :name="OutlineIcons.OPEN_CHANNELS" />
					</div>
				</template>
				<template #header>
					<div class="bx-imol-chat-transfer-entity-selector__queue-title">{{ queue.lineName }}</div>
				</template>
				<template #subtitle>
					{{ loc('IMOL_ENTITY_SELECTOR_CHAT_TRANSFER_QUEUE_ITEM_SUBTITLE') }}
				</template>
			</SearchItemLayout>
		</div>
	`
	};

	const SEARCH_ENTITY_USER = 'user';
	const SEARCH_ENTITY_QUEUE = 'queue';
	const ChatTransferContent = {
		name: 'ChatTransferContent',
		components: {
			ChatButton: im_v2_component_elements_button.ChatButton,
			ChatSearch: im_v2_component_search.AddToChatSearch,
			QueueSearch
		},
		props: {
			dialogId: {
				type: String,
				required: true
			}
		},
		data() {
			return {
				searchQuery: '',
				selectedItem: null
			};
		},
		computed: {
			ButtonSize: () => im_v2_component_elements_button.ButtonSize,
			ButtonColor: () => im_v2_component_elements_button.ButtonColor,
			selectedItems() {
				return this.selectedItem ? [this.selectedItem.id] : [];
			}
		},
		created() {
			this.membersSelector = this.getTagSelector();
		},
		mounted() {
			this.membersSelector.renderTo(this.$refs['tag-selector']);
			this.membersSelector.focusTextBox();
		},
		methods: {
			getTagSelector() {
				return new ui_entitySelector.TagSelector({
					maxHeight: 150,
					showAddButton: false,
					showTextBox: true,
					showCreateButton: false,
					addButtonCaption: this.loc('IMOL_CHAT_TRANSFER_ENTITY_SELECTOR_INPUT'),
					events: {
						onContainerClick: () => {
							this.focusSelector();
						},
						onBlur: () => {
							if (this.membersSelector.getTextBoxValue().length > 0) {
								return;
							}
							this.membersSelector.hideTextBox();
							this.membersSelector.showAddButton();
						},
						onAfterTagRemove: event => {
							const {
								tag
							} = event.getData();
							if (this.selectedItem?.id === tag.id) {
								this.selectedItem = null;
							}
							this.focusSelector();
						},
						onInput: () => {
							this.searchQuery = this.membersSelector.getTextBoxValue();
						}
					}
				});
			},
			focusSelector() {
				this.membersSelector.hideAddButton();
				this.membersSelector.showTextBox();
				this.membersSelector.focusTextBox();
			},
			selectItem(tag, clearQuery) {
				this.membersSelector.removeTags();
				const isSameItem = this.selectedItem?.id === tag.id;
				if (!isSameItem) {
					this.membersSelector.addTag(tag);
					this.selectedItem = tag;
				}
				this.membersSelector.clearTextBox();
				if (clearQuery) {
					this.searchQuery = '';
				}
			},
			selectUser(event) {
				const {
					dialogId,
					nativeEvent
				} = event;
				const user = this.$store.getters['users/get'](dialogId, true);
				this.selectItem({
					id: dialogId,
					entityId: SEARCH_ENTITY_USER,
					title: user.name,
					avatar: user.avatar.length > 0 ? user.avatar : null
				}, !nativeEvent.altKey);
			},
			selectQueue(event) {
				const {
					queueId,
					nativeEvent
				} = event;
				const queue = this.$store.getters['openLines/queue/getById'](queueId);
				const queueFullId = `${QUEUE_ID_PREFIX}${queueId}`;
				this.selectItem({
					id: queueFullId,
					entityId: SEARCH_ENTITY_QUEUE,
					title: queue.lineName
				}, !nativeEvent.altKey);
			},
			chatTransfer() {
				return this.getTransferService().chatTransfer(this.dialogId, this.selectedItem.id);
			},
			getTransferService() {
				if (!this.transferService) {
					this.transferService = new imopenlines_v2_provider_service.TransferService();
				}
				return this.transferService;
			},
			loc(key) {
				return this.$Bitrix.Loc.getMessage(key);
			}
		},
		template: `
		<div class="bx-imol-chat-transfer-entity-selector__container">
			<div class="bx-imol-chat-transfer-entity-selector__input" ref="tag-selector"></div>
			<div class="bx-imol-chat-transfer-entity-selector__search-result-container">
				<QueueSearch
					:query="searchQuery"
					:selectedItems="selectedItems"
					@clickItem="selectQueue"
				/>
				<ChatSearch
					:query="searchQuery"
					:dialogId="dialogId"
					:selectedItems="selectedItems"
					@clickItem="selectUser"
				/>
			</div>
			<div class="bx-imol-chat-transfer-entity-selector__buttons">
				<ChatButton
					:size="ButtonSize.L"
					:color="ButtonColor.Primary"
					:isRounded="true"
					:text="loc('IMOL_CONTENT_BUTTON_TRANSFER')"
					:isDisabled="!selectedItem"
					@click="chatTransfer"
				/>
				<ChatButton
					:size="ButtonSize.L"
					:color="ButtonColor.LightBorder"
					:isRounded="true"
					:text="loc('IMOL_ENTITY_SELECTOR_CHAT_TRANSFER_CANCEL_BUTTON')"
					@click="$emit('close')"
				/>
			</div>
		</div>
	`
	};

	const POPUP_ID$5 = 'imol-chat-transfer-popup';

	// @vue/component
	const ChatTransfer = {
		name: 'ChatTransfer',
		components: {
			MessengerPopup: im_v2_component_elements_popup.MessengerPopup,
			ChatTransferContent
		},
		props: {
			showPopup: {
				type: Boolean,
				required: true
			},
			bindElement: {
				type: Object,
				required: true
			},
			dialogId: {
				type: String,
				required: true
			},
			popupConfig: {
				type: Object,
				required: true
			}
		},
		emits: ['close'],
		computed: {
			POPUP_ID: () => POPUP_ID$5,
			config() {
				return {
					titleBar: this.$Bitrix.Loc.getMessage('IMOL_CONTENT_BUTTON_TRANSFER'),
					closeIcon: true,
					bindElement: this.bindElement,
					offsetTop: this.popupConfig.offsetTop,
					offsetLeft: this.popupConfig.offsetLeft,
					padding: 0,
					contentPadding: 0,
					contentBackground: '#fff',
					className: 'bx-imol-chat-transfer-entity-selector__container'
				};
			}
		},
		template: `
		<MessengerPopup
			v-if="showPopup"
			:config="config"
			@close="$emit('close')"
			:id="POPUP_ID"
		>
			<ChatTransferContent :dialogId="dialogId" @close="$emit('close')"/>
		</MessengerPopup>
	`
	};

	// @vue/component
	const OpenLinesHeader = {
		name: 'OpenLinesHeader',
		components: {
			ChatHeader: im_v2_component_content_elements.ChatHeader,
			ChatTransfer,
			AddToChat,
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
				showChatTransferPopup: false,
				showAddToChatPopup: false
			};
		},
		computed: {
			OutlineIcons: () => ui_iconSet_api_vue.Outline,
			MainIcons: () => ui_iconSet_api_vue.Main,
			dialog() {
				return this.$store.getters['chats/get'](this.dialogId, true);
			},
			session() {
				return this.$store.getters['openLines/sessions/getByChatId'](this.dialog.chatId, true);
			},
			isClosed() {
				return this.session ? this.session.isClosed : false;
			},
			isOwner() {
				return this.$store.getters['openLines/sessions/isOwner'](this.dialogId);
			},
			isCurrentOperatorBot() {
				return this.$store.getters['openLines/sessions/isCurrentOperatorBot'](this.dialogId);
			},
			hasAnotherOperator() {
				return this.$store.getters['openLines/sessions/hasAnotherOperator'](this.dialogId);
			},
			canFinishChat() {
				return this.isOwner || this.hasAnotherOperator;
			}
		},
		methods: {
			onFinish() {
				if (this.isOwner) {
					this.finishOwnChat();
					return;
				}
				this.showFinishAnotherChatConfirm();
			},
			finishOwnChat() {
				void this.getSessionCloseGuard().finishChat(this.dialogId).then(isFinished => {
					if (isFinished) {
						this.notifyChatClosed();
					}
				}).catch(() => im_v2_lib_notifier.Notifier.onDefaultError());
			},
			finishAnotherChat() {
				void this.getSessionFinishService().finishAnotherChat(this.dialogId).then(() => this.notifyChatClosed()).catch(() => im_v2_lib_notifier.Notifier.onDefaultError());
			},
			showFinishAnotherChatConfirm() {
				const message = this.isCurrentOperatorBot ? this.loc('IMOL_CONTENT_HEADER_FINISH_CONFIRM_TEXT') : this.loc('IMOL_CONTENT_HEADER_FINISH_CONFIRM_TEXT_OPERATOR');
				ui_dialogs_messagebox.MessageBox.show({
					title: this.loc('IMOL_CONTENT_HEADER_FINISH_CONFIRM_TITLE'),
					message,
					modal: true,
					buttons: ui_dialogs_messagebox.MessageBoxButtons.OK_CANCEL,
					okCaption: this.loc('IMOL_CONTENT_HEADER_FINISH_CONFIRM_OK'),
					cancelCaption: this.loc('IMOL_CONTENT_HEADER_FINISH_CONFIRM_CANCEL'),
					onOk: messageBox => {
						this.finishAnotherChat();
						messageBox.close();
					},
					onCancel: messageBox => {
						messageBox.close();
					}
				});
			},
			notifyChatClosed() {
				BX.UI.Notification.Center.notify({
					content: this.loc('IMOL_CONTENT_HEADER_FINISH_NOTIFICATION')
				});
			},
			openChatTransferPopup() {
				this.showChatTransferPopup = true;
			},
			openAddToChatPopup() {
				this.showAddToChatPopup = true;
			},
			closeAddToChatPopup() {
				this.showAddToChatPopup = false;
			},
			getSessionFinishService() {
				if (!this.sessionFinishService) {
					this.sessionFinishService = new imopenlines_v2_provider_service.SessionFinishService();
				}
				return this.sessionFinishService;
			},
			getSessionCloseGuard() {
				if (!this.sessionCloseGuard) {
					this.sessionCloseGuard = new SessionCloseGuard();
				}
				return this.sessionCloseGuard;
			},
			loc(phraseCode) {
				return this.$Bitrix.Loc.getMessage(phraseCode);
			}
		},
		template: `
		<div class="bx-imol-header-button_container">
			<ChatHeader
				:dialogId="dialogId"
				:withCallButton="false"
				:withSearchButton="true"
			>
				<template #add-to-chat-button>
					<button
						:title="loc('IMOL_CONTENT_HEADER_BUTTON_ADD_TO_CHAT')"
						:class="{'--active': showAddToChatPopup}"
						class="bx-imol-header-button_container-item bx-imol-header-button__icon-container"
						@click="openAddToChatPopup"
						ref="add-to-chat"
					>
						<BIcon :name="MainIcons.PERSON_PLUS" />
					</button>
					<AddToChat
						:bindElement="$refs['add-to-chat'] || {}"
						:dialogId="dialogId"
						:showPopup="showAddToChatPopup"
						@close="closeAddToChatPopup"
					/>
				</template>
				<template v-if="!isClosed" #before-actions>
					<ul class="bx-imol-header-button_container-list">
						<li v-if="canFinishChat" class="bx-imol-header-button_container-item">
							<button
								:title="loc('IMOL_CONTENT_HEADER_BUTTON_FINISH')"
								class="bx-imol-header-button__icon-container"
								data-testid="openlines-header-finish-btn"
								@click="onFinish"
							>
								<BIcon :name="OutlineIcons.CIRCLE_CHECK" class="bx-imol-header-button__icon" />
							</button>
						</li>
						<li v-if="isOwner" class="bx-imol-header-button_container-item">
							<button
								:title="loc('IMOL_CONTENT_BUTTON_TRANSFER')"
								:class="{'--active': showChatTransferPopup}"
								class="bx-imol-header-button__icon-container"
								@click="openChatTransferPopup"
								ref="transfer-chat"
							>
								<BIcon :name="OutlineIcons.FORWARD" class="bx-imol-header-button__icon" />
							</button>
						</li>
					</ul>
				</template>
			</ChatHeader>
			<ChatTransfer
				:bindElement="$refs['transfer-chat'] || {}"
				:dialogId="dialogId"
				:showPopup="showChatTransferPopup"
				:popupConfig="{offsetTop: 15, offsetLeft: -300}"
				@close="showChatTransferPopup = false"
			/>
		</div>
	`
	};

	const MenuSectionCode = {
		spam: 'spam'
	};
	class OpenLinesMainMenu extends im_v2_component_sidebar.MainMenu {
		getMenuItems() {
			return [this.getPinItem(), this.getInterceptItem(), this.getSaveToCrmItem(), this.getOpenLeadItem(), this.getOpenContactItem(), this.getOpenCompanyItem(), this.getOpenDealItem(), this.getHistoryItem(), ...this.groupItems([this.getMarkSpamItem()], MenuSectionCode.spam)];
		}
		getMenuGroups() {
			return [{
				code: MenuSectionCode.spam
			}];
		}
		getMenuClassName() {
			return 'openlines-sidebar-menu';
		}
		getPinItem() {
			const session = this.#getSession();
			if (!session || session.isClosed || session.status === imopenlines_v2_const.StatusGroup.new) {
				return null;
			}
			if (!this.#isOwner()) {
				return null;
			}
			const isPinned = session.pinned;
			return {
				title: isPinned ? main_core.Loc.getMessage('IMOL_SIDEBAR_MENU_UNPIN') : main_core.Loc.getMessage('IMOL_SIDEBAR_MENU_PIN'),
				icon: isPinned ? ui_iconSet_api_core.Outline.UNPIN : ui_iconSet_api_core.Outline.PIN,
				onClick: () => {
					const pinService = new imopenlines_v2_provider_service.PinService();
					if (isPinned) {
						void pinService.unpinChat(this.context.dialogId);
					} else {
						void pinService.pinChat(this.context.dialogId);
					}
				}
			};
		}
		getInterceptItem() {
			const session = this.#getSession();
			if (!session || session.isClosed) {
				return null;
			}
			if (!this.#hasAnotherOwner()) {
				return null;
			}
			return {
				title: main_core.Loc.getMessage('IMOL_SIDEBAR_MENU_INTERCEPT'),
				icon: ui_iconSet_api_core.Outline.ADD_PERSON,
				onClick: () => {
					void new imopenlines_v2_provider_service.InterceptService().interceptDialog(this.context.dialogId).then(() => {
						imopenlines_v2_lib_quickReply.QuickReplyManager.getInstance().resetCache(this.context.dialogId);
					});
				}
			};
		}
		getSaveToCrmItem() {
			if (!this.#isOwner()) {
				return null;
			}
			const crm = this.#getCrm();
			if (!crm || crm.crmEnabled) {
				return null;
			}
			return {
				title: main_core.Loc.getMessage('IMOL_SIDEBAR_MENU_SAVE_CRM'),
				icon: ui_iconSet_api_core.Outline.CRM,
				onClick: () => {
					void new imopenlines_v2_provider_service.CrmService().saveToCrm(this.context.dialogId);
				}
			};
		}
		getOpenLeadItem() {
			const leadId = this.#getCrm()?.leadId;
			if (!leadId) {
				return null;
			}
			return {
				title: main_core.Loc.getMessage('IMOL_SIDEBAR_MENU_OPEN_LEAD'),
				icon: ui_iconSet_api_core.Outline.LEAD,
				onClick: () => {
					BX.SidePanel.Instance.open(`/crm/lead/details/${leadId}/`);
				}
			};
		}
		getOpenContactItem() {
			const contactId = this.#getCrm()?.contactId;
			if (!contactId) {
				return null;
			}
			return {
				title: main_core.Loc.getMessage('IMOL_SIDEBAR_MENU_OPEN_CONTACT'),
				icon: ui_iconSet_api_core.Outline.PERSON,
				onClick: () => {
					BX.SidePanel.Instance.open(`/crm/contact/details/${contactId}/`);
				}
			};
		}
		getOpenCompanyItem() {
			const companyId = this.#getCrm()?.companyId;
			if (!companyId) {
				return null;
			}
			return {
				title: main_core.Loc.getMessage('IMOL_SIDEBAR_MENU_OPEN_COMPANY'),
				icon: ui_iconSet_api_core.Outline.COMPANY,
				onClick: () => {
					BX.SidePanel.Instance.open(`/crm/company/details/${companyId}/`);
				}
			};
		}
		getOpenDealItem() {
			const dealId = this.#getCrm()?.dealId;
			if (!dealId) {
				return null;
			}
			return {
				title: main_core.Loc.getMessage('IMOL_SIDEBAR_MENU_OPEN_DEAL'),
				icon: ui_iconSet_api_core.Outline.HANDSHAKE,
				onClick: () => {
					BX.SidePanel.Instance.open(`/crm/deal/details/${dealId}/`);
				}
			};
		}
		getHistoryItem() {
			const session = this.#getSession();
			if (!session || !session.id) {
				return null;
			}
			return {
				title: main_core.Loc.getMessage('IMOL_SIDEBAR_MENU_HISTORY'),
				icon: ui_iconSet_api_core.Outline.CLOCK_BACK,
				onClick: () => {
					void im_public.Messenger.openLinesHistory(`imol|${session.id}`);
				}
			};
		}
		getMarkSpamItem() {
			const session = this.#getSession();
			if (!session || session.isClosed) {
				return null;
			}
			const isOperator = im_v2_application_core.Core.getUserId() === session.operatorId;
			const isNewSession = session.status === imopenlines_v2_const.StatusGroup.new;
			const isQueueOpenToAll = this.#getQueueType(session.queueId) === imopenlines_v2_lib_queue.QueueType.all;
			const isOperatorOrSessionIsNew = isOperator || isNewSession;
			if (!isOperatorOrSessionIsNew) {
				return null;
			}
			const isOperatorOrQueueOpenToAll = isOperator || isQueueOpenToAll;
			if (!isOperatorOrQueueOpenToAll) {
				return null;
			}
			return {
				title: main_core.Loc.getMessage('IMOL_SIDEBAR_MENU_SPAM'),
				icon: ui_iconSet_api_core.Outline.ALERT_ACCENT,
				onClick: () => {
					// the menu closes right after this handler, so the confirmation is raised afterwards
					// and gets the menu bind element as the focus target: the clicked item is gone by then
					const initiator = this.target;
					queueMicrotask(() => {
						void new SessionCloseGuard().markSpamChat(this.context.dialogId, initiator).catch(() => im_v2_lib_notifier.Notifier.onDefaultError());
					});
				}
			};
		}
		#isOwner() {
			return im_v2_application_core.Core.getStore().getters['openLines/sessions/isOwner'](this.context.dialogId);
		}
		#hasAnotherOwner() {
			const userId = im_v2_application_core.Core.getUserId();
			const dialog = im_v2_application_core.Core.getStore().getters['chats/get'](this.context.dialogId, true);
			const ownerId = dialog?.ownerId ?? 0;
			if (ownerId > 0 && ownerId !== userId) {
				return true;
			}

			// The dialog is held by a chat-bot (no human owner) — allow taking it over from the bot.
			const session = this.#getSession();
			return Boolean(session?.operatorIsBot) && session.operatorId > 0 && session.operatorId !== userId;
		}
		#getCrm() {
			return im_v2_application_core.Core.getStore().getters['openLines/crm/getByDialogId'](this.context.dialogId, true);
		}
		#getSession() {
			const dialog = im_v2_application_core.Core.getStore().getters['chats/get'](this.context.dialogId, true);
			return im_v2_application_core.Core.getStore().getters['openLines/sessions/getByChatId'](dialog.chatId, true);
		}
		#getQueueType(queueId) {
			return im_v2_application_core.Core.getStore().getters['openLines/queue/getById'](queueId, true)?.type ?? null;
		}
	}

	class OpenLinesMembersMenu extends im_v2_component_sidebar.MembersMenu {
		getMenuItems() {
			if (this.#isTargetUserLinesClient()) {
				if (this.#isSessionNew()) {
					return [{
						...this.getMentionItem(),
						design: ui_system_menu.MenuItemDesign.Disabled,
						onClick: () => {}
					}];
				}
				return [this.getMentionItem()];
			}
			return super.getMenuItems();
		}
		#isTargetUserLinesClient() {
			const connector = im_v2_application_core.Core.getStore().getters['openLines/connector/getByDialogId'](this.context.dialog.dialogId);
			return this.context.user.id === connector?.connectorUserId;
		}
		#isSessionNew() {
			const session = im_v2_application_core.Core.getStore().getters['openLines/sessions/getByChatId'](this.context.dialog.chatId);
			return session?.status === imopenlines_v2_const.StatusGroup.new;
		}
	}

	const isLinesChat = chat => chat.type === im_v2_const.ChatType.lines;
	const openLinesSidebarPreset = new im_v2_lib_sidebar.SidebarPreset({
		blocks: [im_v2_const.SidebarMainPanelBlock.chat, im_v2_const.SidebarMainPanelBlock.info, im_v2_const.SidebarMainPanelBlock.fileList, im_v2_const.SidebarMainPanelBlock.taskList, im_v2_const.SidebarMainPanelBlock.meetingList, im_v2_const.SidebarMainPanelBlock.marketAppList],
		isHeaderMenuEnabled: () => true,
		getHeaderMenu: () => OpenLinesMainMenu,
		getMembersMenu: () => OpenLinesMembersMenu
	});

	// @vue/component
	const BlockedPanel = {
		name: 'BlockedPanel',
		components: {
			UiButton: ui_vue3_components_button.Button
		},
		props: {
			dialogId: {
				type: String,
				required: true
			}
		},
		computed: {
			ButtonSize: () => ui_vue3_components_button.ButtonSize,
			AirButtonStyle: () => ui_vue3_components_button.AirButtonStyle,
			dialog() {
				return this.$store.getters['chats/get'](this.dialogId, true);
			},
			session() {
				return this.$store.getters['openLines/sessions/getByChatId'](this.dialog.chatId, true);
			},
			blockReasonText() {
				if (this.session?.blockReason === 'USER') {
					return this.loc('IM_OL_CHAT_BLOCK_USER');
				}
				return this.loc('IM_OL_CHAT_BLOCK_DEFAULT');
			}
		},
		methods: {
			markSpam() {
				return this.getSessionCloseGuard().markSpamChat(this.dialogId).catch(() => im_v2_lib_notifier.Notifier.onDefaultError());
			},
			getSessionCloseGuard() {
				if (!this.sessionCloseGuard) {
					this.sessionCloseGuard = new SessionCloseGuard();
				}
				return this.sessionCloseGuard;
			},
			loc(phraseCode) {
				return this.$Bitrix.Loc.getMessage(phraseCode);
			}
		},
		template: `
		<div class="bx-imol-textarea_blocked-panel" data-testid="openlines-blocked-panel">
			<p class="bx-imol-textarea_blocked-text">{{ blockReasonText }}</p>
			<ul class="bx-imol-textarea_join-panel-list-button">
				<li class="bx-imol-textarea_join-panel-item-button">
					<UiButton
						:size="ButtonSize.LARGE"
						:style="AirButtonStyle.FILLED_ALERT"
						:text="loc('IMOL_CONTENT_TEXTAREA_JOIN_PANEL_CLOSE')"
						:dataset="{ testid: 'openlines-blocked-panel-spam-btn' }"
						@click="markSpam"
					/>
				</li>
			</ul>
		</div>
	`
	};

	// @vue/component
	const ChatControlPanel = {
		name: 'ChatControlPanel',
		components: {
			UiButton: ui_vue3_components_button.Button,
			ChatTransfer
		},
		props: {
			dialogId: {
				type: String,
				required: true
			},
			isQueueTypeAll: {
				type: Boolean,
				required: true
			}
		},
		data() {
			return {
				showChatTransferPopup: false
			};
		},
		computed: {
			ButtonSize: () => ui_vue3_components_button.ButtonSize,
			AirButtonStyle: () => ui_vue3_components_button.AirButtonStyle
		},
		methods: {
			replyDialog() {
				return this.getAnswerService().requestAnswer(this.dialogId);
			},
			skipDialog() {
				return this.getSkipService().requestSkip(this.dialogId);
			},
			getAnswerService() {
				if (!this.answerService) {
					this.answerService = new imopenlines_v2_provider_service.AnswerService();
				}
				return this.answerService;
			},
			getSkipService() {
				if (!this.skipService) {
					this.skipService = new imopenlines_v2_provider_service.SkipService();
				}
				return this.skipService;
			},
			openChatTransferPopup() {
				this.showChatTransferPopup = true;
			},
			loc(phraseCode) {
				return this.$Bitrix.Loc.getMessage(phraseCode);
			}
		},
		template: `
		<ul class="bx-imol-textarea_join-panel-list-button" data-testid="openlines-chat-control-panel">
			<li class="bx-imol-textarea_join-panel-item-button">
				<UiButton
					:size="ButtonSize.LARGE"
					:style="AirButtonStyle.FILLED"
					:text="loc('IMOL_CONTENT_TEXTAREA_JOIN_PANEL_ANSWER')"
					:dataset="{ testid: 'openlines-chat-control-panel-answer-btn' }"
					@click="replyDialog"
				/>
			</li>
			<li v-if="!isQueueTypeAll" class="bx-imol-textarea_join-panel-item-button">
				<UiButton
					:size="ButtonSize.LARGE"
					:style="AirButtonStyle.FILLED_ALERT"
					:text="loc('IMOL_CONTENT_TEXTAREA_JOIN_PANEL_SKIP')"
					:dataset="{ testid: 'openlines-chat-control-panel-skip-btn' }"
					@click="skipDialog"
				/>
			</li>
			<li class="bx-imol-textarea_join-panel-item-button" ref="transfer-chat">
				<UiButton
					:size="ButtonSize.LARGE"
					:style="AirButtonStyle.OUTLINE"
					:text="loc('IMOL_CONTENT_BUTTON_TRANSFER')"
					:dataset="{ testid: 'openlines-chat-control-panel-transfer-btn' }"
					@click="openChatTransferPopup"
				/>
			</li>
		</ul>
		<ChatTransfer
			:bindElement="$refs['transfer-chat'] || {}"
			:dialogId="dialogId"
			:showPopup="showChatTransferPopup"
			:popupConfig="{offsetTop: -700, offsetLeft: 0}"
			@close="showChatTransferPopup = false"
		/>

	`
	};

	// @vue/component
	const JoinPanel = {
		name: 'JoinPanel',
		components: {
			UiButton: ui_vue3_components_button.Button,
			ChatTransfer
		},
		props: {
			dialogId: {
				type: String,
				required: true
			},
			isNewSession: {
				type: Boolean,
				required: true
			},
			isClosed: {
				type: Boolean,
				required: true
			},
			hasSession: {
				type: Boolean,
				required: true
			}
		},
		data() {
			return {
				showChatTransferPopup: false
			};
		},
		computed: {
			ButtonSize: () => ui_vue3_components_button.ButtonSize,
			AirButtonStyle: () => ui_vue3_components_button.AirButtonStyle,
			textStartJoinButtons() {
				return this.isClosed ? this.loc('IMOL_CONTENT_TEXTAREA_JOIN_PANEL_START') : this.loc('IMOL_CONTENT_TEXTAREA_JOIN_PANEL_JOIN_BUTTON');
			},
			canTransfer() {
				return this.hasSession && !this.isClosed;
			}
		},
		methods: {
			async handleDialogAccess() {
				if (this.isClosed) {
					return this.getStartService().startDialog(this.dialogId);
				}
				await this.getJoinService().joinToDialog(this.dialogId);
				imopenlines_v2_lib_quickReply.QuickReplyManager.getInstance().resetCache(this.dialogId);
			},
			answerDialog() {
				return this.getAnswerService().requestAnswer(this.dialogId);
			},
			closeDialog() {
				void im_public.Messenger.openLines();
				im_v2_lib_layout.LayoutManager.getInstance().setLastOpenedElement(im_v2_const.Layout.openlinesV2, '');
			},
			getAnswerService() {
				if (!this.answerService) {
					this.answerService = new imopenlines_v2_provider_service.AnswerService();
				}
				return this.answerService;
			},
			getStartService() {
				if (!this.startService) {
					this.startService = new imopenlines_v2_provider_service.StartService();
				}
				return this.startService;
			},
			getJoinService() {
				if (!this.joinService) {
					this.joinService = new imopenlines_v2_provider_service.JoinService();
				}
				return this.joinService;
			},
			openChatTransferPopup() {
				this.showChatTransferPopup = true;
			},
			loc(phraseCode) {
				return this.$Bitrix.Loc.getMessage(phraseCode);
			}
		},
		template: `
		<ul class="bx-imol-textarea_join-panel-list-button" data-testid="openlines-join-panel">
			<li v-if="isNewSession && !isClosed" class="bx-imol-textarea_join-panel-item-button">
				<UiButton
					:size="ButtonSize.LARGE"
					:style="AirButtonStyle.FILLED"
					:text="loc('IMOL_CONTENT_TEXTAREA_JOIN_PANEL_ANSWER')"
					:dataset="{ testid: 'openlines-join-panel-answer-btn' }"
					@click="answerDialog"
				/>
			</li>
			<li v-if="!isNewSession" class="bx-imol-textarea_join-panel-item-button">
				<UiButton
					:size="ButtonSize.LARGE"
					:style="AirButtonStyle.FILLED"
					:text=textStartJoinButtons
					:dataset="{ testid: 'openlines-join-panel-join-btn' }"
					@click="handleDialogAccess"
				/>
			</li>
			<li v-if="canTransfer" class="bx-imol-textarea_join-panel-item-button" ref="transfer-chat">
				<UiButton
					:size="ButtonSize.LARGE"
					:style="AirButtonStyle.OUTLINE"
					:text="loc('IMOL_CONTENT_BUTTON_TRANSFER')"
					:dataset="{ testid: 'openlines-join-panel-transfer-btn' }"
					@click="openChatTransferPopup"
				/>
			</li>
			<li class="bx-imol-textarea_join-panel-item-button">
				<UiButton
					:size="ButtonSize.LARGE"
					:style="AirButtonStyle.FILLED_ALERT"
					:text="loc('IMOL_CONTENT_TEXTAREA_JOIN_PANEL_CLOSE')"
					:dataset="{ testid: 'openlines-join-panel-close-btn' }"
					@click="closeDialog"
				/>
			</li>
		</ul>
		<ChatTransfer
			v-if="canTransfer"
			:bindElement="$refs['transfer-chat'] || {}"
			:dialogId="dialogId"
			:showPopup="showChatTransferPopup"
			:popupConfig="{offsetTop: -700, offsetLeft: 0}"
			@close="showChatTransferPopup = false"
		/>
	`
	};

	// @vue/component
	const JoinPanelContainer = {
		name: 'JoinPanelContainer',
		components: {
			OpenLinesButton: im_v2_component_elements_button.ChatButton,
			ChatControlPanel,
			JoinPanel
		},
		props: {
			dialogId: {
				type: String,
				required: true
			},
			isQueueTypeAll: {
				type: Boolean,
				required: true
			}
		},
		computed: {
			dialog() {
				return this.$store.getters['chats/get'](this.dialogId, true);
			},
			session() {
				return this.$store.getters['openLines/sessions/getByChatId'](this.dialog.chatId, true);
			},
			isNewSession() {
				if (!this.session) {
					return false;
				}
				return this.session.status === imopenlines_v2_const.StatusGroup.new;
			},
			isOperator() {
				const userId = im_v2_application_core.Core.getUserId();
				return userId === this.session.operatorId;
			},
			isClosed() {
				return this.session ? this.session.isClosed : false;
			}
		},
		template: `
		<div class="bx-imol-textarea_join-panel-container" data-testid="openlines-join-panel-container">
			<ChatControlPanel
				v-if="(isNewSession && isOperator) || isQueueTypeAll"
				:dialogId="dialogId"
				:isQueueTypeAll="isQueueTypeAll"
			/>
			<JoinPanel
				v-else
				:dialogId="dialogId"
				:isClosed="isClosed"
				:isNewSession="isNewSession"
				:hasSession="Boolean(session)"
			/>
		</div>
	`
	};

	// @vue/component
	const CrmFormSearch = {
		name: 'CrmFormSearch',
		components: {
			BInput: ui_system_input_vue.BInput
		},
		emits: ['updateQuery', 'submit'],
		data() {
			return {
				query: ''
			};
		},
		computed: {
			InputSize: () => ui_system_input_vue.InputSize,
			InputDesign: () => ui_system_input_vue.InputDesign
		},
		watch: {
			query(value) {
				this.$emit('updateQuery', value);
			}
		},
		methods: {
			onKeydown(event) {
				if (im_v2_lib_utils.Utils.key.isCombination(event, 'Enter')) {
					this.$emit('submit');
				}
			},
			loc(phraseCode) {
				return this.$Bitrix.Loc.getMessage(phraseCode);
			}
		},
		template: `
		<div class="bx-imol-crm-form-popup__search">
			<BInput
				v-model="query"
				:design="InputDesign.LightGrey"
				:size="InputSize.Md"
				:placeholder="loc('IMOL_CONTENT_TEXTAREA_CRM_FORM_POPUP_SEARCH_PLACEHOLDER')"
				:title="loc('IMOL_CONTENT_TEXTAREA_CRM_FORM_POPUP_SEARCH_TITLE')"
				@keydown="onKeydown"
			/>
		</div>
	`
	};

	const POPUP_ID$4 = 'imol-crm-form-popup';
	const POPUP_CLASSNAME$4 = 'bx-imol-crm-form-popup__container';

	// @vue/component
	const CrmFormPopup = {
		name: 'CrmFormPopup',
		components: {
			MessengerPopup: im_v2_component_elements_popup.MessengerPopup,
			CrmFormSearch,
			BIcon: ui_iconSet_api_vue.BIcon
		},
		props: {
			bindElement: {
				type: Object,
				required: true
			},
			forms: {
				type: Array,
				default: () => []
			}
		},
		emits: ['selectForm', 'close'],
		data() {
			return {
				searchQuery: ''
			};
		},
		computed: {
			POPUP_ID: () => POPUP_ID$4,
			OutlineIcons: () => ui_iconSet_api_vue.Outline,
			list() {
				if (this.searchQuery === '') {
					return this.forms;
				}
				const query = this.searchQuery.toLowerCase();
				return this.forms.filter(form => {
					return form.name.toLowerCase().includes(query);
				});
			},
			isListEmpty() {
				return this.list.length === 0;
			},
			popupConfig() {
				return {
					bindElement: this.bindElement,
					className: POPUP_CLASSNAME$4,
					width: 500,
					height: 216,
					overlay: false,
					autoHide: true,
					bindOptions: {
						position: 'top'
					},
					angle: {
						offset: 35,
						position: 'bottom'
					},
					animation: 'fading'
				};
			}
		},
		methods: {
			onSearchUpdate(query) {
				this.searchQuery = query;
			},
			onFormClick(form) {
				this.$emit('selectForm', form);
			},
			onSearchSubmit() {
				const selectedForm = this.list[0];
				if (selectedForm) {
					this.$emit('selectForm', selectedForm);
				}
			},
			loc(phraseCode) {
				return this.$Bitrix.Loc.getMessage(phraseCode);
			}
		},
		template: `
		<MessengerPopup
			:config="popupConfig"
			:id="POPUP_ID"
			@close="$emit('close')"
		>
			<CrmFormSearch @updateQuery="onSearchUpdate" @submit="onSearchSubmit" />
			<div class="bx-imol-crm-form-popup__list">
				<template v-if="isListEmpty">
					<div class="bx-imol-crm-form-popup__empty">
						{{ loc('IMOL_CONTENT_TEXTAREA_CRM_FORM_POPUP_EMPTY') }}
					</div>
				</template>
				<template v-else>
					<div
						v-for="form in list"
						:key="form.id"
						@click="onFormClick(form)"
						class="bx-imol-crm-form-popup__item"
					>
						<div class="bx-imol-crm-form-popup__item-icon">
							<BIcon :name="OutlineIcons.ARROW_RIGHT_M" />
						</div>
						<span class="bx-imol-crm-form-popup__item-title --ellipsis">{{ form.name }}</span>
					</div>
				</template>
			</div>
		</MessengerPopup>
	`
	};

	// @vue/component
	const CrmForm = {
		name: 'CrmForm',
		components: {
			BIcon: ui_iconSet_api_vue.BIcon,
			CrmFormPopup,
			Spinner: im_v2_component_elements_loader.Spinner
		},
		props: {
			forms: {
				type: Array,
				default: () => []
			},
			isLoading: {
				type: Boolean,
				default: false
			}
		},
		emits: ['open', 'close', 'selectForm'],
		data() {
			return {
				selectorElement: null,
				showPopup: false
			};
		},
		computed: {
			OutlineIcons: () => ui_iconSet_api_vue.Outline,
			SpinnerSize: () => im_v2_component_elements_loader.SpinnerSize,
			SpinnerColor: () => im_v2_component_elements_loader.SpinnerColor
		},
		mounted() {
			this.selectorElement = this.$refs.crmFormButton;
		},
		methods: {
			onClick() {
				if (this.showPopup) {
					this.onPopupClose();
					return;
				}
				this.showPopup = true;
				this.$emit('open');
			},
			onPopupClose() {
				this.showPopup = false;
				this.$emit('close');
			},
			onSelectForm(form) {
				this.$emit('selectForm', form);
				this.onPopupClose();
			},
			loc(phraseCode) {
				return this.$Bitrix.Loc.getMessage(phraseCode);
			}
		},
		template: `
		<span ref="crmFormButton">
			<Spinner
				v-if="isLoading"
				:size="SpinnerSize.XS"
				:color="SpinnerColor.blue"
			/>
			<BIcon
				v-else
				:name="OutlineIcons.CRM_FORM"
				:title="loc('IMOL_CONTENT_TEXTAREA_CRM_FORM')"
				class="bx-imol-textarea-icon"
				:class="{ '--active': showPopup }"
				@click="onClick"
			/>
		</span>
		<CrmFormPopup
			v-if="showPopup && !isLoading"
			:bindElement="selectorElement"
			:forms="forms"
			@selectForm="onSelectForm"
			@close="onPopupClose"
		/>
	`
	};

	const POPUP_ID$3 = 'imol-quick-command-popup';
	const POPUP_CLASSNAME$3 = 'bx-imol-quick-command-popup__container';
	const TITLE_ID = 'imol-quick-command-popup__title';

	// @vue/component
	const QuickCommandPopup = {
		name: 'QuickCommandPopup',
		components: {
			MessengerPopup: im_v2_component_elements_popup.MessengerPopup,
			BIcon: ui_iconSet_api_vue.BIcon
		},
		directives: {
			hint: ui_vue3_directives_hint.hint
		},
		props: {
			bindElement: {
				type: Object,
				required: true
			}
		},
		emits: ['selectCommand', 'close'],
		data() {
			return {
				focusedIndex: 0
			};
		},
		computed: {
			POPUP_ID: () => POPUP_ID$3,
			TITLE_ID: () => TITLE_ID,
			OutlineIcons: () => ui_iconSet_api_vue.Outline,
			commandsWithDescription() {
				const plainCommandItems = Object.values(imopenlines_v2_lib_quickCommand.QuickCommand);
				return plainCommandItems.filter(command => command.descriptionCode);
			},
			hintsConfig() {
				return {
					html: [this.loc('IMOL_CONTENT_TEXTAREA_QUICK_COMMAND_POPUP_HINT_NAVIGATE'), this.loc('IMOL_CONTENT_TEXTAREA_QUICK_COMMAND_POPUP_HINT_SELECT'), this.loc('IMOL_CONTENT_TEXTAREA_QUICK_COMMAND_POPUP_HINT_CLOSE')].join('<br>'),
					position: 'top'
				};
			},
			popupConfig() {
				return {
					bindElement: this.bindElement,
					className: POPUP_CLASSNAME$3,
					width: 550,
					overlay: false,
					closeIcon: false,
					autoHide: true,
					borderRadius: '20px',
					bindOptions: {
						position: 'top'
					},
					angle: {
						offset: 35,
						position: 'bottom'
					},
					animation: 'fading'
				};
			}
		},
		mounted() {
			requestAnimationFrame(() => {
				this.$refs.commandItem?.[this.focusedIndex]?.focus();
			});
		},
		beforeUnmount() {
			const leaveEvent = new MouseEvent('mouseleave');
			this.$refs.hintIcon?.dispatchEvent(leaveEvent);
		},
		methods: {
			focusItem(index) {
				this.focusedIndex = index;
				this.$refs.commandItem[index]?.focus();
			},
			focusNextItem(currentIndex) {
				const items = this.$refs.commandItem ?? [];
				if (items.length === 0) {
					return;
				}
				const nextIndex = (currentIndex + 1) % items.length;
				this.focusItem(nextIndex);
			},
			focusPreviousItem(currentIndex) {
				const items = this.$refs.commandItem ?? [];
				if (items.length === 0) {
					return;
				}
				const previousIndex = (currentIndex - 1 + items.length) % items.length;
				this.focusItem(previousIndex);
			},
			selectItem(commandItem) {
				this.$emit('selectCommand', `${commandItem.command} `, {
					replace: !commandItem.keepText,
					withNewLine: commandItem.keepText ?? false
				});
			},
			updateFocusedIndex(index) {
				this.focusedIndex = index;
			},
			handleKeydown(event, commandItem, index) {
				const selectItemKeys = ['Enter', 'NumpadEnter', 'Space'];
				if (im_v2_lib_utils.Utils.key.isCombination(event, selectItemKeys)) {
					event.preventDefault();
					this.selectItem(commandItem);
					return;
				}
				const focusOnPreviousItemKeys = ['ArrowUp', 'Numpad8', 'Shift+Tab'];
				if (im_v2_lib_utils.Utils.key.isCombination(event, focusOnPreviousItemKeys)) {
					event.preventDefault();
					this.focusPreviousItem(index);
					return;
				}
				const focusOnNextItemKeys = ['ArrowDown', 'Numpad2', 'Tab'];
				if (im_v2_lib_utils.Utils.key.isCombination(event, focusOnNextItemKeys)) {
					event.preventDefault();
					this.focusNextItem(index);
				}
			},
			loc(phraseCode) {
				return this.$Bitrix.Loc.getMessage(phraseCode);
			}
		},
		template: `
		<MessengerPopup
			:config="popupConfig"
			:id="POPUP_ID"
			@close="$emit('close')"
		>
			<div class="bx-imol-quick-command-popup__header">
				<span :id="TITLE_ID">{{ loc('IMOL_CONTENT_TEXTAREA_QUICK_COMMAND_POPUP_TITLE') }}</span>
				<div class="bx-imol-quick-command-popup__header-actions">
					<span ref="hintIcon" v-hint="hintsConfig" class="bx-imol-quick-command-popup__hint-icon">
						<BIcon :name="OutlineIcons.QUESTION" />
					</span>
					<div class="bx-imol-quick-command-popup__close" @click="$emit('close')">
						<BIcon :name="OutlineIcons.CROSS_L" />
					</div>
				</div>
			</div>
			<div
				class="bx-imol-quick-command-popup__list"
				role="menu"
				:aria-labelledby="TITLE_ID"
			>
				<div
					v-for="(commandItem, index) in commandsWithDescription"
					:key="commandItem.id"
					:tabindex="index === focusedIndex ? 0 : -1"
					ref="commandItem"
					role="menuitem"
					class="bx-imol-quick-command-popup__item"
					@click="selectItem(commandItem)"
					@focus="updateFocusedIndex(index)"
					@keydown="handleKeydown($event, commandItem, index)"
				>
					<span class="bx-imol-quick-command-popup__item-command">{{ commandItem.command }}</span>
					<span
						class="bx-imol-quick-command-popup__item-description --ellipsis"
						:title="loc(commandItem.descriptionCode)"
					>
						{{ loc(commandItem.descriptionCode) }}
					</span>
				</div>
			</div>
		</MessengerPopup>
	`
	};

	// @vue/component
	const QuickCommand = {
		name: 'QuickCommand',
		components: {
			BIcon: ui_iconSet_api_vue.BIcon,
			QuickCommandPopup
		},
		emits: ['selectCommand'],
		data() {
			return {
				selectorElement: null,
				showPopup: false
			};
		},
		computed: {
			OutlineIcons: () => ui_iconSet_api_vue.Outline
		},
		mounted() {
			this.selectorElement = this.$refs.quickCommandButton;
		},
		methods: {
			togglePopup() {
				this.showPopup = !this.showPopup;
			},
			closePopup() {
				this.showPopup = false;
			},
			selectCommandAndClosePopup(text, options) {
				this.closePopup();
				this.$nextTick(() => {
					this.$emit('selectCommand', text, options);
				});
			},
			loc(phraseCode) {
				return this.$Bitrix.Loc.getMessage(phraseCode);
			}
		},
		template: `
		<span ref="quickCommandButton">
			<BIcon
				:name="OutlineIcons.COMMANDS"
				:title="loc('IMOL_CONTENT_TEXTAREA_QUICK_COMMAND')"
				class="bx-imol-textarea-icon"
				:class="{ '--active': showPopup }"
				@click="togglePopup"
			/>
		</span>
		<QuickCommandPopup
			v-if="showPopup"
			:bindElement="selectorElement"
			@selectCommand="selectCommandAndClosePopup"
			@close="closePopup"
		/>
	`
	};

	// @vue/component
	const QuickReplySearch = {
		name: 'QuickReplySearch',
		components: {
			BIcon: ui_iconSet_api_vue.BIcon,
			BInput: ui_system_input_vue.BInput
		},
		props: {
			manageUrl: {
				type: String,
				default: ''
			},
			permissions: {
				type: Object,
				default: () => ({
					canView: false,
					canCreate: false
				})
			}
		},
		emits: ['queryChange', 'add'],
		data() {
			return {
				query: ''
			};
		},
		computed: {
			OutlineIcons: () => ui_iconSet_api_vue.Outline,
			InputSize: () => ui_system_input_vue.InputSize,
			InputDesign: () => ui_system_input_vue.InputDesign,
			hasQuery() {
				return this.query !== '';
			}
		},
		watch: {
			query(value) {
				this.$emit('queryChange', value);
			}
		},
		methods: {
			clearQuery() {
				this.query = '';
			},
			openManagePage() {
				window.open(this.manageUrl, '_blank', 'noopener');
			},
			loc(phraseCode) {
				return this.$Bitrix.Loc.getMessage(phraseCode);
			}
		},
		template: `
		<div class="bx-imol-quick-reply-popup__search-row">
			<div class="bx-imol-quick-reply-popup__search">
				<BInput
					v-model="query"
					:design="InputDesign.LightGrey"
					:size="InputSize.Md"
					:placeholder="loc('IMOL_CONTENT_TEXTAREA_QUICK_REPLY_POPUP_SEARCH_PLACEHOLDER')"
					:withClear="hasQuery"
					@clear="clearQuery"
				/>
			</div>
			<div class="bx-imol-quick-reply-popup__search-actions">
				<div
					v-if="permissions.canCreate"
					class="bx-imol-quick-reply-popup__action-button"
					@click="$emit('add')"
				>
					<BIcon :name="OutlineIcons.PLUS_M" />
				</div>
				<BIcon
					v-if="manageUrl"
					:name="OutlineIcons.SETTINGS"
					class="--hoverable"
					@click="openManagePage"
				/>
			</div>
		</div>
	`
	};

	const SCROLL_LOAD_OFFSET = 100;

	// @vue/component
	const QuickReplyList = {
		name: 'QuickReplyList',
		components: {
			BIcon: ui_iconSet_api_vue.BIcon,
			ScrollWithGradient: im_v2_component_elements_scrollWithGradient.ScrollWithGradient,
			Spinner: im_v2_component_elements_loader.Spinner
		},
		props: {
			replies: {
				type: Array,
				default: () => []
			},
			highlightedId: {
				type: Number,
				default: 0
			},
			isLoadingNextPage: {
				type: Boolean,
				default: false
			},
			hasNextPage: {
				type: Boolean,
				default: false
			}
		},
		emits: ['select', 'edit', 'loadNextPage'],
		computed: {
			OutlineIcons: () => ui_iconSet_api_vue.Outline,
			SpinnerSize: () => im_v2_component_elements_loader.SpinnerSize,
			SpinnerColor: () => im_v2_component_elements_loader.SpinnerColor,
			isEmpty() {
				return this.replies.length === 0;
			}
		},
		methods: {
			onScroll(event) {
				if (!this.hasNextPage || this.isLoadingNextPage) {
					return;
				}
				const el = event.target;
				const remaining = el.scrollHeight - el.scrollTop - el.clientHeight;
				if (remaining <= SCROLL_LOAD_OFFSET) {
					this.$emit('loadNextPage');
				}
			},
			loc(phraseCode) {
				return this.$Bitrix.Loc.getMessage(phraseCode);
			}
		},
		template: `
		<ScrollWithGradient class="bx-imol-quick-reply-popup__list" @scroll="onScroll">
			<div v-if="isEmpty" class="bx-imol-quick-reply-popup__empty">
				{{ loc('IMOL_CONTENT_TEXTAREA_QUICK_REPLY_POPUP_EMPTY') }}
			</div>
			<template v-else>
				<div
					v-for="reply in replies"
					:key="reply.id"
					:class="{ '--highlighted': reply.id === highlightedId }"
					class="bx-imol-quick-reply-popup__item"
					data-testid="quick-reply-list-item"
					@click="$emit('select', reply)"
				>
					<span class="bx-imol-quick-reply-popup__item-text --ellipsis">{{ reply.name || reply.text }}</span>
					<BIcon
						v-if="reply.canEdit"
						:name="OutlineIcons.EDIT_L"
						class="bx-imol-quick-reply-popup__item-edit"
						data-testid="quick-reply-list-item-edit"
						@click.stop="$emit('edit', reply)"
					/>
				</div>
			</template>
			<Spinner
				v-if="isLoadingNextPage"
				:size="SpinnerSize.XS"
				:color="SpinnerColor.grey"
				class="bx-imol-quick-reply-popup__list-loader"
			/>
		</ScrollWithGradient>
	`
	};

	const TEXTAREA_ROWS_COUNT = 4;
	const MAX_TEXT_LENGTH = 10000;
	const SECTION_MENU_ID = 'imol-quick-reply-section-menu';

	// @vue/component
	const QuickReplyCreateForm = {
		name: 'QuickReplyCreateForm',
		components: {
			Chip: ui_system_chip_vue.Chip,
			UiButton: ui_vue3_components_button.Button
		},
		inject: ['disableAutoHide', 'enableAutoHide'],
		props: {
			sections: {
				type: Array,
				default: () => []
			},
			editReply: {
				type: Object,
				default: null
			},
			defaultSectionId: {
				type: Number,
				default: imopenlines_v2_lib_quickReply.ALL_SECTIONS_ID
			},
			isSaving: {
				type: Boolean,
				default: false
			}
		},
		emits: ['close', 'save'],
		data() {
			return {
				text: this.editReply?.text ?? '',
				selectedSectionId: this.editReply?.sectionId ?? this.defaultSectionId
			};
		},
		computed: {
			ChipDesign: () => ui_system_chip_vue.ChipDesign,
			ChipSize: () => ui_system_chip_vue.ChipSize,
			AirButtonStyle: () => ui_vue3_components_button.AirButtonStyle,
			ButtonSize: () => ui_vue3_components_button.ButtonSize,
			TEXTAREA_ROWS_COUNT: () => TEXTAREA_ROWS_COUNT,
			MAX_TEXT_LENGTH: () => MAX_TEXT_LENGTH,
			isEditMode() {
				return this.editReply !== null;
			},
			selectedSectionName() {
				const selectedSection = this.sections.find(section => section.id === this.selectedSectionId);
				return selectedSection?.name ?? '';
			},
			sectionLabel() {
				return this.isEditMode ? this.loc('IMOL_CONTENT_TEXTAREA_QUICK_REPLY_EDIT_SECTION_LABEL') : this.loc('IMOL_CONTENT_TEXTAREA_QUICK_REPLY_CREATE_SECTION_LABEL');
			},
			saveButtonText() {
				return this.isEditMode ? this.loc('IMOL_CONTENT_TEXTAREA_QUICK_REPLY_EDIT_SAVE') : this.loc('IMOL_CONTENT_TEXTAREA_QUICK_REPLY_CREATE_SAVE');
			},
			canSave() {
				return !this.isSaving && this.text.trim().length > 0;
			}
		},
		mounted() {
			const replyInput = this.$refs.replyInput;
			replyInput.focus();
			if (this.isEditMode) {
				const cursorEndPosition = replyInput.value.length;
				replyInput.setSelectionRange(cursorEndPosition, cursorEndPosition);
			}
		},
		beforeUnmount() {
			this.sectionMenu?.destroy();
		},
		methods: {
			openSectionMenu() {
				this.disableAutoHide();
				this.sectionMenu = main_popup.MenuManager.create({
					id: SECTION_MENU_ID,
					bindElement: this.$refs.sectionSelector.$el,
					bindOptions: {
						position: 'bottom'
					},
					offsetTop: 4,
					items: this.sections.map(section => ({
						text: section.name,
						onclick: () => {
							this.selectedSectionId = section.id;
							this.sectionMenu.close();
						}
					})),
					events: {
						onClose: () => {
							this.sectionMenu.destroy();
							this.sectionMenu = null;
							this.enableAutoHide();
						}
					}
				});
				this.sectionMenu.show();
			},
			onSave() {
				if (!this.canSave) {
					return;
				}
				this.$emit('save', {
					id: this.editReply?.id ?? 0,
					text: this.text.trim(),
					sectionId: this.selectedSectionId
				});
			},
			onClose() {
				this.$emit('close');
			},
			loc(phraseCode) {
				return this.$Bitrix.Loc.getMessage(phraseCode);
			}
		},
		template: `
		<div class="bx-imol-quick-reply-create">
			<div class="bx-imol-quick-reply-create__section-row">
				<span class="bx-imol-quick-reply-create__section-label">
					{{ sectionLabel }}
				</span>
				<Chip
					ref="sectionSelector"
					:text="selectedSectionName"
					:size="ChipSize.Sm"
					:design="ChipDesign.Outline"
					:dropdown="true"
					@click="openSectionMenu"
				/>
			</div>
			<div class="bx-imol-quick-reply-create__divider"></div>
			<div class="bx-imol-quick-reply-create__input">
				<textarea
					ref="replyInput"
					v-model="text"
					:placeholder="loc('IMOL_CONTENT_TEXTAREA_QUICK_REPLY_CREATE_PLACEHOLDER')"
					:rows="TEXTAREA_ROWS_COUNT"
					:maxlength="MAX_TEXT_LENGTH"
					class="bx-imol-quick-reply-create__textarea"
				/>
			</div>
			<div class="bx-imol-quick-reply-create__actions">
				<UiButton
					:text="loc('IMOL_CONTENT_TEXTAREA_QUICK_REPLY_FORM_CLOSE')"
					:style="AirButtonStyle.PLAIN"
					:size="ButtonSize.MEDIUM"
					@click="onClose"
				/>
				<UiButton
					:text="saveButtonText"
					:style="AirButtonStyle.FILLED"
					:size="ButtonSize.MEDIUM"
					:disabled="!canSave"
					:loading="isSaving"
					@click="onSave"
				/>
			</div>
		</div>
	`
	};

	const SUCCESS_DISPLAY_TIME = 3000;

	// @vue/component
	const QuickReplySuccess = {
		name: 'QuickReplySuccess',
		components: {
			BIcon: ui_iconSet_api_vue.BIcon
		},
		props: {
			isSaving: {
				type: Boolean,
				default: false
			},
			isEdit: {
				type: Boolean,
				default: false
			}
		},
		emits: ['hide'],
		data() {
			return {
				message: ''
			};
		},
		computed: {
			OutlineIcons: () => ui_iconSet_api_vue.Outline
		},
		watch: {
			isSaving(newVal, oldVal) {
				const savingFinished = oldVal && !newVal;
				if (!savingFinished) {
					return;
				}
				this.message = this.isEdit ? this.loc('IMOL_CONTENT_TEXTAREA_QUICK_REPLY_SUCCESS_UPDATED') : this.loc('IMOL_CONTENT_TEXTAREA_QUICK_REPLY_SUCCESS_ADDED');
				this.hideDelay.start(() => {
					this.message = '';
					this.$emit('hide');
				});
			}
		},
		created() {
			this.hideDelay = imopenlines_v2_lib_utils.useDelay(SUCCESS_DISPLAY_TIME);
		},
		beforeUnmount() {
			this.hideDelay.stop();
		},
		methods: {
			loc(phraseCode) {
				return this.$Bitrix.Loc.getMessage(phraseCode);
			}
		},
		template: `
		<div v-if="message" class="bx-imol-quick-reply-popup__success">
			<BIcon :name="OutlineIcons.CHECK_M" />
			<span>{{ message }}</span>
		</div>
	`
	};

	// @vue/component
	const QuickReplyFilters = {
		name: 'QuickReplyFilters',
		components: {
			Chip: ui_system_chip_vue.Chip
		},
		directives: {
			horizontalScroll: im_v2_lib_directives.horizontalScroll
		},
		props: {
			sections: {
				type: Array,
				default: () => []
			},
			activeSectionId: {
				type: Number,
				default: imopenlines_v2_lib_quickReply.ALL_SECTIONS_ID
			}
		},
		emits: ['select'],
		computed: {
			ChipSize: () => ui_system_chip_vue.ChipSize
		},
		methods: {
			getChipDesign(sectionId) {
				return sectionId === this.activeSectionId ? ui_system_chip_vue.ChipDesign.OutlineAccent : ui_system_chip_vue.ChipDesign.Outline;
			}
		},
		template: `
		<div v-horizontal-scroll class="bx-imol-quick-reply-popup__filters">
			<Chip
				v-for="section in sections"
				:key="section.id"
				:size="ChipSize.Sm"
				:design="getChipDesign(section.id)"
				:text="section.name"
				:rounded="true"
				@click="$emit('select', section.id)"
			/>
		</div>
	`
	};

	const POPUP_ID$2 = 'imol-quick-reply-popup';
	const POPUP_CLASSNAME$2 = 'bx-imol-quick-reply-popup__container';

	// @vue/component
	const QuickReplyPopup = {
		name: 'QuickReplyPopup',
		components: {
			MessengerPopup: im_v2_component_elements_popup.MessengerPopup,
			BIcon: ui_iconSet_api_vue.BIcon,
			QuickReplySearch,
			QuickReplyList,
			QuickReplyCreateForm,
			QuickReplySuccess,
			QuickReplyFilters
		},
		props: {
			bindElement: {
				type: Object,
				required: true
			},
			filteredReplies: {
				type: Array,
				default: () => []
			},
			sections: {
				type: Array,
				default: () => []
			},
			activeSectionId: {
				type: Number,
				default: imopenlines_v2_lib_quickReply.ALL_SECTIONS_ID
			},
			isSaving: {
				type: Boolean,
				default: false
			},
			isLoadingNextPage: {
				type: Boolean,
				default: false
			},
			hasNextPage: {
				type: Boolean,
				default: false
			},
			highlightedReplyId: {
				type: Number,
				default: 0
			},
			savedAsEdit: {
				type: Boolean,
				default: false
			},
			isFormOpen: {
				type: Boolean,
				default: false
			},
			editingReply: {
				type: Object,
				default: null
			},
			manageUrl: {
				type: String,
				default: ''
			},
			permissions: {
				type: Object,
				default: () => ({
					canCreate: false
				})
			}
		},
		emits: ['close', 'select', 'queryChange', 'loadNextPage', 'filter', 'save', 'successHide', 'replyAdd', 'replyEdit', 'formClose'],
		computed: {
			POPUP_ID: () => POPUP_ID$2,
			OutlineIcons: () => ui_iconSet_api_vue.Outline,
			popupConfig() {
				return {
					bindElement: this.bindElement,
					className: POPUP_CLASSNAME$2,
					width: 450,
					height: 350,
					overlay: false,
					closeIcon: false,
					autoHide: true,
					focusTrap: {
						restoreFocus: false
					},
					borderRadius: '20px',
					bindOptions: {
						position: 'top'
					},
					angle: {
						offset: 35,
						position: 'bottom'
					},
					animation: 'fading'
				};
			}
		},
		methods: {
			saveForm(data) {
				this.$emit('save', data);
			},
			loc(phraseCode) {
				return this.$Bitrix.Loc.getMessage(phraseCode);
			}
		},
		template: `
		<MessengerPopup
			:config="popupConfig"
			:id="POPUP_ID"
			@close="$emit('close')"
		>
			<div class="bx-imol-quick-reply-popup__header">
				<span>{{ loc('IMOL_CONTENT_TEXTAREA_QUICK_REPLY_POPUP_TITLE') }}</span>
				<div class="bx-imol-quick-reply-popup__close" @click="$emit('close')">
					<BIcon :name="OutlineIcons.CROSS_L" />
				</div>
			</div>
			<template v-if="isFormOpen">
				<QuickReplyCreateForm
					:sections="sections"
					:editReply="editingReply"
					:defaultSectionId="activeSectionId"
					:isSaving="isSaving"
					@close="$emit('formClose')"
					@save="saveForm"
				/>
			</template>
			<template v-else>
				<QuickReplySuccess :isSaving="isSaving" :isEdit="savedAsEdit" @hide="$emit('successHide')" />
				<QuickReplyFilters
					:sections="sections"
					:activeSectionId="activeSectionId"
					@select="$emit('filter', $event)"
				/>
				<QuickReplySearch
					:manageUrl="manageUrl"
					:permissions="permissions"
					@queryChange="$emit('queryChange', $event)"
					@add="$emit('replyAdd')"
				/>
				<QuickReplyList
					:replies="filteredReplies"
					:highlightedId="highlightedReplyId"
					:isLoadingNextPage="isLoadingNextPage"
					:hasNextPage="hasNextPage"
					@select="$emit('select', $event)"
					@edit="$emit('replyEdit', $event)"
					@loadNextPage="$emit('loadNextPage')"
				/>
			</template>
		</MessengerPopup>
	`
	};

	const SEARCH_DEBOUNCE_MS = 400;

	// @vue/component
	const QuickReply = {
		name: 'QuickReply',
		components: {
			BIcon: ui_iconSet_api_vue.BIcon,
			QuickReplyPopup,
			Spinner: im_v2_component_elements_loader.Spinner
		},
		props: {
			dialogId: {
				type: String,
				required: true
			}
		},
		emits: ['selectReply'],
		data() {
			return {
				selectorElement: null,
				isPopupOpen: false,
				isInitialLoading: false,
				highlightedReplyId: 0,
				savedAsEdit: false,
				isFormOpen: false,
				editingReply: null,
				filter: {
					searchQuery: '',
					activeSectionId: imopenlines_v2_lib_quickReply.ALL_SECTIONS_ID
				},
				status: {
					isSaving: false,
					isLoadingNextPage: false
				}
			};
		},
		computed: {
			OutlineIcons: () => ui_iconSet_api_vue.Outline,
			SpinnerSize: () => im_v2_component_elements_loader.SpinnerSize,
			SpinnerColor: () => im_v2_component_elements_loader.SpinnerColor,
			replies() {
				return this.$store.getters['openLines/quickReply/getList']();
			},
			filteredReplies() {
				const hasSectionFilter = this.filter.activeSectionId !== imopenlines_v2_lib_quickReply.ALL_SECTIONS_ID;
				const query = this.filter.searchQuery.toLowerCase();
				const hasFilledQuery = query !== '';
				return this.replies.filter(reply => {
					const isOutOfSection = reply.sectionId !== this.filter.activeSectionId;
					if (hasSectionFilter && isOutOfSection) {
						return false;
					}
					if (hasFilledQuery) {
						return (reply.name || '').toLowerCase().includes(query) || (reply.text || '').toLowerCase().includes(query);
					}
					return true;
				});
			},
			sections() {
				const rawSections = this.$store.getters['openLines/quickReply/getSections']();
				const allSection = {
					id: imopenlines_v2_lib_quickReply.ALL_SECTIONS_ID,
					name: this.loc('IMOL_CONTENT_TEXTAREA_QUICK_REPLY_SECTION_ALL'),
					code: ''
				};
				return [allSection, ...rawSections];
			},
			isPopupOpenAndLoaded() {
				return this.isPopupOpen && !this.isInitialLoading;
			},
			hasNextPage() {
				return this.$store.getters['openLines/quickReply/hasNextPage']();
			},
			manageUrl() {
				return this.$store.getters['openLines/quickReply/getManageUrl']();
			},
			permissions() {
				return this.$store.getters['openLines/quickReply/getPermissions']();
			}
		},
		created() {
			this.quickReplyManager = imopenlines_v2_lib_quickReply.QuickReplyManager.getInstance();
			this.runServerSearch = main_core.Runtime.debounce(this.serverSearch, SEARCH_DEBOUNCE_MS, this);
		},
		mounted() {
			this.selectorElement = this.$refs.quickReplyButton;
		},
		methods: {
			togglePopup() {
				this.isPopupOpen = !this.isPopupOpen;
				if (this.isPopupOpen && this.quickReplyManager.hasStaleCache(this.dialogId)) {
					void this.loadInitial();
				}
			},
			onPopupClose() {
				this.isPopupOpen = false;
				this.isFormOpen = false;
				this.editingReply = null;
				this.highlightedReplyId = 0;
				this.resetSearchState();
			},
			resetSearchState() {
				if (this.filter.searchQuery === '') {
					return;
				}
				this.filter.searchQuery = '';
				void this.quickReplyManager.search(this.dialogId, '');
			},
			async loadInitial() {
				await imopenlines_v2_lib_utils.runActionWithLoading(this, 'isInitialLoading', () => {
					return this.quickReplyManager.loadList(this.dialogId, {
						search: '',
						sectionId: imopenlines_v2_lib_quickReply.ALL_SECTIONS_ID
					});
				});
			},
			async onLoadNextPage() {
				if (this.status.isLoadingNextPage) {
					return;
				}
				await imopenlines_v2_lib_utils.runActionWithLoading(this.status, 'isLoadingNextPage', () => {
					return this.quickReplyManager.loadNextPage(this.dialogId);
				});
			},
			onQueryChange(query) {
				this.filter.searchQuery = query;
				this.runServerSearch(query);
			},
			async serverSearch(query) {
				if (!this.isPopupOpen) {
					return;
				}
				await this.quickReplyManager.search(this.dialogId, query);
			},
			async onSave(data) {
				const isEdit = data.id > 0;
				await imopenlines_v2_lib_utils.runActionWithLoading(this.status, 'isSaving', async () => {
					const savedReply = await this.quickReplyManager.save(this.dialogId, data);
					if (savedReply) {
						this.highlightedReplyId = savedReply.id;
						this.savedAsEdit = isEdit;
						this.isFormOpen = false;
						this.editingReply = null;
					}
					return savedReply;
				});
			},
			onReplyAdd() {
				this.editingReply = null;
				this.isFormOpen = true;
			},
			onReplyEdit(reply) {
				this.editingReply = reply;
				this.isFormOpen = true;
			},
			onFormClose() {
				this.isFormOpen = false;
				this.editingReply = null;
			},
			async onFilterBySection(sectionId) {
				this.filter.activeSectionId = sectionId;
				await this.quickReplyManager.loadList(this.dialogId, {
					sectionId
				});
			},
			onReplySelect(reply) {
				this.quickReplyManager.selectReply(this.dialogId, reply);
				this.$emit('selectReply', reply.text);
				this.isPopupOpen = false;
				this.highlightedReplyId = 0;
				this.resetSearchState();
			},
			onSuccessHide() {
				this.highlightedReplyId = 0;
			},
			loc(phraseCode) {
				return this.$Bitrix.Loc.getMessage(phraseCode);
			}
		},
		template: `
		<span ref="quickReplyButton">
			<Spinner
				v-if="isInitialLoading"
				:size="SpinnerSize.XS"
				:color="SpinnerColor.blue"
			/>
			<BIcon
				v-else
				:name="OutlineIcons.STRESS"
				:class="{ '--active': isPopupOpen }"
				:title="loc('IMOL_CONTENT_TEXTAREA_QUICK_REPLY')"
				class="bx-imol-textarea-icon"
				data-testid="quick-reply-toggle"
				@click="togglePopup"
			/>
		</span>
		<QuickReplyPopup
			v-if="isPopupOpenAndLoaded"
			:bindElement="selectorElement"
			:filteredReplies="filteredReplies"
			:sections="sections"
			:activeSectionId="filter.activeSectionId"
			:isSaving="status.isSaving"
			:isLoadingNextPage="status.isLoadingNextPage"
			:hasNextPage="hasNextPage"
			:highlightedReplyId="highlightedReplyId"
			:savedAsEdit="savedAsEdit"
			:isFormOpen="isFormOpen"
			:editingReply="editingReply"
			:manageUrl="manageUrl"
			:permissions="permissions"
			@select="onReplySelect"
			@queryChange="onQueryChange"
			@loadNextPage="onLoadNextPage"
			@filter="onFilterBySection"
			@save="onSave"
			@successHide="onSuccessHide"
			@close="onPopupClose"
			@replyAdd="onReplyAdd"
			@replyEdit="onReplyEdit"
			@formClose="onFormClose"
		/>
	`
	};

	const settings$1 = main_core.Extension.getSettings('imopenlines.v2.component.content.openlines');
	const SALES_HUB_URL = settings$1.get('salesHubUrl');
	const SALES_CENTER_PARAMS = settings$1.get('salesCenterParams');

	// @vue/component
	const SalesCenter = {
		name: 'SalesCenter',
		components: {
			BIcon: ui_iconSet_api_vue.BIcon
		},
		props: {
			dialogId: {
				type: String,
				required: true
			}
		},
		computed: {
			OutlineIcons: () => ui_iconSet_api_core.Outline,
			sessionId() {
				const currentSession = this.$store.getters['openLines/currentSession/getByDialogId'](this.dialogId);
				return currentSession?.sessionId?.toString() ?? '';
			},
			dealId() {
				const crmData = this.$store.getters['openLines/crm/getByDialogId'](this.dialogId);
				return crmData?.dealId?.toString() ?? '';
			}
		},
		methods: {
			buildSalesCenterUrl(dialogId, sessionId, dealId) {
				const params = new URLSearchParams();
				params.set('dialogId', dialogId);
				params.set('sessionId', sessionId.toString());
				params.set('ownerId', dealId.toString());
				for (const [key, value] of Object.entries(SALES_CENTER_PARAMS)) {
					params.set(key, value);
				}
				return `${SALES_HUB_URL}?${params.toString()}`;
			},
			openSalesCenter() {
				const url = this.buildSalesCenterUrl(this.dialogId, this.sessionId, this.dealId);
				BX.SidePanel.Instance.open(url, {
					allowChangeHistory: false,
					width: 1140
				});
			},
			loc(phraseCode) {
				return this.$Bitrix.Loc.getMessage(phraseCode);
			}
		},
		template: `
		<button
			class="bx-imol-textarea-sales-center"
			:title="loc('IMOL_CONTENT_TEXTAREA_SALES_CENTER_DESCRIPTION')"
			@click="openSalesCenter"
		>
			<BIcon :name="OutlineIcons.MONEY" />
			<span class="bx-imol-textarea-sales-center__text">
				{{ loc('IMOL_CONTENT_TEXTAREA_SALES_CENTER_TITLE') }}
			</span>
		</button>
	`
	};

	const POPUP_ID$1 = 'imol-silent-mode-popup';
	const POPUP_CLASSNAME$1 = 'bx-imol-silent-mode-popup__container';

	// @vue/component
	const SilentModePopup = {
		name: 'SilentModePopup',
		components: {
			MessengerPopup: im_v2_component_elements_popup.MessengerPopup
		},
		props: {
			bindElement: {
				type: Object,
				required: true
			}
		},
		emits: ['close'],
		computed: {
			POPUP_ID: () => POPUP_ID$1,
			popupConfig() {
				return {
					bindElement: this.bindElement,
					className: POPUP_CLASSNAME$1,
					offsetTop: -5,
					width: 340,
					overlay: false,
					autoHide: true,
					bindOptions: {
						position: 'top'
					},
					angle: {
						offset: 35,
						position: 'bottom'
					},
					animation: 'fading'
				};
			}
		},
		methods: {
			loc(phraseCode) {
				return this.$Bitrix.Loc.getMessage(phraseCode);
			}
		},
		template: `
		<MessengerPopup
			:config="popupConfig"
			:id="POPUP_ID"
			@close="$emit('close')"
		>
			<div class="bx-imol-silent-mode-popup__title">
				{{ loc('IMOL_CONTENT_TEXTAREA_HIDDEN_MODE_POPUP_TITLE') }}
			</div>
			<div class="bx-imol-silent-mode-popup__description">
				{{ loc('IMOL_CONTENT_TEXTAREA_HIDDEN_MODE_POPUP_DESCRIPTION') }}
			</div>
		</MessengerPopup>
	`
	};

	const POPUP_SHOW_DELAY = 600;

	// @vue/component
	const SilentMode = {
		name: 'SilentMode',
		components: {
			BIcon: ui_iconSet_api_vue.BIcon,
			SilentModePopup,
			Spinner: im_v2_component_elements_loader.Spinner
		},
		props: {
			dialogId: {
				type: String,
				required: true
			},
			isActive: {
				type: Boolean,
				required: true
			},
			isLoading: {
				type: Boolean,
				default: false
			}
		},
		emits: ['toggle'],
		data() {
			return {
				selectorElement: null,
				showPopup: false
			};
		},
		computed: {
			OutlineIcons: () => ui_iconSet_api_vue.Outline,
			SpinnerSize: () => im_v2_component_elements_loader.SpinnerSize,
			SpinnerColor: () => im_v2_component_elements_loader.SpinnerColor
		},
		created() {
			this.delayedPopup = imopenlines_v2_lib_utils.useDelay(POPUP_SHOW_DELAY);
			this.onBeforeAddMessageToModel = this.onBeforeAddMessageToModel.bind(this);
			main_core_events.EventEmitter.subscribe(im_v2_const.EventType.sending.onBeforeAddMessageToModel, this.onBeforeAddMessageToModel);
		},
		mounted() {
			this.selectorElement = this.$refs.silentModeButton;
		},
		beforeUnmount() {
			this.delayedPopup.stop();
			main_core_events.EventEmitter.unsubscribe(im_v2_const.EventType.sending.onBeforeAddMessageToModel, this.onBeforeAddMessageToModel);
		},
		methods: {
			onToggle() {
				if (this.isLoading) {
					return;
				}
				this.$emit('toggle');
			},
			onPopupOpen() {
				const shouldShowPopup = this.isActive && !this.isLoading;
				if (shouldShowPopup) {
					this.delayedPopup.start(() => {
						this.showPopup = true;
					});
				}
			},
			onPopupClose() {
				this.delayedPopup.stop();
				this.showPopup = false;
			},
			onBeforeAddMessageToModel(event) {
				const {
					dialogId
				} = event.getData();
				if (dialogId !== this.dialogId) {
					return null;
				}
				if (!this.isActive) {
					return null;
				}
				return {
					componentId: imopenlines_v2_const.OpenLinesMessageComponent.HiddenMessage
				};
			}
		},
		template: `
		<span
			ref="silentModeButton"
			@mouseenter="onPopupOpen"
			@mouseleave="onPopupClose"
		>
			<Spinner
				v-if="isLoading"
				:size="SpinnerSize.XS"
				:color="SpinnerColor.blue"
			/>
			<BIcon
				v-else
				:name="OutlineIcons.CROSSED_EYE"
				class="bx-imol-textarea-icon"
				:class="{ '--active': isActive }"
				@click="onToggle"
			/>
		</span>
		<SilentModePopup
			v-if="showPopup"
			:bindElement="selectorElement"
			@close="onPopupClose"
		/>
	`
	};

	const POPUP_ID = 'imol-marketplace-links-popup';
	const POPUP_CLASSNAME = 'bx-imol-marketplace-links-popup__container';
	const settings = main_core.Extension.getSettings('imopenlines.v2.component.content.openlines');
	const BOTS_CATEGORY_URL = settings.get('marketplaceBotsUrl');
	const APPS_CATEGORY_URL = settings.get('marketplaceAppsUrl');
	// @vue/component
	const MarketplaceLinksPopup = {
		name: 'MarketplaceLinksPopup',
		components: {
			MessengerPopup: im_v2_component_elements_popup.MessengerPopup
		},
		props: {
			bindElement: {
				type: Object,
				required: true
			}
		},
		emits: ['close'],
		computed: {
			POPUP_ID: () => POPUP_ID,
			items() {
				return [{
					title: this.loc('IMOL_CONTENT_TEXTAREA_MARKETPLACE_BOTS'),
					url: BOTS_CATEGORY_URL
				}, {
					title: this.loc('IMOL_CONTENT_TEXTAREA_MARKETPLACE_APPS'),
					url: APPS_CATEGORY_URL
				}];
			},
			popupConfig() {
				return {
					bindElement: this.bindElement,
					className: POPUP_CLASSNAME,
					offsetTop: -5,
					offsetLeft: 14,
					width: 260,
					overlay: false,
					autoHide: true,
					bindOptions: {
						position: 'top'
					},
					angle: {
						offset: 14,
						position: 'bottom'
					},
					animation: 'fading'
				};
			}
		},
		methods: {
			openLinkInSlider(item) {
				BX.SidePanel.Instance.open(item.url);
				this.$emit('close');
			},
			loc(phraseCode) {
				return this.$Bitrix.Loc.getMessage(phraseCode);
			}
		},
		template: `
		<MessengerPopup
			:config="popupConfig"
			:id="POPUP_ID"
			@close="$emit('close')"
		>
			<div class="bx-imol-marketplace-links-popup__list">
				<div
					v-for="item in items"
					:key="item.url"
					class="bx-imol-marketplace-links-popup__item"
					:title="item.title"
					@click="openLinkInSlider(item)"
				>
					{{ item.title }}
				</div>
			</div>
		</MessengerPopup>
	`
	};

	// @vue/component
	const MarketplaceLinks = {
		name: 'MarketplaceLinks',
		components: {
			BIcon: ui_iconSet_api_vue.BIcon,
			MarketplaceLinksPopup
		},
		data() {
			return {
				selectorElement: null,
				isPopupOpen: false
			};
		},
		computed: {
			OutlineIcons: () => ui_iconSet_api_vue.Outline
		},
		mounted() {
			this.selectorElement = this.$refs.marketplaceLinksButton;
		},
		methods: {
			togglePopup() {
				this.isPopupOpen = !this.isPopupOpen;
			},
			onPopupClose() {
				this.isPopupOpen = false;
			},
			loc(phraseCode) {
				return this.$Bitrix.Loc.getMessage(phraseCode);
			}
		},
		template: `
		<span ref="marketplaceLinksButton">
			<BIcon
				:name="OutlineIcons.BROWSER"
				:class="{ '--active': isPopupOpen }"
				:title="loc('IMOL_CONTENT_TEXTAREA_MARKETPLACE')"
				class="bx-imol-textarea-icon"
				@click="togglePopup"
			/>
		</span>
		<MarketplaceLinksPopup
			v-if="isPopupOpen"
			:bindElement="selectorElement"
			@close="onPopupClose"
		/>
	`
	};

	// @vue/component
	const ToolbarButtons = {
		name: 'ToolbarButtons',
		components: {
			SilentMode,
			SalesCenter,
			CrmForm,
			QuickReply,
			MarketplaceLinks,
			QuickCommand
		},
		props: {
			dialogId: {
				type: String,
				required: true
			}
		},
		data() {
			return {
				crmForms: [],
				isCrmFormsLoading: false,
				isSilentModeLoading: false
			};
		},
		computed: {
			isSilentModeActive() {
				return this.toolbarButtonsManager.getSilentModeStatus(this.dialogId);
			},
			chatId() {
				return this.$store.getters['chats/get'](this.dialogId, true).chatId;
			}
		},
		created() {
			this.toolbarButtonsManager = new imopenlines_v2_lib_toolbarButtons.ToolbarButtonsManager(this.$store, this.dialogId);
		},
		beforeUnmount() {
			this.toolbarButtonsManager.destroy();
		},
		methods: {
			async onSilentModeToggle() {
				await imopenlines_v2_lib_utils.runActionWithLoading(this, 'isSilentModeLoading', () => {
					return this.toolbarButtonsManager.toggleSilentMode(this.dialogId);
				});
			},
			async onCrmFormOpen() {
				this.crmForms = await imopenlines_v2_lib_utils.runActionWithLoading(this, 'isCrmFormsLoading', () => {
					return this.toolbarButtonsManager.loadCrmForms();
				});
			},
			async onCrmFormSelect(form) {
				await imopenlines_v2_lib_utils.runActionWithLoading(this, 'isCrmFormsLoading', () => {
					return this.toolbarButtonsManager.sendCrmForm(this.dialogId, form);
				});
			},
			onQuickReplySelect(text) {
				im_public.Messenger.textarea.insertText(this.chatId, text);
			},
			onQuickCommandSelect(text, options) {
				im_public.Messenger.textarea.insertText(this.chatId, text, options);
			}
		},
		template: `
		<div class="bx-imol-textarea-buttons">
			<CrmForm
				:forms="crmForms"
				:isLoading="isCrmFormsLoading"
				@open="onCrmFormOpen"
				@selectForm="onCrmFormSelect"
			/>
			<QuickReply
				:dialogId="dialogId"
				@selectReply="onQuickReplySelect"
			/>
			<QuickCommand @selectCommand="onQuickCommandSelect" />
			<SilentMode
				:isActive="isSilentModeActive"
				:isLoading="isSilentModeLoading"
				:dialogId="dialogId"
				@toggle="onSilentModeToggle"
			/>
			<SalesCenter :dialogId="dialogId" />
			<MarketplaceLinks />
		</div>
	`
	};

	// @vue/component
	const OpenLinesTextarea = {
		name: 'OpenLinesTextarea',
		components: {
			ChatTextarea: im_v2_component_textarea.ChatTextarea,
			ToolbarButtons
		},
		props: {
			dialogId: {
				type: String,
				default: ''
			}
		},
		template: `
		<ChatTextarea :dialogId="dialogId" :key="dialogId">
			<template #bottom-panel-buttons>
				<ToolbarButtons :dialogId="dialogId" />
			</template>
		</ChatTextarea>
	`
	};

	// @vue/component
	const OpenLinesContent$1 = {
		name: 'OpenLinesContent',
		components: {
			BaseChatContent: im_v2_component_content_elements.BaseChatContent,
			BlockedPanel,
			JoinPanelContainer,
			ChatControlPanel,
			OpenLinesHeader,
			ChatDialog: im_v2_component_dialog_chat.ChatDialog,
			OpenLinesTextarea
		},
		props: {
			dialogId: {
				type: String,
				required: true
			}
		},
		computed: {
			queueType() {
				const session = this.getSessionByDialogId(this.dialogId);
				if (!session) {
					return null;
				}
				const queue = this.$store.getters['openLines/queue/getById'](session.queueId);
				return queue?.type ?? null;
			},
			isQueueTypeAll() {
				return this.queueType === imopenlines_v2_lib_queue.QueueType.all;
			},
			dialog() {
				return this.$store.getters['chats/get'](this.dialogId, true);
			},
			sessionByChat() {
				return this.$store.getters['openLines/sessions/getByChatId'](this.dialog.chatId, true);
			},
			isNewSession() {
				return this.sessionByChat?.status === imopenlines_v2_const.StatusGroup.new;
			},
			isSessionOperator() {
				return im_v2_application_core.Core.getUserId() === this.sessionByChat?.operatorId;
			},
			isClosed() {
				return this.sessionByChat?.isClosed ?? false;
			},
			isSessionBlocked() {
				const blockDate = this.sessionByChat?.blockDate;
				if (!blockDate) {
					return false;
				}
				const blockDateTime = new Date(Number(blockDate) * 1000);
				return blockDateTime < new Date();
			},
			shouldShowBlockedPanel() {
				return this.isSessionBlocked;
			},
			shouldShowControlPanel() {
				return !this.isSessionBlocked && this.isNewSession && (this.isSessionOperator || this.isQueueTypeAll);
			}
		},
		created() {
			this.registerMessageMenu();
			this.registerSidebarPreset();
		},
		methods: {
			registerMessageMenu() {
				im_v2_lib_menu.MessageMenuManager.getInstance().registerMenuByCallback(isLinesMessageContext, OpenLinesMessageMenu);
			},
			registerSidebarPreset() {
				im_v2_lib_sidebar.SidebarManager.getInstance().registerConfig(isLinesChat, openLinesSidebarPreset);
			},
			getSessionByDialogId(dialogId) {
				return this.$store.getters['openLines/recent/getSession'](dialogId, true);
			}
		},
		template: `
		<BaseChatContent :dialogId="dialogId">
			<template #header>
				<OpenLinesHeader :dialogId="dialogId" :key="dialogId" />
			</template>
			<template #textarea="{ onTextareaMount }">
				<div
					v-if="shouldShowBlockedPanel || shouldShowControlPanel"
					class="bx-imol-textarea_action-buttons-panel"
					data-testid="openlines-action-buttons-panel"
				>
					<BlockedPanel v-if="shouldShowBlockedPanel" :dialogId="dialogId"/>
					<ChatControlPanel v-else :dialogId="dialogId" :isQueueTypeAll="isQueueTypeAll"/>
				</div>
				<OpenLinesTextarea v-else :dialogId="dialogId" @mounted="onTextareaMount"/>
			</template>
			<template #join-panel>
				<JoinPanelContainer :dialogId="dialogId" :isQueueTypeAll="isQueueTypeAll"/>
			</template>
		</BaseChatContent>
	`
	};

	// @vue/component
	const EmptyState = {
		name: 'EmptyState',
		components: {
			BaseEmptyState: im_v2_component_content_elements.BaseEmptyState
		},
		computed: {
			IconClass: () => im_v2_component_content_elements.IconClass,
			SelectableBackgroundId: () => im_v2_lib_theme.SelectableBackgroundId,
			emptyStateListItems() {
				return [{
					title: this.loc('IMOL_CONTENT_START_FEATURE_LIST_BLOCK_TITLE_1'),
					subtitle: this.loc('IMOL_CONTENT_START_FEATURE_LIST_BLOCK_SUBTITLE_1'),
					name: im_v2_component_content_elements.EmptyStateListItemName.collaboration
				}, {
					title: this.loc('IMOL_CONTENT_START_FEATURE_LIST_BLOCK_TITLE_2'),
					subtitle: this.loc('IMOL_CONTENT_START_FEATURE_LIST_BLOCK_SUBTITLE_2'),
					name: im_v2_component_content_elements.EmptyStateListItemName.business
				}, {
					title: this.loc('IMOL_CONTENT_START_FEATURE_LIST_BLOCK_TITLE_3'),
					subtitle: this.loc('IMOL_CONTENT_START_FEATURE_LIST_BLOCK_SUBTITLE_3'),
					name: im_v2_component_content_elements.EmptyStateListItemName.result
				}];
			}
		},
		methods: {
			loc(phraseCode) {
				return this.$Bitrix.Loc.getMessage(phraseCode);
			}
		},
		template: `
		<BaseEmptyState
			:text="loc('IMOL_CONTENT_START_FEATURE_LIST_TITLE')"
			:backgroundId="SelectableBackgroundId.cornflower"
			:listItems="emptyStateListItems"
			:iconClassName="IconClass.list"
		/>
	`
	};

	// @vue/component
	const OpenLinesOpener = {
		name: 'OpenLinesOpener',
		components: {
			EmptyState,
			OpenLinesContent: OpenLinesContent$1
		},
		props: {
			dialogId: {
				type: String,
				required: true
			}
		},
		computed: {
			dialog() {
				return this.$store.getters['chats/get'](this.dialogId, true);
			}
		},
		watch: {
			dialogId(newValue, oldValue) {
				im_v2_lib_logger.Logger.warn(`OpenLinesContent: switching from ${oldValue || 'empty'} to ${newValue}`);
				void this.loadChat();
			}
		},
		created() {
			if (!this.dialogId) {
				return;
			}
			void this.loadChat();
		},
		methods: {
			async loadChat() {
				if (this.dialogId === '') {
					return;
				}
				if (this.dialog.inited) {
					im_v2_lib_logger.Logger.warn(`OpenLinesContent: openlines ${this.dialogId} is already loaded`);
					return;
				}
				if (this.dialog.loading) {
					im_v2_lib_logger.Logger.warn(`OpenLinesContent: openlines ${this.dialogId} is loading`);
					return;
				}
				im_v2_lib_logger.Logger.warn(`OpenLinesContent: loading openlines ${this.dialogId}`);
				await this.getChatService().loadChatWithMessages(this.dialogId).catch(() => {
					im_public.Messenger.openLines();
				});
				im_v2_lib_logger.Logger.warn(`OpenLinesContent: openlines ${this.dialogId} is loaded`);
			},
			getChatService() {
				if (!this.chatService) {
					this.chatService = new imopenlines_v2_provider_service.ChatServiceOl();
				}
				return this.chatService;
			},
			loc(phraseCode) {
				return this.$Bitrix.Loc.getMessage(phraseCode);
			}
		},
		template: `
		<div class="bx-imol-content-default-openlines__container bx-imol-messenger__scope">
			<EmptyState v-if="!dialogId" />
			<OpenLinesContent
				v-else
				:dialogId="dialogId"
			/>
		</div>
	`
	};

	// @vue/component
	const OpenLinesContent = {
		name: 'OpenLinesContent',
		components: {
			OpenLinesOpener
		},
		props: {
			entityId: {
				type: String,
				default: ''
			}
		},
		template: `
		<OpenLinesOpener :dialogId="entityId" />
	`
	};

	exports.OpenLinesContent = OpenLinesContent;

})(this.BX.OpenLines.v2.Component.Content = this.BX.OpenLines.v2.Component.Content || {}, BX.OpenLines.v2.Css, BX.Messenger.v2.Lib, BX.Messenger.v2.Lib, BX.OpenLines.v2.Provider.Service, BX.Messenger.v2.Application, BX.Messenger.v2.Component.Content, BX.Messenger.v2.Component.Dialog, BX.Messenger.v2.Lib, BX.Messenger.v2.Lib, BX.OpenLines.v2.Const, BX.OpenLines.v2.Lib, BX, BX.UI.IconSet, BX.Messenger.v2.Const, BX.Messenger.v2.Lib, BX.OpenLines.v2.Lib, BX.OpenLines.v2.Lib, BX.UI.Notification, BX.UI.Dialogs, BX.UI.IconSet, BX.Messenger.v2.Component.Elements, BX.UI.EntitySelector, BX.Vue3.Components, BX.Messenger.v2.Component, BX.Messenger.v2.Component.Elements, BX.Messenger.v2.Component.Elements, BX.Messenger.v2.Component, BX.UI.System, BX.Messenger.v2.Lib, BX.Messenger.v2.Component, BX.OpenLines.v2.Lib, BX.Messenger.v2.Component.Elements, BX.UI.System.Input.Vue, BX.Messenger.v2.Lib, BX.Vue3.Directives, BX.OpenLines.v2.Lib, BX.Messenger.v2.Component.Elements, BX.Main, BX.UI.System.Chip.Vue, BX.Messenger.v2.Lib, BX.Event, BX.Messenger.v2.Lib);
//# sourceMappingURL=openlines.bundle.js.map
