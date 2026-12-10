import { Runtime } from 'main.core';
import { defineComponent, type PropType } from 'ui.vue3';
import { BIcon, Outline as OutlineIcons } from 'ui.icon-set.api.vue';
import { Reaction } from 'ui.reaction.item.vue';
import 'ui.icon-set.outline';

import { AvatarSize, ChatAvatar } from 'im.v2.component.elements.avatar';
import { ChatTitle } from 'im.v2.component.elements.chat-title';
import { DateFormatter } from 'im.v2.lib.date-formatter';

import { type AudienceRow } from '../classes/tail-service';

const REACTION_SIZE = 18;
const VIEWED_ICON_SIZE = 24;
const SUBTITLE_HEART_SIZE = 12;

type SetupResult = {
	AvatarSize: typeof AvatarSize,
	OutlineIcons: typeof OutlineIcons,
	REACTION_SIZE: number,
	VIEWED_ICON_SIZE: number,
	SUBTITLE_HEART_SIZE: number,
};

// @vue/component
export const MessageAudienceRow = defineComponent({
	name: 'MessageAudienceRow',
	components: { BIcon, ChatAvatar, ChatTitle, Reaction },
	props: {
		row: {
			type: Object as PropType<AudienceRow>,
			required: true,
		},
		contextDialogId: {
			type: String,
			required: true,
		},
	},
	emits: ['select'],
	setup(): SetupResult
	{
		return { AvatarSize, OutlineIcons, REACTION_SIZE, VIEWED_ICON_SIZE, SUBTITLE_HEART_SIZE };
	},
	computed: {
		userDialogId(): string
		{
			return this.row.userId.toString();
		},
		isReactionRow(): boolean
		{
			return this.row.reaction !== null;
		},
		formattedDate(): string
		{
			const date = DateFormatter.formatReadDate(this.row.date);

			// The date starts the subtitle, so relative words such as "today" are capitalized.
			return date.charAt(0).toUpperCase() + date.slice(1);
		},
	},
	methods: {
		async handleUserClick(): Promise<void>
		{
			this.$emit('select');
			// lazy: the im.public facade self-initializes on load and must not be a static dependency of this element
			type PublicExports = { Messenger: { openChat: (dialogId: string) => Promise<void> } };
			try
			{
				const { Messenger } = (await Runtime.loadExtension('im.public')) as unknown as PublicExports;
				await Messenger.openChat(this.userDialogId);
			}
			catch (error)
			{
				console.error('MessageAudienceRow: failed to open the chat with the user', error);
			}
		},
	},
	template: `
		<div class="bx-im-message-audience-popup__row" @click="handleUserClick">
			<div class="bx-im-message-audience-popup__row-avatar">
				<ChatAvatar
					:avatarDialogId="userDialogId"
					:contextDialogId="contextDialogId"
					:size="AvatarSize.M"
				/>
			</div>
			<div class="bx-im-message-audience-popup__row-info">
				<ChatTitle :dialogId="userDialogId" :showItsYou="false" class="bx-im-message-audience-popup__row-name" />
				<div class="bx-im-message-audience-popup__row-subtitle">
					<BIcon
						v-if="isReactionRow"
						:name="OutlineIcons.HEART"
						:size="SUBTITLE_HEART_SIZE"
						color="var(--ui-color-base-4)"
					/>
					<span class="bx-im-message-audience-popup__row-date">{{ formattedDate }}</span>
				</div>
			</div>
			<div v-if="isReactionRow" class="bx-im-message-audience-popup__row-reaction">
				<Reaction :name="row.reaction" :size="REACTION_SIZE" />
			</div>
			<div v-else class="bx-im-message-audience-popup__row-viewed">
				<BIcon :name="OutlineIcons.DOUBLE_CHECK" :size="VIEWED_ICON_SIZE" color="var(--ui-color-base-5)" />
			</div>
		</div>
	`,
});
