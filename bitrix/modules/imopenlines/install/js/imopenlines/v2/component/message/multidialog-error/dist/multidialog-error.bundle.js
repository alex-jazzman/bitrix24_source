/* eslint-disable */
this.BX = this.BX || {};
this.BX.OpenLines = this.BX.OpenLines || {};
this.BX.OpenLines.v2 = this.BX.OpenLines.v2 || {};
this.BX.OpenLines.v2.Component = this.BX.OpenLines.v2.Component || {};
(function (exports, ui_vue3, ui_vue3_components_button, im_v2_component_message_base, im_v2_component_message_elements, imopenlines_v2_provider_service) {
	'use strict';

	const MultiDialogErrorMessage = ui_vue3.defineComponent({
		name: 'MultiDialogErrorMessage',
		components: {
			BaseMessage: im_v2_component_message_base.BaseMessage,
			DefaultMessageContent: im_v2_component_message_elements.DefaultMessageContent,
			UiButton: ui_vue3_components_button.Button
		},
		props: {
			item: {
				type: Object,
				required: true
			},
			dialogId: {
				type: String,
				required: true
			}
		},
		data() {
			return {
				isSessionRequested: false,
				isSessionStartedLocally: false
			};
		},
		computed: {
			ButtonSize: () => ui_vue3_components_button.ButtonSize,
			AirButtonStyle: () => ui_vue3_components_button.AirButtonStyle,
			sourceMessageId() {
				return this.item.componentParams?.messageId ?? 0;
			},
			errorMessageId() {
				return Number(this.item.id) || 0;
			},
			isSessionStarted() {
				return this.isSessionStartedLocally || this.item.componentParams?.sessionStarted === true;
			},
			isSystemMessage() {
				return this.item.authorId === 0;
			},
			needShowButton() {
				return this.isSystemMessage && !this.isSessionStarted && this.sourceMessageId > 0;
			}
		},
		methods: {
			handleStartSession() {
				if (this.isSessionRequested) {
					return;
				}
				this.isSessionRequested = true;
				const messageService = new imopenlines_v2_provider_service.MessageService();
				void messageService.startSession(this.dialogId, this.sourceMessageId, this.errorMessageId).then(result => {
					if (!result) {
						this.isSessionRequested = false;
						return;
					}
					this.$refs.content?.focus();
					this.isSessionStartedLocally = true;
				});
			},
			loc(phraseCode) {
				return this.$Bitrix.Loc.getMessage(phraseCode);
			}
		},
		template: `
		<BaseMessage
			:dialogId="dialogId"
			:item="item"
			:withContextMenu="false"
			:withReactions="false"
			:afterMessageWidthLimit="false"
		>
			<div
				class="bx-imol-message-multidialog-error__container"
				ref="content"
				tabindex="-1"
				data-testid="imol-message-multidialog-error-root"
			>
				<DefaultMessageContent :dialogId="dialogId" :item="item" />
			</div>
			<template v-if="needShowButton" #after-message>
				<div class="bx-imol-message-multidialog-error__keyboard">
					<UiButton
						class="bx-imol-message-multidialog-error__button"
						:size="ButtonSize.SMALL"
						:style="AirButtonStyle.FILLED_WHITE"
						:text="loc('IMOL_MESSAGE_MULTIDIALOG_ERROR_START_SESSION')"
						:loading="isSessionRequested"
						:dataset="{ testid: 'imol-message-multidialog-error-start-session-btn' }"
						@click="handleStartSession"
					/>
				</div>
			</template>
		</BaseMessage>
	`
	});

	exports.MultiDialogErrorMessage = MultiDialogErrorMessage;

})(this.BX.OpenLines.v2.Component.Message = this.BX.OpenLines.v2.Component.Message || {}, BX.Vue3, BX.Vue3.Components, BX.Messenger.v2.Component.Message, BX.Messenger.v2.Component.Message, BX.OpenLines.v2.Provider.Service);
//# sourceMappingURL=multidialog-error.bundle.js.map
