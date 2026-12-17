import 'main.date';

import { ChatAvatar, AvatarSize, ChatAvatarType } from 'im.v2.component.elements.avatar';
import { ChatTitle, ChatTitleType } from 'im.v2.component.elements.chat-title';
import { EntityLink, EntityLinkAppearance, hasEntityLink } from 'im.v2.component.elements.entity-link';
import { InputActionIndicator } from 'im.v2.component.list.items.elements.input-action-indicator';
import { ActionByRole, Settings, Layout, ChatType, ChatEntityLinkType } from 'im.v2.const';
import 'im.v2.css.classes';
import { Analytics } from 'im.v2.lib.analytics';
import { showsNestedPreview } from 'im.v2.lib.collab';
import { DateFormatter, DateTemplate } from 'im.v2.lib.date-formatter';
import { Feature, FeatureManager } from 'im.v2.lib.feature';
import { MuteManager } from 'im.v2.lib.mute';
import { RecentManager } from 'im.v2.lib.recent';
import { LayoutManager } from 'im.v2.lib.layout';
import { PermissionManager } from 'im.v2.lib.permission';
import { type ImModelRecentItem, type ImModelChat, type ImModelLayout, type ImModelMessage } from 'im.v2.model';

import { AvatarCounter } from './components/avatar-counter';
import { ItemCounters } from './components/item-counter';
import { MessageStatus } from './components/message-status';
import { MessageText } from './components/message-text/message-text';

import './css/recent-item.css';
import './css/entity-link.css';

// @vue/component
export const BaseRecentItem = {
	name: 'BaseRecentItem',
	components: {
		ChatAvatar,
		ChatTitle,
		MessageText,
		MessageStatus,
		AvatarCounter,
		ItemCounters,
		InputActionIndicator,
		EntityLink,
	},
	inject: {
		avatarsOnly: {
			default: false,
		},
	},
	props: {
		item: {
			type: Object,
			required: true,
		},
		withCounter: {
			type: Boolean,
			default: true,
		},
		withChildrenCounter: {
			type: Boolean,
			default: true,
		},
		withMessageStatus: {
			type: Boolean,
			default: true,
		},
		withPinStatus: {
			type: Boolean,
			default: true,
		},
		// Told by the list, not read off the row: the same chat is pinned in one folder and loose
		// in another, so the flag belongs to the block the row is rendered in.
		isPinned: {
			type: Boolean,
			required: true,
		},
		withInputIndicator: {
			type: Boolean,
			default: true,
		},
		withDraft: {
			type: Boolean,
			default: true,
		},
		forceOwnMessage: {
			type: Boolean,
			default: false,
		},
	},
	computed: {
		AvatarSize: () => AvatarSize,
		EntityLinkAppearance: () => EntityLinkAppearance,
		recentItem(): ImModelRecentItem
		{
			return this.item;
		},
		dialog(): ImModelChat
		{
			return this.$store.getters['chats/get'](this.recentItem.dialogId, true);
		},
		layout(): ImModelLayout
		{
			return this.$store.getters['application/getLayout'];
		},
		formattedDate(): string
		{
			if (this.needsBirthdayPlaceholder)
			{
				return this.loc('IM_LIST_RECENT_BIRTHDAY_DATE');
			}

			return this.formatDate(this.itemDate);
		},
		itemDate(): ?Date
		{
			if (this.isDraftActive && this.recentItem.draft.date)
			{
				return this.recentItem.draft.date;
			}

			// Only a row forced to show its own message is dated by that message. Any other row keeps
			// the date it is sorted by: dating it by the message it shows would put a row lifted by
			// nested chat activity above rows with a date newer than the one it prints.
			if (this.forceOwnMessage)
			{
				return this.displayedMessage?.date ?? this.recentItem.lastActivityDate;
			}

			return RecentManager.getSortDate(this.recentItem.dialogId);
		},
		// The single source of the message the row shows: the text and the delivery status icon
		// both decide on it, so they can not drift apart.
		displayedMessage(): ?ImModelMessage
		{
			if (this.forceOwnMessage)
			{
				return this.$store.getters['recent/getOwnMessage'](this.recentItem.dialogId);
			}

			return this.$store.getters['recent/getMessage'](this.recentItem.dialogId);
		},
		// The chat the shown message came from, when it is not the chat of the row itself.
		// The row answers it for the text element: the caption follows the message the row shows.
		previewSourceChat(): ?ImModelChat
		{
			if (this.forceOwnMessage || !showsNestedPreview(this.recentItem.dialogId))
			{
				return null;
			}

			const shownChatId = this.$store.getters['recent/getShownChatId'](this.recentItem.dialogId);

			return this.$store.getters['chats/getByChatId'](shownChatId) ?? null;
		},
		isSelfChat(): boolean
		{
			return this.$store.getters['chats/isSelfChat'](this.recentItem.dialogId);
		},
		// The counter of the row is dimmed by the whole answer about the sound of the chat: the mute the
		// person set on it and the rule of a folder it belongs to. The mark by the title keeps to the
		// first half alone - it says "I turned this chat off", and a folder never turns it on again.
		isChatMuted(): boolean
		{
			return MuteManager.isMutedByChatId(this.dialog.chatId);
		},
		avatarType(): string
		{
			return this.isSelfChat ? ChatAvatarType.selfChat : '';
		},
		chatTitleType(): string
		{
			return this.isSelfChat ? ChatTitleType.selfChat : '';
		},
		isChatSelected(): boolean
		{
			const isChatLayout = LayoutManager.getInstance().isChatLayout(this.layout.name);
			const isUpdateChatLayout = this.layout.name === Layout.updateChat;
			if (!isChatLayout && !isUpdateChatLayout)
			{
				return false;
			}

			return this.layout.entityId === this.recentItem.dialogId;
		},
		accessibleName(): string
		{
			// Explicit accessible name = chat title only, so the screen reader announces the
			// chat instead of reading the whole row (unread counter, indicators, preview).
			if (this.isSelfChat)
			{
				return this.loc('IM_CHAT_TITLE_MY_NOTES');
			}

			if (this.dialog.type === ChatType.user)
			{
				return this.$store.getters['users/get'](this.recentItem.dialogId, true).name;
			}

			return this.dialog.name;
		},
		hasActiveInputAction(): boolean
		{
			return this.$store.getters['chats/inputActions/isChatActive'](this.recentItem.dialogId);
		},
		showActiveInputAction(): boolean
		{
			return this.withInputIndicator && this.hasActiveInputAction;
		},
		needsBirthdayPlaceholder(): boolean
		{
			return RecentManager.needsBirthdayPlaceholder(this.recentItem.dialogId);
		},
		showLastMessage(): boolean
		{
			return this.$store.getters['application/settings/get'](Settings.recent.showLastMessage);
		},
		canSend(): boolean
		{
			if (this.dialog.isTextareaEnabled === false)
			{
				return false;
			}

			return PermissionManager.getInstance().canPerformActionByRole(
				ActionByRole.send,
				this.dialog.dialogId,
			);
		},
		isDraftActive(): boolean
		{
			return this.withDraft && this.canSend && Boolean(this.recentItem.draft.text);
		},
		invitation(): { isActive: boolean, originator: number, canResend: boolean }
		{
			return this.recentItem.invitation;
		},
		showEntityLink(): boolean
		{
			const isAvailable = FeatureManager.isFeatureAvailable(Feature.isVibecodeAppOpenButtonAvailable);
			const isApplicationChat = this.dialog.entityLink?.type === ChatEntityLinkType.vibecodeApp;

			return isAvailable && !this.avatarsOnly && isApplicationChat && hasEntityLink(this.dialog);
		},
		wrapClasses(): { [string]: boolean }
		{
			return {
				'--pinned': this.isPinned,
				'--selected': this.isChatSelected,
				'--no-text': !this.showLastMessage,
			};
		},
	},
	methods: {
		onEntityLinkClick(): void
		{
			Analytics.getInstance().chatEntities.onRecentEntityLinkClick(this.recentItem.dialogId);
		},
		formatDate(date: ?Date): string
		{
			// у элемента может не быть даты вовсе (например, канал без сообщений и активности)
			if (!date)
			{
				return '';
			}

			return DateFormatter.formatByTemplate(date, DateTemplate.recent);
		},
		loc(phraseCode: string): string
		{
			return this.$Bitrix.Loc.getMessage(phraseCode);
		},
	},
	template: `
		<div
			:data-id="recentItem.dialogId"
			:data-testid="'im-recent-item-' + recentItem.dialogId"
			:class="wrapClasses"
			class="bx-im-list-recent-item__wrap --focus-visible"
			role="button"
			tabindex="-1"
			:aria-current="isChatSelected"
			:aria-label="accessibleName"
		>
			<div class="bx-im-list-recent-item__container">
				<div class="bx-im-list-recent-item__avatar_container">
					<div v-if="invitation.isActive" class="bx-im-list-recent-item__avatar_invitation"></div>
					<div v-else class="bx-im-list-recent-item__avatar_content">
						<ChatAvatar
							:avatarDialogId="recentItem.dialogId"
							:contextDialogId="recentItem.dialogId"
							:size="AvatarSize.XL"
							:withSpecialTypeIcon="!hasActiveInputAction"
							:customType="avatarType"
						/>
						<InputActionIndicator v-if="showActiveInputAction" />
					</div>
					<AvatarCounter
						v-if="avatarsOnly"
						:item="recentItem"
						:isChatMuted="isChatMuted"
						:isSelected="isChatSelected"
					/>
				</div>
				<div class="bx-im-list-recent-item__content_container">
					<div class="bx-im-list-recent-item__content_header">
						<slot name="title">
							<ChatTitle
								:dialogId="recentItem.dialogId"
								:withMute="true"
								:withAutoDelete="true"
								:customType="chatTitleType"
								:showItsYou="false"
							/>
						</slot>
						<div class="bx-im-list-recent-item__date">
							<MessageStatus
								v-if="withMessageStatus"
								:item="item"
								:message="displayedMessage"
								:isDraftActive="isDraftActive"
								:isSelected="isChatSelected"
							/>
							<span data-testid="recent-item-date">{{ formattedDate }}</span>
						</div>
					</div>
					<div class="bx-im-list-recent-item__content_bottom">
						<MessageText
							:item="recentItem"
							:message="displayedMessage"
							:previewSourceChat="previewSourceChat"
							:isDraftActive="isDraftActive"
						/>
						<ItemCounters
							v-if="withCounter || showEntityLink"
							:withCounter="withCounter"
							:compactMode="showEntityLink"
							:withPinStatus="withPinStatus && !showEntityLink"
							:isPinned="isPinned"
							:withChildrenCounter="withChildrenCounter"
							:item="recentItem"
							:isChatMuted="isChatMuted"
							:isSelected="isChatSelected"
						>
							<template #default>
								<EntityLink
									v-if="showEntityLink"
									:dialogId="recentItem.dialogId"
									:appearance="EntityLinkAppearance.button"
									:withEntityName="false"
									@click="onEntityLinkClick"
									@auxclick.middle="onEntityLinkClick"
								/>
							</template>
						</ItemCounters>
					</div>
				</div>
			</div>
		</div>
	`,
};
