import { BIcon, Outline } from 'ui.icon-set.api.vue';
import 'ui.icon-set.outline';

import { ChatType } from 'im.v2.const';
import { Core } from 'im.v2.application.core';
import { Parser } from 'im.v2.lib.parser';

import { CounterControl } from './counter-control';
import { PositionStripe } from './position-stripe';

import './css/header-pin.css';

import type { ImModelMessage, ImModelUser } from 'im.v2.model';

// The mark rides next to the title, so it is the size of the line.
const MARK_ICON_SIZE = 16;

// @vue/component
export const HeaderPin = {
	name: 'HeaderPin',
	components:
	{
		BIcon,
		CounterControl,
		PositionStripe,
	},
	props:
	{
		message: {
			type: Object,
			required: true,
		},
		isPersonalPin: {
			type: Boolean,
			required: true,
		},
		// One-based position of the pin across both kinds of mark.
		messagePosition: {
			type: Number,
			required: true,
		},
		showUnpinIcon: {
			type: Boolean,
			required: true,
		},
		totalPinCounter: {
			type: Number,
			required: true,
		},
		isSingleEntry: {
			type: Boolean,
			required: true,
		},
		// The set of the chat is still being read: the stripe of the position and the numbers of the
		// control are not shown over it.
		isSetComplete: {
			type: Boolean,
			default: true,
		},
		contextDialogId: {
			type: String,
			required: true,
		},
		isListOpened: {
			type: Boolean,
			required: true,
		},
	},
	emits: ['toggleList', 'messageUnpin', 'messageClick'],
	data(): { isPreviewOverflowing: boolean }
	{
		return {
			// The preview does not fit its row: it fades to the right and gets an ellipsis of its own.
			isPreviewOverflowing: false,
		};
	},
	computed:
	{
		Outline: () => Outline,
		MARK_ICON_SIZE: () => MARK_ICON_SIZE,
		typedMessage(): ImModelMessage
		{
			return this.message;
		},
		authorId(): number
		{
			return this.typedMessage.authorId;
		},
		author(): ImModelUser
		{
			return this.$store.getters['users/get'](this.authorId);
		},
		isOwnMessage(): boolean
		{
			return this.authorId === Core.getUserId();
		},
		text(): string
		{
			return Parser.purifyMessage(this.typedMessage);
		},
		isCommentChatContext(): boolean
		{
			const dialog = this.$store.getters['chats/get'](this.contextDialogId, true);

			return dialog.type === ChatType.comment;
		},
		// One title for both kinds of mark: the kind is told by the mark next to it.
		title(): string
		{
			if (this.isCommentChatContext)
			{
				return this.loc('IM_DIALOG_CHAT_PINNED_TITLE_IN_CHANNEL');
			}

			return this.loc(
				this.isSingleEntry
					? 'IM_DIALOG_CHAT_PINNED_TITLE'
					: 'IM_DIALOG_CHAT_PINNED_TITLE_MULTIPLE',
			);
		},
		authorLabel(): string
		{
			if (!this.author)
			{
				return '';
			}

			const name = this.isOwnMessage ? this.loc('IM_DIALOG_CHAT_PINNED_HEADER_AUTHOR_YOU') : this.author.name;

			return `${name}:`;
		},
		markLabel(): string
		{
			return this.loc('IM_DIALOG_CHAT_PINNED_LIST_ITEM_MARK_PERSONAL');
		},
		// The two kinds are taken off by different actions, so the name says which one this is.
		unpinLabel(): string
		{
			return this.isPersonalPin
				? this.loc('IM_DIALOG_CHAT_PINNED_LIST_ITEM_UNPIN_PERSONAL')
				: this.loc('IM_DIALOG_CHAT_PINNED_LIST_ITEM_UNPIN_COMMON');
		},
		stripeIndex(): number
		{
			return this.messagePosition - 1;
		},
	},
	watch:
	{
		// A new text is a new width: measured once it is on screen.
		text(): void
		{
			this.$nextTick(this.measurePreview);
		},
	},
	mounted()
	{
		// The row changes its width with the bar, and only a measurement tells whether the text fits.
		this.previewObserver = new ResizeObserver(() => this.measurePreview());
		this.previewObserver.observe(this.$el);
		this.measurePreview();
	},
	beforeUnmount()
	{
		this.previewObserver?.disconnect();
	},
	methods:
	{
		measurePreview(): void
		{
			const text = this.$refs.previewText;

			if (!text)
			{
				return;
			}

			this.isPreviewOverflowing = text.scrollWidth > text.clientWidth + 1;
		},
		loc(phraseCode: string): string
		{
			return this.$Bitrix.Loc.getMessage(phraseCode);
		},
	},
	template: `
		<div class="bx-im-dialog-chat__pin-header" data-testid="im-pinned-header-pin">
			<PositionStripe v-if="isSetComplete" :total="totalPinCounter" :index="stripeIndex" />
			<button
				type="button"
				class="bx-im-dialog-chat__pin-header_wrapper"
				data-testid="im-pinned-header-message"
				@click="$emit('messageClick', typedMessage.id)"
			>
				<!-- keyed by the message: the old content goes at once, the new one comes up from below -->
				<span :key="typedMessage.id" class="bx-im-dialog-chat__pin-header_body">
					<span class="bx-im-dialog-chat__pin-header_title-row">
						<span class="bx-im-dialog-chat__pin-header_title">{{ title }}</span>
						<span
							v-if="isPersonalPin"
							class="bx-im-dialog-chat__pinned_item_mark"
							data-testid="im-pinned-header-mark"
						>
							<BIcon :name="Outline.PIN" :size="MARK_ICON_SIZE" />
							<span class="bx-im-dialog-chat__pinned_item_mark_label">{{ markLabel }}</span>
						</span>
					</span>
					<span class="bx-im-dialog-chat__pin-header_content">
						<span v-if="author" class="bx-im-dialog-chat__pin-header_user">{{ authorLabel }}</span>
						<span
							class="bx-im-dialog-chat__pin-header_preview"
							:class="{ '--overflow': isPreviewOverflowing }"
						>
							<span ref="previewText" class="bx-im-dialog-chat__pin-header_text">{{ text }}</span>
							<span
								v-if="isPreviewOverflowing"
								class="bx-im-dialog-chat__pin-header_ellipsis"
								aria-hidden="true"
							>…</span>
						</span>
					</span>
				</span>
			</button>

			<div class="bx-im-dialog-chat__pin-header_controls">
				<button
					v-if="showUnpinIcon && isSingleEntry"
					type="button"
					class="bx-im-dialog-chat__pinned_icon-header-unpin"
					data-testid="im-pinned-header-unpin"
					:aria-label="unpinLabel"
					@click="$emit('messageUnpin', typedMessage.id)"
				></button>
				<CounterControl
					v-else-if="!isSingleEntry"
					:messagePosition="messagePosition"
					:totalPinCounter="totalPinCounter"
					:isListOpened="isListOpened"
					:isSetComplete="isSetComplete"
					@toggleList="$emit('toggleList')"
				/>
			</div>
		</div>
	`,
};
