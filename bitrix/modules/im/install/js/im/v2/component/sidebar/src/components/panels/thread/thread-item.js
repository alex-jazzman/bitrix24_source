import { Loc } from 'main.core';
import { BIcon, Outline } from 'ui.icon-set.api.vue';
import 'ui.icon-set.outline';

import { FadeAnimation } from 'im.v2.component.animation';
import { DateFormatter, DateTemplate } from 'im.v2.lib.date-formatter';
import { CounterManager } from 'im.v2.lib.counter';
import { Parser } from 'im.v2.lib.parser';

import './css/thread-item.css';

import type { ImModelMessage, ImModelSidebarThreadItem, ImModelUser } from 'im.v2.model';

const ICON_SIZE = 24;
const COUNTER_FADE_DURATION = 200;

// @vue/component
export const ThreadItem = {
	name: 'ThreadItem',
	components: { BIcon, FadeAnimation },
	props:
	{
		item: {
			/** @type ImModelSidebarThreadItem */
			type: Object,
			required: true,
		},
	},
	setup(): Object
	{
		return { Outline, ICON_SIZE, COUNTER_FADE_DURATION };
	},
	computed:
	{
		thread(): ImModelSidebarThreadItem
		{
			return this.item;
		},
		rootMessage(): ?ImModelMessage
		{
			return this.$store.getters['messages/getById'](this.thread.parentMessageId);
		},
		authorName(): string
		{
			if (!this.rootMessage)
			{
				return '';
			}

			const author: ImModelUser = this.$store.getters['users/get'](this.rootMessage.authorId, true);

			return author.name;
		},
		// The root post arrives in the popup block of the same response; while it is missing the cell
		// keeps its date and shows no preview instead of an empty quote.
		messageText(): string
		{
			if (!this.rootMessage)
			{
				return '';
			}

			return Parser.purifyMessage(this.rootMessage);
		},
		formattedDate(): string
		{
			return DateFormatter.formatByTemplate(this.thread.lastMessageDate, DateTemplate.recent);
		},
		counter(): number
		{
			return this.$store.getters['counters/getCounterByChatId'](this.thread.chatId);
		},
		counterText(): string
		{
			return CounterManager.formatCounter(this.counter);
		},
		hasUnread(): boolean
		{
			return this.counter > 0;
		},
		// The badge shows a capped number, the name of the cell spells out the real one
		unreadText(): string
		{
			return Loc.getMessagePlural('IM_SIDEBAR_THREAD_UNREAD_COUNT', this.counter, {
				'#COUNT#': String(this.counter),
			}) ?? '';
		},
	},
	// The cell opens the thread, so it is a button; the click listener of the list lands on it and
	// Enter and Space reach the same handler through it. The name is assembled from what the cell
	// already shows - author, the beginning of the post, the date and the unread badge.
	//
	// The order of the lines is the one of the mockup: the message the thread hangs on above, who
	// started it below. The last reply is not in the cell - the server sends the item without it.
	template: `
		<button type="button" class="bx-im-sidebar-thread-item__container" data-testid="im-sidebar-thread-item">
			<span class="bx-im-sidebar-thread-item__icon" :class="{ '--unread': hasUnread }">
				<BIcon :name="Outline.THREADS" :size="ICON_SIZE" />
			</span>
			<span class="bx-im-sidebar-thread-item__content">
				<span class="bx-im-sidebar-thread-item__title">{{ messageText }}</span>
				<span v-if="authorName" class="bx-im-sidebar-thread-item__preview">
					<span class="bx-im-sidebar-thread-item__author">{{ authorName }}</span>
				</span>
			</span>
			<span class="bx-im-sidebar-thread-item__meta">
				<span class="bx-im-sidebar-thread-item__date">{{ formattedDate }}</span>
				<FadeAnimation :duration="COUNTER_FADE_DURATION">
					<span
						v-if="hasUnread"
						class="bx-im-sidebar-thread-item__counter"
						data-testid="im-sidebar-thread-item-counter"
					>
						<span aria-hidden="true">{{ counterText }}</span>
						<span class="bx-im-sidebar__sr-only">{{ unreadText }}</span>
					</span>
				</FadeAnimation>
			</span>
		</button>
	`,
};
