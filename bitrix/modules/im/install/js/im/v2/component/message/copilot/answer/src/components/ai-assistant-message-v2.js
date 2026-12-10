import { BaseMessage } from 'im.v2.component.message.base';
import { AuthorTitle, DefaultMessageContent, MessageKeyboard, MessageStatus } from 'im.v2.component.message.elements';
import { KeyboardButtonType, RestMethod, type KeyboardButtonConfig } from 'im.v2.const';
import { Analytics } from 'im.v2.lib.analytics';
import { CopilotManager, isCopilotGenerationActive } from 'im.v2.lib.copilot';
import { Notifier } from 'im.v2.lib.notifier';
import { runAction } from 'im.v2.lib.rest';
import { type ImModelMessage } from 'im.v2.model';

import { MessageVisibility, type VisibilitySubscription } from '../classes/message-visibility';

import {
	RegenerateDecision,
	RegenerateErrorReason,
	type RegenerateDecisionType,
} from '../const/const';

import { BottomPanel } from './bottom-panel';

import '../css/ai-assistant-message-v2.css';

// @vue/component
export const AiAssistantMessageV2 = {
	name: 'AiAssistantMessageV2',
	components: {
		AuthorTitle,
		BaseMessage,
		BottomPanel,
		MessageKeyboard,
		MessageStatus,
		DefaultMessageContent,
	},
	props: {
		item: {
			type: Object,
			required: true,
		},
		dialogId: {
			type: String,
			required: true,
		},
		withTitle: {
			type: Boolean,
			default: true,
		},
	},
	data(): { isMessageVisible: boolean, visibilitySubscription: ?VisibilitySubscription }
	{
		return {
			isMessageVisible: false,
			visibilitySubscription: null,
		};
	},
	computed: {
		message(): ImModelMessage
		{
			return this.item;
		},
		// A show is a button the user could actually see: the list mounts loaded messages far
		// outside the viewport, and counting those would both inflate the metric and burn the
		// per-message deduplication before the real show happens.
		isRegenerateShown(): boolean
		{
			return this.isMessageVisible && this.copilotManager.isRegenerateAvailable(this.message, this.dialogId);
		},
		isError(): boolean
		{
			return this.copilotManager.isErrorMessage(this.message.id);
		},
		isFooterAvailable(): boolean
		{
			return this.copilotManager.isMessageFooterAvailable(this.message.id);
		},
		isContextMenuAvailable(): boolean
		{
			return !this.copilotManager.isProcessingMessage(this.message.id);
		},
		isThinking(): boolean
		{
			const blocks = this.$store.getters['messages/builder/getBlocks'](this.message.id);

			return blocks.some((block) => block.type === 'aiAssistantSearch');
		},
		isGenerationActive(): boolean
		{
			return isCopilotGenerationActive(this.message, this.$store);
		},
		isActionsAvailable(): boolean
		{
			return !this.isGenerationActive && this.isContextMenuAvailable;
		},
		hasKeyboard(): boolean
		{
			return this.message.keyboard.length > 0;
		},
		suggestsCount(): number
		{
			return this.message.keyboard.filter(
				(button: KeyboardButtonConfig) => button.type === KeyboardButtonType.button,
			).length;
		},
	},
	watch: {
		// the component of a message is reused when the list swaps the answer under it
		'message.id': function onAnswerChange(): void
		{
			this.unsubscribeFromVisibility();
			this.isMessageVisible = false;
			this.subscribeToVisibility();
		},
		isRegenerateShown(isShown: boolean): void
		{
			if (isShown)
			{
				Analytics.getInstance().copilot.onShowRegenerate(this.dialogId, this.message.id);
			}
		},
	},
	// the manager is read by watchers, and those are created before created() runs
	setup(): Object
	{
		return { copilotManager: new CopilotManager() };
	},
	mounted()
	{
		this.subscribeToVisibility();
	},
	beforeUnmount()
	{
		this.unsubscribeFromVisibility();
	},
	methods: {
		subscribeToVisibility(): void
		{
			this.visibilitySubscription = MessageVisibility.subscribe(
				this.$Bitrix.eventEmitter,
				this.dialogId,
				this.message.id,
				this.onVisibilityChange,
			);
		},
		unsubscribeFromVisibility(): void
		{
			this.visibilitySubscription?.stop();
			this.visibilitySubscription = null;
		},
		onVisibilityChange(isVisible: boolean): void
		{
			this.isMessageVisible = isVisible;

			if (isVisible && this.hasKeyboard)
			{
				Analytics.getInstance().copilot.onShowSuggestedPrompts(this.dialogId, this.message.id, this.suggestsCount);
			}
		},
		onSuggestedPromptClick(): void
		{
			Analytics.getInstance().copilot.onClickSuggestedPrompt(this.dialogId, this.suggestsCount);
		},
		async onRegenerate(): Promise<void>
		{
			if (this.copilotManager.isRegenerateLocked(this.dialogId))
			{
				return;
			}

			// the answer could have stopped being eligible between the render and the click
			if (!this.copilotManager.isRegenerateAvailable(this.message, this.dialogId))
			{
				return;
			}

			Analytics.getInstance().copilot.onClickRegenerate(this.dialogId, this.message.id);
			const attemptId = this.copilotManager.lockRegenerate(this.dialogId, this.message.id);

			try
			{
				const { decision, reason, errorText } = await runAction(RestMethod.imV2CopilotMessageRegenerate, {
					data: { messageId: this.message.id },
				});

				this.applyRegenerateDecision(attemptId, decision, reason, errorText);
			}
			catch
			{
				// a rejected call is an error of the request, not a decision about the attempt
				this.copilotManager.releaseRegenerateAttempt(this.dialogId, attemptId);
				Notifier.onDefaultError();
			}
		},
		applyRegenerateDecision(
			attemptId: string,
			decision: ?RegenerateDecisionType,
			reason: ?string,
			errorText: ?string,
		): void
		{
			// accepted: the lock stays until the generation starts or the upper bound is reached
			if (decision === RegenerateDecision.accepted)
			{
				this.copilotManager.holdRegenerateUntilGeneration(this.dialogId, attemptId);

				return;
			}

			this.copilotManager.releaseRegenerateAttempt(this.dialogId, attemptId);

			// a silent refusal and a missing decision tell the user nothing
			if (decision !== RegenerateDecision.error)
			{
				return;
			}

			// a limit is announced by aiassistant itself
			if (reason === RegenerateErrorReason.limit)
			{
				return;
			}

			// the subscriber may say what exactly went wrong; without its phrase - the standard one
			Notifier.onCopilotRegenerateError(errorText);
		},
		loc(phraseCode: string, replacements: {[p: string]: string} = {}): string
		{
			return this.$Bitrix.Loc.getMessage(phraseCode, replacements);
		},
	},
	template: `
		<BaseMessage
			:item="item"
			:dialogId="dialogId"
			:withError="isError"
			:withContextMenu="isActionsAvailable"
			:withReactions="isActionsAvailable"
			class="bx-im-message-ai-assistant-v2-base-message__container"
			:class="{'--thinking': isThinking}"
		>
			<div v-if="isThinking" class="bx-im-message-ai-assistant-v2-answer__glow"></div>
			<div class="bx-im-message-default__container bx-im-message-ai-assistant-v2-answer__container" :class="{'--error': isError}">
				<AuthorTitle :item="item" />
				<div class="bx-im-message-default-content__container bx-im-message-default-content__scope">
					<DefaultMessageContent
						:item="item"
						:dialogId="dialogId"
						:withAttach="false"
						:withMessageStatus="false"
						:withBuilder="true"
						:withReactions="isActionsAvailable"
					/>
					<div v-if="isError" class="bx-im-message-default-content__bottom-panel">
						<div class="bx-im-message-default-content__status-container">
							<MessageStatus :item="message" />
						</div>
					</div>
				</div>
			</div>
			<BottomPanel v-if="isFooterAvailable" :message="message" :dialogId="dialogId" class="bx-im-message-ai-assistant-v2-answer__bottom-panel" @regenerate="onRegenerate" />
			<template #after-message v-if="hasKeyboard">
				<MessageKeyboard :item="message" :dialogId="dialogId" @click="onSuggestedPromptClick" />
			</template>
		</BaseMessage>
	`,
};
