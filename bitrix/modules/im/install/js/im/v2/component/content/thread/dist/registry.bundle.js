/* eslint-disable */
this.BX = this.BX || {};
this.BX.Messenger = this.BX.Messenger || {};
this.BX.Messenger.v2 = this.BX.Messenger.v2 || {};
this.BX.Messenger.v2.Component = this.BX.Messenger.v2.Component || {};
(function (exports, ui_vue3, im_v2_component_dialog_chat, im_v2_lib_analytics, im_v2_component_messageList, im_v2_lib_messageComponent, main_core, ui_iconSet_api_vue, ui_iconSet_outline, im_v2_lib_channel, im_v2_lib_menu, im_v2_provider_service_comments, im_v2_application_core, im_v2_component_elements_avatar, im_v2_component_elements_userListPopup, im_v2_lib_utils, im_v2_const, im_v2_lib_logger, im_v2_lib_user, ui_system_chip_vue, im_v2_component_elements_button, im_v2_lib_permission, im_v2_provider_service_chat) {
	'use strict';

	const ThreadMessageList = ui_vue3.defineComponent({
		name: 'ImThreadMessageList',
		components: {
			MessageList: im_v2_component_messageList.MessageList,
			AuthorGroup: im_v2_component_messageList.AuthorGroup,
			...im_v2_component_messageList.MessageComponents
		},
		props: {
			dialogId: {
				type: String,
				required: true
			},
			postId: {
				type: Number,
				required: true
			}
		},
		computed: {
			dialog() {
				return this.$store.getters['chats/get'](this.dialogId, true);
			},
			showRootMessage() {
				return this.dialog.inited && !this.dialog.hasPrevPage;
			},
			rootMessage() {
				return this.$store.getters['messages/getById'](this.postId);
			},
			rootAuthorGroup() {
				if (!this.dialog.inited) {
					return null;
				}
				return new im_v2_component_messageList.CollectionManager(this.dialogId).formatAuthorGroup(this.rootMessage);
			}
		},
		methods: {
			getMessageComponentName(message) {
				return new im_v2_lib_messageComponent.MessageComponentManager(message).getName();
			}
		},
		template: `
		<MessageList :dialogId="dialogId" ref="messageList">
			<template v-if="showRootMessage" #before-messages>
				<div class="bx-im-content-thread-message-list__root" data-testid="im-thread-root-message">
					<AuthorGroup :item="rootAuthorGroup" :contextDialogId="dialogId" :withAvatarMenu="false">
						<template #message>
							<component
								:is="getMessageComponentName(rootMessage)"
								:item="rootMessage"
								:dialogId="dialogId"
								:key="rootMessage.id"
							/>
						</template>
					</AuthorGroup>
				</div>
			</template>
		</MessageList>
	`
	});

	const ThreadDialog = ui_vue3.defineComponent({
		name: 'ImThreadDialog',
		components: {
			ChatDialog: im_v2_component_dialog_chat.ChatDialog,
			ThreadMessageList
		},
		props: {
			dialogId: {
				type: String,
				required: true
			},
			postId: {
				type: Number,
				required: true
			},
			contextId: {
				type: Number,
				default: 0
			}
		},
		computed: {
			dialog() {
				return this.$store.getters['chats/get'](this.dialogId, true);
			},
			dialogInited() {
				return this.dialog.inited;
			}
		},
		watch: {
			dialogInited(inited) {
				if (inited) {
					void this.goToContextMessage();
				}
			}
		},
		mounted() {
			im_v2_lib_analytics.Analytics.getInstance().thread.onRepliesRendered(this.dialogId);
			if (this.dialogInited) {
				void this.goToContextMessage();
			}
		},
		methods: {
			async goToContextMessage() {
				if (this.contextId === 0) {
					return;
				}
				await this.$nextTick();
				const dialog = this.$refs.dialog;
				await dialog.goToMessageContext(this.contextId);
			}
		},
		template: `
		<ChatDialog
			class="bx-im-content-thread-dialog"
			ref="dialog"
			:dialogId="dialogId"
			:saveScrollOnExit="false"
			:clearOnExit="true"
		>
			<template #message-list>
				<ThreadMessageList :dialogId="dialogId" :postId="postId" />
			</template>
		</ChatDialog>
	`
	});

	const ThreadDisabledPanel = ui_vue3.defineComponent({
		name: 'ImThreadDisabledPanel',
		methods: {
			loc(phraseCode) {
				return this.$Bitrix.Loc.getMessage(phraseCode);
			}
		},
		template: `
		<div class="bx-im-content-thread-disabled-panel__container" data-testid="im-thread-disabled-panel">
			<div class="bx-im-content-thread-disabled-panel__hint">
				{{ loc('IM_CONTENT_THREAD_DISABLED_PANEL_HINT') }}
			</div>
		</div>
	`
	});

	const MEMBERS_PER_PAGE = 50;
	class ThreadMembersService {
		#dialogId;
		#cursor = null;
		#hasNextPage = true;
		#isLoading = false;
		#requestId = 0;
		#subscribersCount = null;
		constructor(dialogId) {
			this.#dialogId = dialogId;
		}
		loadFirstPage() {
			return this.#requestPage(null);
		}
		loadNextPage() {
			if (this.#isLoading || !this.#hasNextPage) {
				return Promise.resolve(null);
			}
			return this.#requestPage(this.#cursor);
		}
		hasMoreItemsToLoad() {
			return this.#hasNextPage;
		}
		async #requestPage(cursor) {
			const requestId = ++this.#requestId;
			this.#isLoading = true;
			try {
				const response = await im_v2_application_core.Core.getRestClient().callMethod(im_v2_const.RestMethod.imV2ChatMemberTail, this.#getQueryParams(cursor));
				if (requestId !== this.#requestId) {
					return null;
				}
				const {
					relations,
					users,
					nextCursor,
					subscribersCount
				} = response.data();
				await new im_v2_lib_user.UserManager().setUsersToModel(users);
				if (requestId !== this.#requestId) {
					return null;
				}
				this.#cursor = nextCursor ?? null;
				this.#hasNextPage = this.#cursor !== null;
				if (cursor === null) {
					this.#subscribersCount = subscribersCount ?? null;
				}
				return {
					ids: relations.map(relation => relation.userId),
					subscribersCount: this.#subscribersCount
				};
			} catch (error) {
				im_v2_lib_logger.Logger.error('ThreadMembersService: member page request failed', this.#dialogId, error);
				return null;
			} finally {
				if (requestId === this.#requestId) {
					this.#isLoading = false;
				}
			}
		}
		#getQueryParams(cursor) {
			return {
				dialogId: this.#dialogId,
				limit: MEMBERS_PER_PAGE,
				...(cursor ? {
					cursor
				} : {})
			};
		}
	}

	const POPUP_ID = 'bx-im-content-thread-participants';
	const POP_STAGGER = 60;
	const ThreadParticipants = ui_vue3.defineComponent({
		name: 'ImThreadParticipants',
		components: {
			ChatAvatar: im_v2_component_elements_avatar.ChatAvatar,
			UserListPopup: im_v2_component_elements_userListPopup.UserListPopup
		},
		props: {
			parentDialogId: {
				type: String,
				required: true
			},
			dialogId: {
				type: String,
				default: ''
			},
			postId: {
				type: Number,
				required: true
			}
		},
		setup() {
			return {
				POPUP_ID,
				POP_STAGGER,
				membersService: null,
				loadRequestId: 0,
				unsubscribePull: null
			};
		},
		data() {
			return {
				showPopup: false,
				isLoading: false,
				memberIds: [],
				subscribersCount: null
			};
		},
		computed: {
			participants() {
				return this.memberIds.slice(0, 3).map(userId => this.$store.getters['users/get'](userId));
			},
			memberCount() {
				return this.subscribersCount;
			},
			hiddenCount() {
				return Math.max(0, (this.memberCount ?? 0) - this.participants.length);
			},
			canOpenList() {
				return this.dialogId !== '' && this.memberIds.length > 0;
			},
			avatarSize() {
				return im_v2_component_elements_avatar.AvatarSize.S;
			},
			stackLabel() {
				if (this.memberCount === null || this.memberCount === 0) {
					return this.loc('IM_CONTENT_THREAD_PARTICIPANTS');
				}
				return this.loc('IM_CONTENT_THREAD_PARTICIPANTS_COUNT', {
					'#COUNT#': this.memberCount
				});
			}
		},
		watch: {
			dialogId() {
				this.resetMembers();
				void this.loadMembers();
			}
		},
		created() {
			this.unsubscribePull = im_v2_application_core.Core.getPullClient().subscribe({
				moduleId: 'im',
				command: 'commentSubscribeChanged',
				callback: this.onSubscriptionChange
			});
			void this.loadMembers();
		},
		beforeUnmount() {
			this.unsubscribePull?.();
			this.resetMembers();
		},
		methods: {
			resetMembers() {
				this.loadRequestId++;
				this.membersService = null;
				this.memberIds = [];
				this.subscribersCount = null;
				this.showPopup = false;
				this.isLoading = false;
			},
			async loadMembers() {
				if (this.dialogId === '') {
					return;
				}
				const service = this.getMembersService();
				const requestId = ++this.loadRequestId;
				this.isLoading = true;
				const page = await service.loadFirstPage();
				if (service !== this.membersService || requestId !== this.loadRequestId) {
					return;
				}
				if (page) {
					this.memberIds = page.ids;
					this.subscribersCount = page.subscribersCount;
					if (page.ids.length === 0) {
						this.showPopup = false;
					}
				}
				this.isLoading = false;
			},
			onSubscriptionChange(params) {
				if (params.dialogId === this.dialogId && params.messageId === this.postId) {
					void this.loadMembers();
				}
			},
			async onStackClick() {
				if (this.showPopup) {
					this.showPopup = false;
					return;
				}
				this.showPopup = true;
				await this.loadMembers();
			},
			async onScroll(event) {
				const target = event.target;
				const service = this.getMembersService();
				const requestId = this.loadRequestId;
				if (this.isLoading || !im_v2_lib_utils.Utils.dom.isOneScreenRemaining(target) || !service.hasMoreItemsToLoad()) {
					return;
				}
				const page = await service.loadNextPage();
				if (page && service === this.membersService && requestId === this.loadRequestId) {
					this.memberIds = [...new Set([...this.memberIds, ...page.ids])];
				}
			},
			onPopupClose() {
				this.showPopup = false;
			},
			getMembersService() {
				this.membersService = this.membersService ?? new ThreadMembersService(this.dialogId);
				return this.membersService;
			},
			loc(phraseCode, replacements = {}) {
				return this.$Bitrix.Loc.getMessage(phraseCode, replacements);
			}
		},
		template: `
		<div v-if="participants.length > 0" class="bx-im-content-thread-participants__container">
			<button
				ref="stack"
				type="button"
				class="bx-im-content-thread-participants__stack"
				:class="{ '--open': showPopup }"
				:disabled="!canOpenList"
				:aria-label="stackLabel"
				aria-haspopup="true"
				:aria-expanded="showPopup ? 'true' : 'false'"
				data-testid="im-thread-header-participants"
				@click="onStackClick"
			>
				<span
					v-for="(participant, index) in participants"
					:key="participant.id"
					class="bx-im-content-thread-participants__avatar"
					:style="{ animationDelay: index * POP_STAGGER + 'ms' }"
				>
					<ChatAvatar
						:avatarDialogId="participant.id"
						:contextDialogId="parentDialogId"
						:size="avatarSize"
					/>
				</span>
				<span
					v-if="hiddenCount > 0"
					class="bx-im-content-thread-participants__counter"
					data-testid="im-thread-header-participants-counter"
				>+{{ hiddenCount }}</span>
			</button>
			<UserListPopup
				:id="POPUP_ID"
				:showPopup="showPopup"
				:loading="isLoading"
				:userIds="memberIds"
				:bindElement="$refs.stack || {}"
				:contextDialogId="dialogId"
				@close="onPopupClose"
				@scroll="onScroll"
			/>
		</div>
	`
	});

	const ICON_SIZE = 24;
	const SubscribeToggle = ui_vue3.defineComponent({
		name: 'SubscribeToggle',
		components: {
			BIcon: ui_iconSet_api_vue.BIcon,
			Chip: ui_system_chip_vue.Chip
		},
		props: {
			dialogId: {
				type: String,
				required: true
			},
			withLabel: {
				type: Boolean,
				default: false
			},
			source: {
				type: String,
				default: ''
			}
		},
		setup() {
			return {
				Outline: ui_iconSet_api_vue.Outline,
				ICON_SIZE,
				ChipDesign: ui_system_chip_vue.ChipDesign,
				ChipSize: ui_system_chip_vue.ChipSize
			};
		},
		computed: {
			dialog() {
				return this.$store.getters['chats/get'](this.dialogId, true);
			},
			postMessageId() {
				return this.$store.getters['messages/comments/getMessageIdByChatId'](this.dialog.chatId);
			},
			isSubscribed() {
				return this.$store.getters['messages/comments/isUserSubscribed'](this.postMessageId);
			},
			followIcon() {
				return this.isSubscribed ? ui_iconSet_api_vue.Outline.OBSERVER : ui_iconSet_api_vue.Outline.CROSSED_EYE;
			},
			followLabel() {
				return this.isSubscribed ? this.loc('IM_CONTENT_THREAD_FOLLOW_CHIP_FOLLOWING') : this.loc('IM_CONTENT_THREAD_FOLLOW_CHIP_NOT_FOLLOWING');
			},
			chipDesign() {
				return this.isSubscribed ? ui_system_chip_vue.ChipDesign.OutlineAccent2 : ui_system_chip_vue.ChipDesign.Outline;
			}
		},
		methods: {
			onToggleClick() {
				if (!this.postMessageId) {
					return;
				}
				if (this.isSubscribed) {
					im_v2_provider_service_comments.CommentsService.unsubscribe(this.postMessageId, this.source);
					return;
				}
				im_v2_provider_service_comments.CommentsService.subscribe(this.postMessageId, this.source);
			},
			loc(phraseCode) {
				return this.$Bitrix.Loc.getMessage(phraseCode);
			}
		},
		template: `
		<Chip
			v-if="withLabel"
			class="bx-im-content-thread-header__follow-chip"
			:design="chipDesign"
			:size="ChipSize.Sm"
			:rounded="true"
			:icon="followIcon"
			:text="followLabel"
			role="switch"
			:aria-checked="isSubscribed ? 'true' : 'false'"
			data-testid="im-comments-header-follow-toggle"
			@click="onToggleClick"
			@keydown.space.prevent="onToggleClick"
		/>
		<button
			v-else
			type="button"
			class="bx-im-content-thread-header__action --follow"
			:class="{ '--following': isSubscribed }"
			role="switch"
			:aria-checked="isSubscribed ? 'true' : 'false'"
			:aria-label="loc('IM_CONTENT_THREAD_FOLLOW_TOGGLE_TEXT')"
			:title="loc('IM_CONTENT_THREAD_FOLLOW_TOGGLE_TEXT')"
			data-testid="im-comments-header-follow-toggle"
			@click="onToggleClick"
		>
			<BIcon :name="followIcon" :size="ICON_SIZE" />
		</button>
	`
	});

	const ACTION_ICON_SIZE = 24;
	const ThreadHeader = ui_vue3.defineComponent({
		name: 'ImThreadHeader',
		components: {
			BIcon: ui_iconSet_api_vue.BIcon,
			SubscribeToggle,
			ThreadParticipants
		},
		props: {
			parentDialogId: {
				type: String,
				required: true
			},
			dialogId: {
				type: String,
				default: ''
			},
			postId: {
				type: Number,
				required: true
			},
			titleId: {
				type: String,
				default: ''
			},
			secondLevel: {
				type: Boolean,
				default: false
			},
			isExpanded: {
				type: Boolean,
				default: false
			}
		},
		emits: ['back', 'toggleExpand'],
		setup() {
			return {
				Outline: ui_iconSet_api_vue.Outline,
				ACTION_ICON_SIZE,
				CommentSubscriptionSource: im_v2_provider_service_comments.CommentSubscriptionSource,
				contextMenu: null
			};
		},
		data() {
			return {
				isMenuOpened: false
			};
		},
		computed: {
			commentInfo() {
				return this.$store.getters['messages/comments/getByMessageId'](this.postId);
			},
			replyCount() {
				return this.commentInfo.replyCount;
			},
			replyCountText() {
				return this.locPlural('IM_CONTENT_THREAD_HEADER_REPLY_COUNT', this.replyCount);
			},
			showSubscribeToggle() {
				if (this.dialogId === '') {
					return false;
				}
				return im_v2_lib_channel.ThreadManager.canSubscribe(this.parentDialogId);
			},
			showParticipants() {
				return this.isExpanded;
			},
			leadingActionTitle() {
				return this.secondLevel ? this.loc('IM_CONTENT_THREAD_BACK_TO_LIST') : this.loc('IM_CONTENT_THREAD_CLOSE');
			},
			expandActionTitle() {
				return this.isExpanded ? this.loc('IM_CONTENT_THREAD_FULL_SCREEN_COLLAPSE') : this.loc('IM_CONTENT_THREAD_FULL_SCREEN_EXPAND');
			},
			expandActionIcon() {
				return this.isExpanded ? ui_iconSet_api_vue.Outline.COLLAPSE_M : ui_iconSet_api_vue.Outline.EXPAND_M;
			},
			showMenu() {
				return this.dialogId !== '';
			}
		},
		created() {
			const contextMenu = new im_v2_lib_menu.ThreadMenu({
				emitter: this.$Bitrix.eventEmitter
			});
			contextMenu.subscribe(im_v2_lib_menu.ThreadMenu.events.close, this.onMenuClose);
			this.contextMenu = contextMenu;
		},
		beforeUnmount() {
			this.contextMenu?.unsubscribe(im_v2_lib_menu.ThreadMenu.events.close, this.onMenuClose);
			this.contextMenu?.destroy();
		},
		methods: {
			onMenuClick(event) {
				this.isMenuOpened = true;
				this.contextMenu?.openMenu({
					dialogId: this.dialogId
				}, event.currentTarget);
			},
			onMenuClose() {
				this.isMenuOpened = false;
			},
			loc(phraseCode) {
				return this.$Bitrix.Loc.getMessage(phraseCode);
			},
			locPlural(phraseCode, count) {
				return main_core.Loc.getMessagePlural(phraseCode, count, {
					'#COUNT#': String(count)
				}) ?? '';
			}
		},
		template: `
		<div class="bx-im-content-thread-header__container" data-testid="im-thread-header">
			<button
				type="button"
				class="bx-im-content-thread-header__action"
				:title="leadingActionTitle"
				:data-testid="secondLevel ? 'im-thread-header-back-btn' : 'im-thread-header-close-btn'"
				@click="$emit('back')"
			>
				<BIcon :name="secondLevel ? Outline.CHEVRON_LEFT_L : Outline.CROSS_L" :size="ACTION_ICON_SIZE" />
			</button>
			<div class="bx-im-content-thread-header__title-box">
				<h2 class="bx-im-content-thread-header__title"
					:id="titleId || null"
					data-testid="im-thread-header-title"
				>{{ loc('IM_CONTENT_THREAD_HEADER_TITLE') }}</h2>
				<span
					v-if="replyCount > 0"
					class="bx-im-content-thread-header__reply-count"
					data-testid="im-thread-header-reply-count"
				>{{ replyCountText }}</span>
			</div>
			<ThreadParticipants
				v-if="showParticipants"
				:parentDialogId="parentDialogId"
				:dialogId="dialogId"
				:postId="postId"
			/>
			<SubscribeToggle
				v-if="showSubscribeToggle"
				:dialogId="dialogId"
				:withLabel="isExpanded"
				:source="CommentSubscriptionSource.threadHeader"
			/>
			<span class="bx-im-content-thread-header__divider" aria-hidden="true"></span>
			<button
				type="button"
				class="bx-im-content-thread-header__action --width"
				:class="isExpanded ? '--shrink' : '--grow'"
				:title="expandActionTitle"
				data-testid="im-thread-header-expand-btn"
				@click="$emit('toggleExpand')"
			>
				<BIcon :name="expandActionIcon" :size="ACTION_ICON_SIZE" />
			</button>
			<button
				v-if="showMenu"
				type="button"
				class="bx-im-content-thread-header__action"
				:title="loc('IM_CONTENT_THREAD_MENU')"
				aria-haspopup="true"
				:aria-expanded="isMenuOpened ? 'true' : 'false'"
				data-testid="im-thread-header-menu-btn"
				@click="onMenuClick"
			>
				<BIcon :name="Outline.MORE_M" :size="ACTION_ICON_SIZE" />
			</button>
		</div>
	`
	});

	const ThreadSubscribePanel = ui_vue3.defineComponent({
		name: 'ImThreadSubscribePanel',
		components: {
			ChatButton: im_v2_component_elements_button.ChatButton
		},
		props: {
			dialogId: {
				type: String,
				required: true
			}
		},
		setup() {
			return {
				ButtonColor: im_v2_component_elements_button.ButtonColor,
				ButtonSize: im_v2_component_elements_button.ButtonSize
			};
		},
		data() {
			return {
				chatService: null
			};
		},
		computed: {
			canWriteAfterJoin() {
				return im_v2_lib_permission.PermissionManager.getInstance().canPerformActionByRole(im_v2_const.ActionByRole.send, this.dialogId);
			},
			hintText() {
				if (this.canWriteAfterJoin) {
					return this.loc('IM_CONTENT_THREAD_SUBSCRIBE_PANEL_HINT');
				}
				return this.loc('IM_CONTENT_THREAD_SUBSCRIBE_PANEL_HINT_READ_ONLY');
			}
		},
		methods: {
			handleSubscribeClick() {
				this.getChatService().joinChat(this.dialogId);
			},
			getChatService() {
				this.chatService = this.chatService ?? ui_vue3.markRaw(new im_v2_provider_service_chat.ChatService());
				return this.chatService;
			},
			loc(phraseCode) {
				return this.$Bitrix.Loc.getMessage(phraseCode);
			}
		},
		template: `
		<div class="bx-im-content-thread-subscribe-panel__container" data-testid="im-thread-subscribe-panel">
			<div class="bx-im-content-thread-subscribe-panel__hint">{{ hintText }}</div>
			<ChatButton
				v-if="canWriteAfterJoin"
				:size="ButtonSize.L"
				:color="ButtonColor.Primary"
				:text="loc('IM_CONTENT_THREAD_SUBSCRIBE_PANEL_BUTTON')"
				:isRounded="true"
				data-testid="im-thread-subscribe-panel-btn"
				@click="handleSubscribeClick"
			/>
		</div>
	`
	});

	exports.SubscribeToggle = SubscribeToggle;
	exports.ThreadDialog = ThreadDialog;
	exports.ThreadDisabledPanel = ThreadDisabledPanel;
	exports.ThreadHeader = ThreadHeader;
	exports.ThreadParticipants = ThreadParticipants;
	exports.ThreadSubscribePanel = ThreadSubscribePanel;

})(this.BX.Messenger.v2.Component.Content = this.BX.Messenger.v2.Component.Content || {}, BX.Vue3, BX.Messenger.v2.Component.Dialog, BX.Messenger.v2.Lib, BX.Messenger.v2.Component, BX.Messenger.v2.Lib, BX, BX.UI.IconSet, window, BX.Messenger.v2.Lib, BX.Messenger.v2.Lib, BX.Messenger.v2.Service, BX.Messenger.v2.Application, BX.Messenger.v2.Component.Elements, BX.Messenger.v2.Component.Elements, BX.Messenger.v2.Lib, BX.Messenger.v2.Const, BX.Messenger.v2.Lib, BX.Messenger.v2.Lib, BX.UI.System.Chip.Vue, BX.Messenger.v2.Component.Elements, BX.Messenger.v2.Lib, BX.Messenger.v2.Service);
//# sourceMappingURL=registry.bundle.js.map
