import { ChatType } from 'im.v2.const';
import { ChatAvatar, AvatarSize, ChatAvatarType } from 'im.v2.component.elements.avatar';
import { CounterManager } from 'im.v2.lib.counter';
import { MuteManager } from 'im.v2.lib.mute';

import type { JsonObject } from 'main.core';
import type { ImModelRecentItem, ImModelChat } from 'im.v2.model';

// @vue/component
export const RecentItem = {
	name: 'RecentItem',
	components: { ChatAvatar },
	props:
	{
		item: {
			type: Object,
			required: true,
		},
	},
	data(): JsonObject
	{
		return {};
	},
	computed:
	{
		AvatarSize: () => AvatarSize,
		recentItem(): ImModelRecentItem
		{
			return this.item;
		},
		dialog(): ImModelChat
		{
			return this.$store.getters['chats/get'](this.recentItem.dialogId, true);
		},
		isUser(): boolean
		{
			return this.dialog.type === ChatType.user;
		},
		// The whole answer about the sound of the chat, the same one the full row dims its counter by:
		// the mute the person set on the chat and the rule of a folder the chat belongs to.
		isChatMuted(): boolean
		{
			return MuteManager.isMutedByChatId(this.dialog.chatId);
		},
		invitation(): { isActive: boolean, originator: number, canResend: boolean }
		{
			return this.recentItem.invitation;
		},
		totalCounter(): number
		{
			return this.chatCounter + this.childrenCounter;
		},
		chatCounter(): number
		{
			return this.$store.getters['counters/getDisplayCounterByChatId'](this.dialog.chatId);
		},
		childrenCounter(): number
		{
			return this.$store.getters['counters/getChildrenTotalCounter'](this.dialog.chatId);
		},
		formattedCounter(): string
		{
			return CounterManager.formatCounter(this.totalCounter);
		},
		wrapClasses(): Object
		{
			return { '--pinned': this.recentItem.pinned };
		},
		itemClasses(): Object
		{
			return { '--no-counter': this.totalCounter === 0 };
		},
		avatarType(): string
		{
			const isSelfChat = this.$store.getters['chats/isSelfChat'](this.recentItem.dialogId);

			return isSelfChat ? ChatAvatarType.selfChat : '';
		},
	},
	methods:
	{
		loc(phraseCode: string): string
		{
			return this.$Bitrix.Loc.getMessage(phraseCode);
		},
	},
	// language=Vue
	template: `
		<div :data-id="recentItem.dialogId" :class="wrapClasses" class="bx-im-list-recent-compact-item__wrap">
			<div :class="itemClasses" class="bx-im-list-recent-compact-item__container" ref="container">
				<div class="bx-im-list-recent-compact-item__avatar_container">
					<div v-if="invitation.isActive" class="bx-im-list-recent-compact-item__avatar_invitation"></div>
					<ChatAvatar 
						v-else 
						:contextDialogId="recentItem.dialogId"
						:avatarDialogId="recentItem.dialogId"
						:size="AvatarSize.M" 
						:withSpecialTypes="false"
						:customType="avatarType"
					/>
					<div v-if="totalCounter > 0" :class="{'--muted': isChatMuted}" class="bx-im-list-recent-compact-item__avatar_counter">
						{{ formattedCounter }}
					</div>
				</div>
			</div>
		</div>
	`,
};
