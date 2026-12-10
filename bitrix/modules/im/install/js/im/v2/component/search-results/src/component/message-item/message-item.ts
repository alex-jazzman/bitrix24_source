import { Type } from 'main.core';
import { Text2Xs, TextMd, TextXs } from 'ui.system.typography.vue';
import { defineComponent, type PropType } from 'ui.vue3';
import { Avatar as UiAvatar } from 'ui.vue3.components.avatar';

import { AvatarSize, MessageAvatar } from 'im.v2.component.elements.avatar';
import { getChatTypeSubtitle } from 'im.v2.component.search';
import { ChatType } from 'im.v2.const';
import { DateFormatter, DateTemplate } from 'im.v2.lib.date-formatter';
import { Utils } from 'im.v2.lib.utils';
import { type MessageSearchItem } from 'im.v2.provider.service.message-search';

import './message-item.css';

// The only wire code of DTO-01 that differs from the vocabulary of the client (MAP-01): every other
// code already carries a value of `ChatType`, an unknown one included.
const DIRECT_CHAT_WIRE_TYPE = 'private';

// Mini avatar of the chat, 18px by the mockup. The chat itself is not in the store on this screen,
// so the letters of its title are everything the row can draw.
const CHAT_AVATAR_SIZE = 18;

// @vue/component
export const MessageItem = defineComponent({
	name: 'MessageItem',
	components: { MessageAvatar, Text2Xs, TextMd, TextXs, UiAvatar },
	props: {
		item: {
			type: Object as PropType<MessageSearchItem>,
			required: true,
		},
		navIndex: {
			type: Number as PropType<number | null>,
			default: null,
		},
		// Mark of the keyboard cursor. The real focus stays in the query field, so the row is never
		// `:focus-visible` and the ring has to be drawn from here.
		active: {
			type: Boolean,
			default: false,
		},
	},
	// Only `openItem` and never `clickItem`: by that second event the chat search writes the picked chat
	// into its recent results and reports the pick to analytics, and a row of the message search must
	// reach neither ([P2.T1]).
	emits: ['openItem'],
	setup(): { AvatarSize: typeof AvatarSize }
	{
		return { AvatarSize };
	},
	computed: {
		chatType(): string
		{
			return this.item.chat.type === DIRECT_CHAT_WIRE_TYPE ? ChatType.user : this.item.chat.type;
		},
		// A one-to-one conversation gets no chat line at all - the author is the whole second level
		// of such a card (AC-020).
		isChatVisible(): boolean
		{
			return this.chatType !== ChatType.user && Type.isStringFilled(this.item.chat.title);
		},
		// Null both for a plain group chat and for a code nobody knows: the shared dictionary leaves its
		// default folded, and this card is the caller that keeps it that way (MAP-01).
		chatTypeSubtitle(): string | null
		{
			return getChatTypeSubtitle(this.chatType);
		},
		chatAvatarOptions(): { size: number, title: string }
		{
			return { size: CHAT_AVATAR_SIZE, title: this.item.chat.title ?? '' };
		},
		formattedDate(): string
		{
			return DateFormatter.formatByTemplate(Utils.date.cast(this.item.date), DateTemplate.recent);
		},
	},
	methods: {
		onClick(): void
		{
			this.$emit('openItem', this.item);
		},
	},
	// Segments are drawn one after another by interpolation: it escapes on its own, so the row needs no
	// `v-html` and no client-side highlighting of the query.
	template: `
		<div
			class="bx-im-search-results-message-item"
			:class="{ '--keyboard-active': active }"
			:data-id="item.messageId"
			:data-testid="'im-search-message-item-' + item.messageId"
			:data-nav-index="navIndex"
			@click="onClick"
		>
			<MessageAvatar
				aria-hidden="true"
				:messageId="item.messageId"
				:contextDialogId="item.dialogId"
				:authorId="item.author.id"
				:size="AvatarSize.XL"
			/>
			<div class="bx-im-search-results-message-item__body">
				<TextMd className="bx-im-search-results-message-item__author" wrap="truncate">
					{{ item.author.name }}
				</TextMd>
				<div v-if="isChatVisible" class="bx-im-search-results-message-item__chat">
					<UiAvatar
						aria-hidden="true"
						class="bx-im-search-results-message-item__chat-avatar"
						:options="chatAvatarOptions"
					/>
					<TextXs className="bx-im-search-results-message-item__chat-title" wrap="truncate">
						{{ item.chat.title }}
					</TextXs>
					<Text2Xs
						v-if="chatTypeSubtitle"
						className="bx-im-search-results-message-item__chat-type"
					>· {{ chatTypeSubtitle }}</Text2Xs>
				</div>
				<TextXs className="bx-im-search-results-message-item__snippet">
					<span
						v-for="(segment, index) in item.snippet"
						:key="index"
						class="bx-im-search-results-message-item__snippet-segment"
						:class="{ '--highlighted': segment.highlighted }"
					>{{ segment.text }}</span>
				</TextXs>
			</div>
			<Text2Xs className="bx-im-search-results-message-item__date">{{ formattedDate }}</Text2Xs>
		</div>
	`,
});
