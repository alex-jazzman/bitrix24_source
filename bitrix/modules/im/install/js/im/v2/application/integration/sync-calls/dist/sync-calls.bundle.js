/* eslint-disable */
this.BX = this.BX || {};
this.BX.Messenger = this.BX.Messenger || {};
this.BX.Messenger.v2 = this.BX.Messenger.v2 || {};
(function (exports, im_v2_css_tokens, im_v2_application_core, im_v2_css_classes, im_v2_css_icons, im_v2_component_content_elements, im_v2_component_textarea, im_v2_provider_service_chat) {
	'use strict';

	// @vue/component
	const SyncCallsChatOpener = {
		name: 'SyncCallsChatOpener',
		components: {
			BaseChatContent: im_v2_component_content_elements.BaseChatContent,
			ChatTextarea: im_v2_component_textarea.ChatTextarea
		},
		props: {
			dialogId: {
				type: String,
				required: true
			},
			// a callback and not a rejection: only here is the dialog of the refused load still known
			onLoadRefused: {
				type: Function,
				required: true
			}
		},
		watch: {
			// the application is kept between dialogs, so created() alone would load only the first one
			dialogId() {
				return this.openChat();
			}
		},
		created() {
			return this.openChat();
		},
		methods: {
			// returns the promise so that a failure of the refusal callback itself reaches the Vue error handler
			openChat() {
				// captured before the load: the prop may name another dialog by the time the load answers
				const dialogId = this.dialogId;
				const chat = this.$store.getters['chats/get'](dialogId, true);
				if (chat.inited) {
					return Promise.resolve();
				}

				// a load without messages leaves the message list waiting forever
				return this.getChatService().loadChatWithMessages(dialogId).catch(error => {
					this.onLoadRefused(dialogId, error);
				});
			},
			getChatService() {
				if (!this.chatService) {
					this.chatService = new im_v2_provider_service_chat.ChatService();
				}
				return this.chatService;
			}
		},
		template: `
		<BaseChatContent
			class="bx-im-messenger__scope"
			data-testid="im-sync-calls-chat-opener"
			:dialogId="dialogId"
			:withSidebar="true"
		>
			<template #textarea>
				<ChatTextarea :dialogId="dialogId" :key="dialogId" :withAutoFocus="false" />
			</template>
		</BaseChatContent>
	`
	};

	const APP_NAME = 'SyncCallsApplication';

	// the dialog is named because a load may answer after the reader has moved on to another dialog

	class SyncCallsApplication {
		bitrixVue = null;
		#initPromise;
		#applicationData;
		#rootComponent = null;
		// replaced on every dialog change: refusals go to whoever asked for the dialog shown now
		#onLoadRefused = null;
		constructor(params = {}) {
			this.#applicationData = params.applicationData ?? {};
			this.#initPromise = this.#init();
		}
		ready() {
			return this.#initPromise;
		}
		async mount(payload) {
			await this.ready();
			const {
				rootContainer,
				dialogId,
				onLoadRefused
			} = payload;
			if (!rootContainer) {
				return Promise.reject(new Error('Provide node or selector for root container'));
			}
			this.#onLoadRefused = onLoadRefused;
			this.#rootComponent = await im_v2_application_core.Core.createVue(this, {
				name: APP_NAME,
				el: rootContainer,
				// a failure of the tree carries no dialog of its own, so it is named by the dialog shown now
				onError: error => this.#reportRefusal(this.#rootComponent?.dialogId ?? dialogId, error),
				components: {
					SyncCallsChatOpener
				},
				// root data, not template interpolation: changeDialog() swaps the dialog without rebuilding the app
				data: () => ({
					dialogId,
					onLoadRefused: (refusedDialogId, error) => {
						this.#reportRefusal(refusedDialogId, error);
					}
				}),
				template: '<SyncCallsChatOpener :dialogId="dialogId" :onLoadRefused="onLoadRefused" />'
			});
			return this.#rootComponent;
		}

		/**
		 * Shows another dialog in the mounted application without rebuilding it.
		 * Returns false when nothing is mounted: the caller has to mount instead.
		 */
		changeDialog(payload) {
			if (!this.#rootComponent) {
				return false;
			}
			this.#onLoadRefused = payload.onLoadRefused;
			this.#rootComponent.dialogId = payload.dialogId;
			return true;
		}
		unmount() {
			if (!this.bitrixVue) {
				return;
			}
			this.bitrixVue.unmount();
			this.bitrixVue = null;
			this.#rootComponent = null;
			this.#onLoadRefused = null;
		}
		#reportRefusal(dialogId, error) {
			this.#onLoadRefused?.(dialogId, error);
		}
		async #init() {
			im_v2_application_core.Core.setApplicationData(this.#applicationData);
			await im_v2_application_core.Core.ready();
			return this;
		}
	}

	exports.SyncCallsApplication = SyncCallsApplication;

})(this.BX.Messenger.v2.Application = this.BX.Messenger.v2.Application || {}, BX.Messenger.v2.Css, BX.Messenger.v2.Application, BX.Messenger.v2.Css, BX.Messenger.v2.Css, BX.Messenger.v2.Component.Content, BX.Messenger.v2.Component, BX.Messenger.v2.Service);
//# sourceMappingURL=sync-calls.bundle.js.map
