import { BIcon, Outline } from 'ui.icon-set.api.vue';
import { Text2Xs } from 'ui.system.typography.vue';
import 'ui.icon-set.outline';

import { FocusNavigator, LiveAnnouncer } from 'ui.a11y';

import { Core } from 'im.v2.application.core';
import { isFocusOwnedByPopup } from 'im.v2.lib.a11y';
import { DateFormatter, DateTemplate } from 'im.v2.lib.date-formatter';
import { Parser } from 'im.v2.lib.parser';
import { MessageAvatar, AvatarSize } from 'im.v2.component.elements.avatar';

import type { ImModelUser, ImModelMessage } from 'im.v2.model';

// The record leaves the screen by its own press, so the focus is moved on before the press is
// reported: to a neighbour of the block, or to the panel when the record has no neighbour left.
const UNPIN_CONTROL_SELECTOR = '.bx-im-dialog-chat__pinned_icon-item-unpin';
const LIST_SELECTOR = '[data-testid="im-pinned-list"]';
// The mark rides next to the name, so it is the size of the line and not of the avatar.
const MARK_ICON_SIZE = 16;

// @vue/component
export const PinnedMessage = {
	components: { BIcon, MessageAvatar, Text2Xs },
	props:
	{
		message: {
			type: Object,
			required: true,
		},
		isPersonal: {
			type: Boolean,
			required: true,
		},
		showUnpinIcon: {
			type: Boolean,
			required: true,
		},
		// Already trimmed and lowercased by the panel; the record marks it inside its own preview.
		query: {
			type: String,
			default: '',
		},
		// Where the match starts, counted by the panel over the index it already lowercased; -1 when
		// there is nothing to mark in this record.
		matchFrom: {
			type: Number,
			default: -1,
		},
	},
	emits: ['messageClick', 'messageUnpin'],
	computed:
	{
		AvatarSize: () => AvatarSize,
		Outline: () => Outline,
		MARK_ICON_SIZE: () => MARK_ICON_SIZE,
		// The list holds the pins of the whole chat, so a record of the reader's own message is named:
		// without it the same avatar and name read as somebody else's.
		isOwnMessage(): boolean
		{
			return this.authorId === Core.getUserId();
		},
		typedMessage(): ImModelMessage
		{
			return this.message;
		},
		text(): string
		{
			return Parser.purifyMessage(this.typedMessage);
		},
		// Three text nodes and never markup: Vue escapes each of them, so the message brings no markup
		// of its own and no encoding is done here.
		textParts(): { before: string, match: string, after: string }
		{
			const text = this.text;
			const from = this.matchFrom;

			if (from === -1 || this.query.length === 0)
			{
				return { before: text, match: '', after: '' };
			}

			const to = from + this.query.length;

			return {
				before: text.slice(0, from),
				match: text.slice(from, to),
				after: text.slice(to),
			};
		},
		// The date of the message and not the date the mark was put on it: the mobile list shows the
		// same one.
		date(): string
		{
			return DateFormatter.formatByTemplate(this.typedMessage.date, DateTemplate.recent);
		},
		authorId(): number
		{
			return this.typedMessage.authorId;
		},
		author(): ImModelUser
		{
			return this.$store.getters['users/get'](this.authorId);
		},
		// A phrase and not a colour, since the mark is the only thing that tells the two kinds apart.
		markLabel(): string
		{
			return this.loc('IM_DIALOG_CHAT_PINNED_LIST_ITEM_MARK_PERSONAL');
		},
		// The two kinds are taken off by different actions, so the name says which one this is.
		unpinLabel(): string
		{
			return this.isPersonal
				? this.loc('IM_DIALOG_CHAT_PINNED_LIST_ITEM_UNPIN_PERSONAL')
				: this.loc('IM_DIALOG_CHAT_PINNED_LIST_ITEM_UNPIN_COMMON');
		},
	},
	methods:
	{
		onUnpinClick(): void
		{
			this.carryFocusOutOfRecord();
			// The focus tells where the user now stands, not what became of the record.
			LiveAnnouncer.announce(this.loc('IM_DIALOG_CHAT_PINNED_LIST_ITEM_UNPINNED'), 'polite');
			this.$emit('messageUnpin', this.typedMessage.id);
		},

		// The focus is carried only while it stands inside this very record - on either of its controls,
		// both of which go away with it. A focus that sits elsewhere in the panel must not move at all.
		carryFocusOutOfRecord(): void
		{
			const record = this.$el;

			if (!record || isFocusOwnedByPopup())
			{
				return;
			}

			const focused = FocusNavigator.getActiveElement(record);

			if (focused === null || !record.contains(focused))
			{
				return;
			}

			// The neighbours are the rendered records, so a filtered-out one is skipped as the eye skips it.
			const neighbour = record.nextElementSibling ?? record.previousElementSibling;
			const control = neighbour?.querySelector(UNPIN_CONTROL_SELECTOR);

			if (control)
			{
				FocusNavigator.focusTarget(control, { preventScroll: true });

				return;
			}

			// The last record of the block: the panel takes the focus, the same way it does as it opens.
			const panel = record.closest(LIST_SELECTOR);

			if (panel)
			{
				FocusNavigator.focusContainer(panel, { preventScroll: true });
			}
		},

		loc(phraseCode: string, replacements: {[p: string]: string} = {}): string
		{
			return this.$Bitrix.Loc.getMessage(phraseCode, replacements);
		},
	},
	template: `
		<!-- the record names its message the way the feed does, so one of them can be singled out -->
		<li class="bx-im-dialog-chat__pinned_item" data-testid="im-pinned-item" :data-id="typedMessage.id">
			<button
				type="button"
				class="bx-im-dialog-chat__pinned_item_link"
				data-testid="im-pinned-item-link"
				@click="$emit('messageClick', typedMessage.id)"
			>
				<!-- Decoration only: the head of the record already names the author, and the avatar would
				     put the name into the accessible name of the button a second time. -->
				<MessageAvatar
					v-if="typedMessage.authorId"
					:messageId="typedMessage.id"
					:authorId="typedMessage.authorId"
					:size="AvatarSize.M"
					aria-hidden="true"
				/>
				<div class="bx-im-dialog-chat__pinned_item_content">
					<div class="bx-im-dialog-chat__pinned_item_head">
						<div v-if="author" class="bx-im-dialog-chat__pinned_item_user">
							{{ author.name }}
							<span
								v-if="isOwnMessage"
								class="bx-im-dialog-chat__pinned_item_you"
								data-testid="im-pinned-item-you"
							>{{ loc('IM_DIALOG_CHAT_PINNED_LIST_ITEM_YOU') }}</span>
						</div>
						<span
							v-if="isPersonal"
							class="bx-im-dialog-chat__pinned_item_mark"
							data-testid="im-pinned-item-mark"
						>
							<BIcon :name="Outline.PIN" :size="MARK_ICON_SIZE" />
							<span class="bx-im-dialog-chat__pinned_item_mark_label">{{ markLabel }}</span>
						</span>
						<Text2Xs class="bx-im-dialog-chat__pinned_item_date" data-testid="im-pinned-item-date">
							{{ date }}
						</Text2Xs>
					</div>
					<div class="bx-im-dialog-chat__pinned_item_text --line-clamp-2">
						<span>{{ textParts.before }}</span>
						<mark
							v-if="textParts.match.length > 0"
							class="bx-im-dialog-chat__pinned_item_match"
						>{{ textParts.match }}</mark>
						<span>{{ textParts.after }}</span>
					</div>
				</div>
			</button>
			<button
				v-if="showUnpinIcon"
				type="button"
				class="bx-im-dialog-chat__pinned_icon-item-unpin"
				data-testid="im-pinned-item-unpin"
				:aria-label="unpinLabel"
				@click.stop="onUnpinClick"
			></button>
		</li>
	`,
};
