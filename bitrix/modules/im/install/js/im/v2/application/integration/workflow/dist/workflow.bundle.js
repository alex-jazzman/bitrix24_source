/* eslint-disable */
this.BX = this.BX || {};
this.BX.Messenger = this.BX.Messenger || {};
this.BX.Messenger.v2 = this.BX.Messenger.v2 || {};
(function (exports, im_v2_application_core, im_v2_css_classes, im_v2_css_icons, im_v2_css_tokens, im_v2_component_content_elements, im_v2_lib_logger, im_v2_provider_service_chat, im_v2_component_dialog_chat, im_v2_component_textarea, im_v2_component_animation, im_v2_component_elements_loader) {
	'use strict';

	// The title of the process stays the title of the chat for the messenger and the mobile client, while the
	// card it is embedded in names the conversation by its kind, the way the chat of a task does.
	// @vue/component
	const WorkflowChatHeader = {
		name: 'WorkflowChatHeader',
		components: {
			ChatHeader: im_v2_component_content_elements.ChatHeader,
			UserCounter: im_v2_component_content_elements.UserCounter,
			LineLoader: im_v2_component_elements_loader.LineLoader,
			FadeAnimation: im_v2_component_animation.FadeAnimation
		},
		props: {
			dialogId: {
				type: String,
				default: ''
			}
		},
		computed: {
			dialog() {
				return this.$store.getters['chats/get'](this.dialogId, true);
			},
			isInited() {
				return this.dialog.inited;
			},
			isMuted() {
				return this.dialog.isMuted;
			}
		},
		methods: {
			loc(phraseCode) {
				return this.$Bitrix.Loc.getMessage(phraseCode);
			}
		},
		template: `
		<ChatHeader :dialogId="dialogId">
			<template #left>
				<div class="bx-im-workflow-chat-header__left_container">
					<div class="bx-im-workflow-chat-header__avatar"></div>
					<div class="bx-im-workflow-chat-header__info">
						<div class="bx-im-workflow-chat-header__title" data-testid="workflow-chat-header-title">
							{{ loc('IM_WORKFLOW_CHAT_HEADER_TITLE') }}
							<span
								v-if="isMuted"
								class="bx-im-workflow-chat-header__muted-icon"
								data-testid="workflow-chat-header-muted-icon"
								role="img"
								:aria-label="loc('IM_WORKFLOW_CHAT_HEADER_MUTED_ICON')"
							></span>
						</div>
						<LineLoader v-if="!isInited" :width="50" :height="16" />
						<FadeAnimation :duration="100">
							<UserCounter v-if="isInited" :dialogId="dialogId" />
						</FadeAnimation>
					</div>
				</div>
			</template>
		</ChatHeader>
	`
	};

	// @vue/component
	const WorkflowChatContent = {
		name: 'WorkflowChatContent',
		components: {
			BaseChatContent: im_v2_component_content_elements.BaseChatContent,
			WorkflowChatHeader,
			ChatDialog: im_v2_component_dialog_chat.ChatDialog,
			ChatTextarea: im_v2_component_textarea.ChatTextarea
		},
		props: {
			dialogId: {
				type: String,
				default: ''
			},
			withSidebar: {
				type: Boolean,
				default: true
			}
		},
		template: `
		<BaseChatContent :dialogId="dialogId" :withSidebar="withSidebar">
			<template #header>
				<WorkflowChatHeader :dialogId="dialogId" />
			</template>
			<template #dialog>
				<ChatDialog
					:dialogId="dialogId"
					:key="dialogId"
					:reloadOnExit="false"
					:directForward="true"
				/>
			</template>
			<template #textarea>
				<ChatTextarea
					:dialogId="dialogId"
					:key="dialogId"
					:withMarket="true"
					:withAutoFocus="false"
					:withKeyboardNavigation="true"
				/>
			</template>
		</BaseChatContent>
	`
	};

	// @vue/component
	const WorkflowChatOpener = {
		name: 'WorkflowChatOpener',
		components: {
			WorkflowChatContent,
			BaseEmptyState: im_v2_component_content_elements.BaseEmptyState
		},
		props: {
			chatId: {
				type: Number,
				required: true
			}
		},
		data() {
			return {
				isLoaded: false
			};
		},
		computed: {
			dialog() {
				return this.$store.getters['chats/getByChatId'](this.chatId, true);
			},
			dialogId() {
				return this.dialog.dialogId;
			},
			isChatReady() {
				return this.dialogId !== '';
			},
			isEmptyStateVisible() {
				return this.isLoaded && !this.isChatReady;
			}
		},
		created() {
			return this.loadChat();
		},
		methods: {
			async loadChat() {
				try {
					await this.getChatService().loadChatByChatId(this.chatId);
				} catch (error) {
					im_v2_lib_logger.Logger.error(`WorkflowChatOpener: chat ${this.chatId} was not loaded`, error);
				}
				this.isLoaded = true;
			},
			getChatService() {
				this.chatService ??= new im_v2_provider_service_chat.ChatService();
				return this.chatService;
			},
			loc(phraseCode) {
				return this.$Bitrix.Loc.getMessage(phraseCode);
			}
		},
		template: `
		<div class="bx-im-messenger__scope bx-im-workflow-chat-opener__container --ui-context-content-light">
			<WorkflowChatContent v-if="isChatReady" :dialogId="dialogId" />
			<BaseEmptyState v-else-if="isEmptyStateVisible" :text="loc('IM_WORKFLOW_CHAT_NOT_LOADED_TITLE')" />
		</div>
	`
	};

	const APP_NAME = 'WorkflowChatApplication';
	/**
	 * The embedded chat of a bizproc workflow: the card of a task mounts it instead of the forum comments.
	 *
	 * Unlike the task application next door it serves one kind of external chat only - BIZPROC_WORKFLOW -
	 * so the payload of the mount carries no chat type to choose from.
	 */
	class WorkflowApplication {
		#initPromise;
		// Mounts go one after another. `Core.createVue` overwrites `bitrixVue` of the application, so two of
		// them at once would leave the first vue application unreachable for `unmount()` - alive on the store
		// of the messenger with the whole tree of its chat behind it.
		#mountQueue = Promise.resolve();
		constructor() {
			this.#initPromise = this.#init();
		}
		ready() {
			return this.#initPromise;
		}
		async mount(payload) {
			await this.ready();
			const {
				rootContainer,
				chatId,
				onError
			} = payload;
			if (!rootContainer) {
				return Promise.reject(new Error('Provide node or selector for root container'));
			}
			const mounted = this.#mountQueue.then(() => this.#createApplication({
				rootContainer,
				chatId,
				onError
			}));
			// the queue keeps only the order of the mounts and never rejects: the root instance the mount resolves
			// with stays with the caller, otherwise the queue would hold the tree of the chat after `unmount()`
			this.#mountQueue = mounted.then(() => {}, () => {});
			return mounted;
		}

		/**
		 * Takes the chat down and forgets the vue application behind it, so the consumer that mounted it has a
		 * way of its own out of the contract instead of reaching for `bitrixVue`. A second call does nothing.
		 */
		unmount() {
			this.bitrixVue?.unmount();
			this.bitrixVue = null;
		}
		#createApplication(payload) {
			// the application that stood here goes down before the new one takes its place: its lifetime
			// belongs to the application, not to the consumer that asked for another mount
			this.bitrixVue?.unmount();
			const {
				rootContainer,
				chatId,
				onError
			} = payload;
			return im_v2_application_core.Core.createVue(this, {
				name: APP_NAME,
				el: rootContainer,
				onError,
				components: {
					WorkflowChatOpener
				},
				template: `<WorkflowChatOpener :chatId="${chatId}" />`
			});
		}
		async #init() {
			await im_v2_application_core.Core.ready();
			return this;
		}
	}

	exports.WorkflowApplication = WorkflowApplication;

})(this.BX.Messenger.v2.Application = this.BX.Messenger.v2.Application || {}, BX.Messenger.v2.Application, BX.Messenger.v2.Css, BX.Messenger.v2.Css, BX.Messenger.v2.Css, BX.Messenger.v2.Component.Content, BX.Messenger.v2.Lib, BX.Messenger.v2.Service, BX.Messenger.v2.Component.Dialog, BX.Messenger.v2.Component, BX.Messenger.v2.Component.Animation, BX.Messenger.v2.Component.Elements);
//# sourceMappingURL=workflow.bundle.js.map
