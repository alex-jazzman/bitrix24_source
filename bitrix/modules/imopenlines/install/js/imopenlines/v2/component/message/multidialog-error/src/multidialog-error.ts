import { defineComponent, type PropType } from 'ui.vue3';
import { AirButtonStyle, Button as UiButton, ButtonSize } from 'ui.vue3.components.button';

import { BaseMessage } from 'im.v2.component.message.base';
import { DefaultMessageContent } from 'im.v2.component.message.elements';
import { type ImModelMessage } from 'im.v2.model';

import { MessageService, type StartSessionResult } from 'imopenlines.v2.provider.service';

import './css/multidialog-error.css';

type MultiDialogErrorItem = ImModelMessage & {
	componentParams: {
		messageId?: number,
		sessionStarted?: boolean,
	},
};

// @vue/component
export const MultiDialogErrorMessage = defineComponent({
	name: 'MultiDialogErrorMessage',
	components: { BaseMessage, DefaultMessageContent, UiButton },
	props: {
		item: {
			type: Object as PropType<MultiDialogErrorItem>,
			required: true,
		},
		dialogId: {
			type: String,
			required: true,
		},
	},
	data(): { isSessionRequested: boolean, isSessionStartedLocally: boolean }
	{
		return {
			isSessionRequested: false,
			isSessionStartedLocally: false,
		};
	},
	computed: {
		ButtonSize: () => ButtonSize,
		AirButtonStyle: () => AirButtonStyle,
		sourceMessageId(): number
		{
			return this.item.componentParams?.messageId ?? 0;
		},
		errorMessageId(): number
		{
			return Number(this.item.id) || 0;
		},
		isSessionStarted(): boolean
		{
			return this.isSessionStartedLocally || this.item.componentParams?.sessionStarted === true;
		},
		isSystemMessage(): boolean
		{
			return this.item.authorId === 0;
		},
		needShowButton(): boolean
		{
			return this.isSystemMessage && !this.isSessionStarted && this.sourceMessageId > 0;
		},
	},
	methods: {
		handleStartSession(): void
		{
			if (this.isSessionRequested)
			{
				return;
			}

			this.isSessionRequested = true;

			const messageService = new MessageService();
			void messageService.startSession(this.dialogId, this.sourceMessageId, this.errorMessageId)
				.then((result: StartSessionResult | null) => {
					if (!result)
					{
						this.isSessionRequested = false;

						return;
					}

					// the button is about to unmount, keep the focus inside the message
					(this.$refs.content as HTMLElement | undefined)?.focus();
					this.isSessionStartedLocally = true;
				});
		},
		loc(phraseCode: string): string
		{
			return this.$Bitrix.Loc.getMessage(phraseCode);
		},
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
	`,
});
