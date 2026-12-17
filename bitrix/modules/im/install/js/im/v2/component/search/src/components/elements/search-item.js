import { Text } from 'main.core';
import { Vue as CheckboxVue } from 'ui.system.checkbox';

import { ChatAvatar, AvatarSize, ChatAvatarType } from 'im.v2.component.elements.avatar';
import { ChatTitleWithHighlighting, ChatTitleType } from 'im.v2.component.elements.chat-title';
import { SearchItemLayout } from 'im.v2.component.elements.search-item-layout';
import { ChatType } from 'im.v2.const';
import { DateFormatter, DateTemplate } from 'im.v2.lib.date-formatter';
import { highlightText } from 'im.v2.lib.text-highlighter';
import { Utils } from 'im.v2.lib.utils';
import { type ImModelChat } from 'im.v2.model';

import { getChatTypeSubtitle } from '../../helpers/get-chat-type-subtitle';

import '../css/search-item.css';

// The Vue component is taken from the parent extension: a direct import of ui.system.checkbox.vue
// crashes at runtime, it has an empty rel.
const { Checkbox, CheckboxSize } = CheckboxVue;

// @vue/component
export const SearchItem = {
	name: 'SearchItem',
	components: { ChatAvatar, ChatTitleWithHighlighting, SearchItemLayout, Checkbox },
	props: {
		dialogId: {
			type: String,
			required: true,
		},
		dateMessage: {
			type: String,
			default: '',
		},
		withDate: {
			type: Boolean,
			default: false,
		},
		selected: {
			type: Boolean,
			required: false,
		},
		query: {
			type: String,
			default: '',
		},
		selfChatReplace: {
			type: Boolean,
			default: true,
		},
		titleTwoLine: {
			type: Boolean,
			default: false,
		},
		active: {
			type: Boolean,
			default: false,
		},
		navIndex: {
			type: Number,
			default: null,
		},
		// An always visible checkbox at the end of the row, a click target of its own: it toggles the row
		// instead of running the action of the row itself.
		withCheckbox: {
			type: Boolean,
			default: false,
		},
	},
	emits: ['clickItem', 'toggleItem', 'openContextMenu'],
	computed:
	{
		AvatarSize: () => AvatarSize,
		CheckboxSize: () => CheckboxSize,
		dialog(): ImModelChat
		{
			return this.$store.getters['chats/get'](this.dialogId, true);
		},
		isChat(): boolean
		{
			return !this.isUser;
		},
		isUser(): boolean
		{
			return this.dialog.type === ChatType.user;
		},
		needToReplaceSelfChat(): boolean
		{
			if (!this.selfChatReplace)
			{
				return false;
			}

			return this.$store.getters['chats/isSelfChat'](this.dialogId);
		},
		avatarType(): string
		{
			if (!this.selfChatReplace)
			{
				return '';
			}

			return this.needToReplaceSelfChat ? ChatAvatarType.selfChat : '';
		},
		titleType(): string
		{
			if (!this.selfChatReplace)
			{
				return '';
			}

			return this.needToReplaceSelfChat ? ChatTitleType.selfChat : '';
		},
		position(): string
		{
			if (!this.isUser)
			{
				return '';
			}

			return this.$store.getters['users/getPosition'](this.dialogId);
		},
		userItemText(): string
		{
			if (!this.position)
			{
				return this.loc('IM_SEARCH_ITEM_USER_TYPE_GROUP_V2');
			}

			return highlightText(Text.encode(this.position), this.query);
		},
		chatItemText(): string
		{
			// The unsigned types of the shared dictionary are signed here: on this surface a plain group chat
			// and a chat of a type nobody knows have always been named a group chat.
			return getChatTypeSubtitle(this.dialog.type) ?? this.loc('IM_SEARCH_ITEM_CHAT_TYPE_GROUP_V2');
		},
		itemText(): string
		{
			if (this.needToReplaceSelfChat)
			{
				return this.selfChatText;
			}

			return this.isUser ? this.userItemText : this.chatItemText;
		},
		itemTextForTitle(): string
		{
			if (this.needToReplaceSelfChat)
			{
				return this.selfChatText;
			}

			return this.isUser ? this.position : this.chatItemText;
		},
		selfChatText(): string
		{
			return this.loc('IM_LIST_RECENT_CHAT_SELF_SUBTITLE');
		},
		formattedDate(): ?string
		{
			if (!this.dateMessage)
			{
				return null;
			}
			const date = Utils.date.cast(this.dateMessage);

			return this.formatDate(date);
		},
	},
	methods:
	{
		onClick(event: PointerEvent)
		{
			this.$emit('clickItem', {
				dialogId: this.dialogId,
				nativeEvent: event,
			});
		},
		onToggle(event: PointerEvent)
		{
			this.$emit('toggleItem', {
				dialogId: this.dialogId,
				nativeEvent: event,
			});
		},
		onRightClick(event: PointerEvent)
		{
			if (event.altKey && event.shiftKey)
			{
				return;
			}

			this.$emit('openContextMenu', { dialogId: this.dialogId, nativeEvent: event });
		},
		formatDate(date: Date): string
		{
			return DateFormatter.formatByTemplate(date, DateTemplate.recent);
		},
		loc(phraseCode: string): string
		{
			return this.$Bitrix.Loc.getMessage(phraseCode);
		},
	},
	// data-id and data-testid are the shared row contract on every search surface; data-nav-index is optional.
	template: `
		<SearchItemLayout
			:selected="selected"
			:centered="selfChatReplace"
			:keyboardActive="active"
			:data-id="dialogId"
			:data-testid="'im-search-item-' + dialogId"
			:data-nav-index="navIndex"
			@click="onClick"
			@contextmenu="onRightClick"
		>
			<template #avatar>
				<ChatAvatar
					aria-hidden="true"
					:avatarDialogId="dialogId"
					:contextDialogId="dialogId"
					:size="AvatarSize.XL"
					:customType="avatarType"
				/>
			</template>
			<template #header>
				<ChatTitleWithHighlighting
					:dialogId="dialogId"
					:textToHighlight="query"
					:customType="titleType"
					:showItsYou="!selfChatReplace"
					:twoLine="titleTwoLine"
				/>
				<div v-if="withDate && formattedDate" class="bx-im-search-item__date">
					<span>{{ formattedDate }}</span>
				</div>
			</template>
			<template #subtitle>
				<span v-if="itemText" :title="itemTextForTitle" v-html="itemText"></span>
			</template>
			<!-- Pointer target only: the state is carried by aria-selected of the row, and the keyboard
			     toggles the row with Space. The native input of the checkbox is inert, so the option holds
			     no control of its own (nested-interactive); the click is taken by the wrapper. -->
			<template v-if="withCheckbox" #end>
				<div
					class="bx-im-search-item__checkbox"
					aria-hidden="true"
					data-testid="im-search-item-checkbox"
					@click.stop="onToggle"
				>
					<Checkbox :modelValue="selected" :size="CheckboxSize.Lg" inert />
				</div>
			</template>
		</SearchItemLayout>
	`,
};
