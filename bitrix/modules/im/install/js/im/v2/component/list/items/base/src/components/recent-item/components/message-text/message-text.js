import { Loc } from 'main.core';

import { Core } from 'im.v2.application.core';
import { ChatType, MessageComponent, Settings } from 'im.v2.const';
import { Utils } from 'im.v2.lib.utils';
import { Parser } from 'im.v2.lib.parser';
import { RecentManager } from 'im.v2.lib.recent';
import { getRecentGenerationText } from 'im.v2.lib.copilot-simple-status';
import { MessageService } from 'im.v2.provider.service.message';
import { MessageAvatar, ChatAvatar, AvatarSize } from 'im.v2.component.elements.avatar';
import { type ImModelUser, type ImModelChat, type ImModelRecentItem } from 'im.v2.model';

import { MessageDraft } from './components/draft';
import { InvitationPlaceholder } from './components/invitation';
import { BirthdayPlaceholder } from './components/birthday';
import { VacationPlaceholder } from './components/vacation';

import './css/message-text.css';

const HiddenTitleByChatType = {
	[ChatType.openChannel]: Loc.getMessage('IM_LIST_ITEMS_CHAT_TYPE_OPEN_CHANNEL'),
	[ChatType.channel]: Loc.getMessage('IM_LIST_ITEMS_CHAT_TYPE_PRIVATE_CHANNEL'),
	[ChatType.generalChannel]: Loc.getMessage('IM_LIST_ITEMS_CHAT_TYPE_OPEN_CHANNEL'),
	[ChatType.taskComments]: Loc.getMessage('IM_LIST_ITEMS_CHAT_TYPE_TASK_COMMENTS'),
	default: Loc.getMessage('IM_LIST_ITEMS_CHAT_TYPE_GROUP_V2'),
};

// @vue/component
export const MessageText = {
	name: 'MessageText',
	components: {
		MessageAvatar,
		ChatAvatar,
		MessageDraft,
		InvitationPlaceholder,
		BirthdayPlaceholder,
		VacationPlaceholder,
	},
	props: {
		item: {
			type: Object,
			required: true,
		},
		message: {
			/** @type ?ImModelMessage */
			type: Object,
			default: null,
		},
		previewSourceChat: {
			/** @type ?ImModelChat */
			type: Object,
			default: null,
		},
		isDraftActive: {
			type: Boolean,
			default: false,
		},
	},
	data(): Object
	{
		return { releasePreviewMessage: null };
	},
	computed: {
		AvatarSize: () => AvatarSize,
		recentItem(): ImModelRecentItem
		{
			return this.item;
		},
		recentItemForPreview(): ImModelRecentItem
		{
			if (this.message?.id && this.message.id !== this.recentItem.messageId)
			{
				return { ...this.recentItem, messageId: this.message.id };
			}

			return this.recentItem;
		},
		dialog(): ImModelChat
		{
			return this.$store.getters['chats/get'](this.recentItem.dialogId, true);
		},
		user(): ImModelUser
		{
			return this.$store.getters['users/get'](this.recentItem.dialogId, true);
		},
		needsInvitationPlaceholder(): boolean
		{
			return this.recentItem.invitation.isActive;
		},
		needsBirthdayPlaceholder(): boolean
		{
			return RecentManager.needsBirthdayPlaceholder(this.recentItem.dialogId);
		},
		needsVacationPlaceholder(): boolean
		{
			return RecentManager.needsVacationPlaceholder(this.recentItem.dialogId);
		},
		showLastMessage(): boolean
		{
			return this.$store.getters['application/settings/get'](Settings.recent.showLastMessage);
		},
		hiddenMessageText(): string
		{
			if (this.isSelfChat)
			{
				return this.loc('IM_LIST_RECENT_CHAT_SELF_SUBTITLE');
			}

			if (this.isUser)
			{
				return this.$store.getters['users/getPosition'](this.recentItem.dialogId);
			}

			return HiddenTitleByChatType[this.dialog.type] ?? HiddenTitleByChatType.default;
		},
		isLastMessageAuthor(): boolean
		{
			return this.showLastMessage && this.message.authorId === Core.getUserId();
		},
		canShowAuthorAvatar(): boolean
		{
			return Boolean(this.message);
		},
		messageText(): string
		{
			if (!this.message)
			{
				return this.hiddenMessageText;
			}

			if (this.message?.isDeleted)
			{
				return this.loc('IM_LIST_RECENT_DELETED_MESSAGE');
			}

			if (!this.showLastMessage)
			{
				return this.hiddenMessageText;
			}

			const generationText = getRecentGenerationText(
				this.message,
				this.$store.getters['messages/builder/getBlocks'](this.message.id),
				{
					thinking: Loc.getMessage('AIASSISTANT_BOT_THINKING_MESSAGE'),
					stopping: Loc.getMessage('AIASSISTANT_STOP_PRESENTATION_STOPPING'),
					stopped: Loc.getMessage('AIASSISTANT_STOP_PRESENTATION_STOPPED'),
				},
				this.$store.getters['messages/getPreviewLoadState'](this.message.id),
			);
			if (generationText !== null)
			{
				return Parser.purifyText(generationText);
			}

			const isContactMessage = this.message.componentId === MessageComponent.contactMessage;
			const formattedText = isContactMessage
				? `${this.loc('IM_LIST_RECENT_CONTACT')} ${Parser.purifyText(this.message.text)}`.trim()
				: Parser.purifyRecent(this.recentItemForPreview)
			;
			if (!formattedText)
			{
				return this.hiddenMessageText;
			}

			return formattedText;
		},
		formattedMessageText(): string
		{
			const SPLIT_INDEX = 27;

			return Utils.text.insertUnseenWhitespace(this.messageText, SPLIT_INDEX);
		},
		isUser(): boolean
		{
			return this.dialog.type === ChatType.user;
		},
		isChat(): boolean
		{
			return !this.isUser;
		},
		isSelfChat(): boolean
		{
			return this.$store.getters['chats/isSelfChat'](this.recentItem.dialogId);
		},
	},
	watch: {
		'message.id': {
			immediate: true,
			handler()
			{
				this.updatePreviewDemand();
			},
		},
		showLastMessage()
		{
			this.updatePreviewDemand();
		},
	},
	beforeUnmount()
	{
		this.releasePreviewMessage?.();
		this.releasePreviewMessage = null;
	},
	methods: {
		updatePreviewDemand(): void
		{
			this.releasePreviewMessage?.();
			this.releasePreviewMessage = this.showLastMessage && this.message?.id
				? MessageService.getPreviewLoader().retain(this.message.id) : null;
		},
		loc(phraseCode: string, replacements: {[string]: string} = {}): string
		{
			return this.$Bitrix.Loc.getMessage(phraseCode, replacements);
		},
	},
	template: `
		<div class="bx-im-list-recent-item__message_container">
			<span class="bx-im-list-recent-item__message_text" data-testid="recent-item-subtitle">
				<MessageDraft v-if="isDraftActive" :draftText="recentItem.draft.text" />
				<InvitationPlaceholder v-else-if="needsInvitationPlaceholder" />
				<BirthdayPlaceholder v-else-if="needsBirthdayPlaceholder" />
				<VacationPlaceholder v-else-if="needsVacationPlaceholder" :vacationDate="user.absent" />
				<template v-else>
					<template v-if="previewSourceChat">
						<ChatAvatar
							:avatarDialogId="previewSourceChat.dialogId"
							:contextDialogId="previewSourceChat.dialogId"
							:size="AvatarSize.XXS"
							:withTooltip="false"
							class="bx-im-list-recent-item__author-avatar"
							data-testid="recent-item-preview-source-avatar"
						/>
						<span
							class="bx-im-list-recent-item__preview-source-name"
							data-testid="recent-item-preview-source-name"
						>
							{{ previewSourceChat.name }}:
						</span>
					</template>
					<template v-else-if="canShowAuthorAvatar">
						<span v-if="isLastMessageAuthor" class="bx-im-list-recent-item__self_author-icon"></span>
						<MessageAvatar
							v-else-if="isChat && message.authorId"
							:messageId="message.id"
							:authorId="message.authorId"
							:size="AvatarSize.XXS"
							class="bx-im-list-recent-item__author-avatar"
						/>
					</template>
					<span>{{ formattedMessageText }}</span>
				</template>
			</span>
		</div>
	`,
};
