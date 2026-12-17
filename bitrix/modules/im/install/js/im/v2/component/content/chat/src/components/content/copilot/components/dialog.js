import { ChatDialog } from 'im.v2.component.dialog.chat';
import { Feature, FeatureManager } from 'im.v2.lib.feature';
import { type ImModelChat, type ImModelMessage } from 'im.v2.model';

import { CopilotScrollManager } from '../classes/copilot-scroll-manager';

import '../css/dialog.css';

// @vue/component
export const CopilotDialog = {
	name: 'CopilotDialog',
	components: { ChatDialog },
	props:
	{
		dialogId: {
			type: String,
			default: '',
		},
	},
	data(): Object
	{
		return {
			questionId: null,
			isStartScrollEnded: false,
			pendingQuestionId: null,
		};
	},
	computed:
	{
		dialog(): ImModelChat
		{
			return this.$store.getters['chats/get'](this.dialogId, true);
		},
		// the question is the last own message: it is there while the message is still being sent
		lastOwnMessageId(): ?(number | string)
		{
			const message: ?ImModelMessage = this.$store.getters['messages/getLastOwnMessage'](this.dialog?.chatId);

			return message?.id ?? null;
		},
		needsBottomSpace(): boolean
		{
			return this.questionId !== null && !this.dialog?.hasNextPage;
		},
		isQuestionAtTopAvailable(): boolean
		{
			return FeatureManager.isFeatureAvailable(Feature.isBitrixGptScrollPinAvailable)
				&& FeatureManager.isFeatureAvailable(Feature.isBitrixGptV2Available);
		},
	},
	watch:
	{
		lastOwnMessageId(messageId: ?(number | string), previousMessageId: ?(number | string))
		{
			this.onLastOwnMessageIdChange(messageId, previousMessageId);
		},
	},
	created(): void
	{
		if (!this.isQuestionAtTopAvailable)
		{
			return;
		}

		// kept out of the reactive state: the manager is handed over as it was built
		this.copilotScrollManager = new CopilotScrollManager();
		// read while the dialog is born: the main window drops the mark of a send as soon as the swap of
		// the start screen has rendered, long before the start scroll ends
		// (im/.ai/knowledge-base/notes/chat-open-scroll-position.md)
		this.isOpenedBySend = this.$store.getters['copilot/isChatOpenedBySend'](this.dialogId)
			|| this.$store.getters['copilot/isWidgetChatOpenedBySend'](this.dialogId);
	},
	mounted(): void
	{
		if (!this.isQuestionAtTopAvailable)
		{
			return;
		}

		this.copilotScrollManager.setBottomSpace(this.$refs.bottomSpace);
		this.copilotScrollManager.subscribe(CopilotScrollManager.events.onQuestionRelease, this.onQuestionRelease);
	},
	beforeUnmount(): void
	{
		if (!this.isQuestionAtTopAvailable)
		{
			return;
		}

		// the manager itself is not destroyed here: it was handed over to the dialog, which destroys it
		this.copilotScrollManager.unsubscribe(CopilotScrollManager.events.onQuestionRelease, this.onQuestionRelease);
	},
	methods:
	{
		onLastOwnMessageIdChange(messageId: ?(number | string), previousMessageId: ?(number | string)): void
		{
			if (!this.isQuestionAtTopAvailable)
			{
				return;
			}

			if (!this.isNewQuestion(messageId, previousMessageId))
			{
				// With nothing to rename to, the manager keeps the number it has: it finds nothing in the markup
				// under it and lets the question go at the first move of the person
				const holdsQuestion = this.questionId !== null;
				const questionIsStillInTheChat = messageId !== null;
				if (holdsQuestion && questionIsStillInTheChat)
				{
					this.copilotScrollManager.updateQuestionId(messageId);
					this.questionId = messageId;
				}

				return;
			}

			if (!this.isStartScrollEnded)
			{
				this.pendingQuestionId = messageId;

				return;
			}

			void this.holdQuestionAtTop(messageId);
		},
		onQuestionRelease(): void
		{
			this.questionId = null;
		},
		onStartScrollEnd(): void
		{
			this.isStartScrollEnded = true;
			const questionFromStartScreen = this.isOpenedBySend ? this.lastOwnMessageId : null;
			const questionId = this.pendingQuestionId ?? questionFromStartScreen;
			this.pendingQuestionId = null;
			if (!questionId)
			{
				return;
			}

			void this.holdQuestionAtTop(questionId, { animated: !this.isOpenedBySend });
		},
		isNewQuestion(messageId: ?(number | string), previousMessageId: ?(number | string)): boolean
		{
			if (!messageId)
			{
				return false;
			}

			const isRealIdOfTheSameQuestion = Boolean(previousMessageId)
				&& !this.$store.getters['messages/isRealMessage'](previousMessageId)
				&& this.$store.getters['messages/isRealMessage'](messageId);
			if (isRealIdOfTheSameQuestion)
			{
				return false;
			}

			const isFirstOwnMessage = !previousMessageId;
			const isPreviousStillInChat = Boolean(this.$store.getters['messages/getById'](previousMessageId)?.id);
			const isAnotherOwnMessage = isFirstOwnMessage || isPreviousStillInChat;
			const isSentFromHere = !this.$store.getters['messages/isRealMessage'](messageId);
			const isLastInChat = messageId === this.dialog?.lastMessageId;

			return isAnotherOwnMessage && (isSentFromHere || isLastInChat);
		},
		async holdQuestionAtTop(messageId: number | string, { animated = true }: { animated?: boolean } = {}): Promise<void>
		{
			this.questionId = messageId;
			// the bottom space below the content appears in this render: only after it does the scroll have
			// somewhere to go
			await this.$nextTick();
			this.copilotScrollManager.holdQuestion(messageId);
			if (animated)
			{
				void this.copilotScrollManager.animatedScrollToMessage(messageId);

				return;
			}

			this.copilotScrollManager.scrollToMessage(messageId);
		},
	},
	template: `
		<ChatDialog
			v-if="isQuestionAtTopAvailable"
			:dialogId="dialogId"
			:scrollManager="copilotScrollManager"
			@startScrollEnd="onStartScrollEnd"
		>
			<template #after-message-list>
				<div
					ref="bottomSpace"
					class="bx-im-copilot-dialog__bottom-space"
					:class="{ '--active': needsBottomSpace }"
					data-testid="im-copilot-dialog-bottom-space"
					aria-hidden="true"
				></div>
			</template>
		</ChatDialog>
		<ChatDialog v-else :dialogId="dialogId"/>
	`,
};
