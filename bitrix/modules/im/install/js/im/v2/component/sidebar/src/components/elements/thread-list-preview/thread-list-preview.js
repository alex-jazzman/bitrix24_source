import { Loc } from 'main.core';
import { BIcon, Outline } from 'ui.icon-set.api.vue';
import 'ui.icon-set.outline';

import { EventType, SidebarDetailBlock } from 'im.v2.const';
import { Analytics } from 'im.v2.lib.analytics';
import { CounterManager } from 'im.v2.lib.counter';

import './thread-list-preview.css';

import type { EventEmitter } from 'main.core.events';
import type { ImModelChat } from 'im.v2.model';

const ICON_SIZE = 20;

// @vue/component
export const ThreadListPreview = {
	name: 'ThreadListPreview',
	components: { BIcon },
	props:
	{
		dialogId: {
			type: String,
			required: true,
		},
	},
	setup(): Object
	{
		return { Outline, ICON_SIZE };
	},
	computed:
	{
		dialog(): ImModelChat
		{
			return this.$store.getters['chats/get'](this.dialogId, true);
		},
		chatId(): number
		{
			return this.dialog.chatId;
		},
		// AC-021: only the unread replies of the threads of this chat, never the unread of its other
		// children - a project chat also parents task chats and channels
		counter(): number
		{
			return this.$store.getters['counters/getThreadChildrenTotalCounter'](this.chatId);
		},
		counterText(): string
		{
			return CounterManager.formatCounter(this.counter);
		},
		// The badge shows a capped number, the name of the row spells out the real one
		unreadText(): string
		{
			return this.locPlural('IM_SIDEBAR_THREAD_UNREAD_COUNT', this.counter);
		},
		// The row is a button, so it carries a name of its own instead of leaving it to be assembled
		// from the nodes inside: the title, and the real count of the new replies when there are any.
		buttonLabel(): string
		{
			const title = this.loc('IM_SIDEBAR_THREAD_LIST_TITLE');

			return this.counter > 0 ? `${title}, ${this.unreadText}` : title;
		},
	},
	methods:
	{
		onClick()
		{
			Analytics.getInstance().thread.onOpenThreadList(this.dialogId);

			this.getEmitter().emit(EventType.sidebar.open, {
				panel: SidebarDetailBlock.thread,
				dialogId: this.dialogId,
			});
		},
		getEmitter(): EventEmitter
		{
			return this.$Bitrix.eventEmitter;
		},
		loc(phraseCode: string): string
		{
			return this.$Bitrix.Loc.getMessage(phraseCode);
		},
		// the plural forms have no counterpart on $Bitrix.Loc
		locPlural(phraseCode: string, count: number): string
		{
			return Loc.getMessagePlural(phraseCode, count, { '#COUNT#': String(count) }) ?? '';
		},
	},
	// The last row of the info block, built like the rows above it. It stays a button where its
	// neighbours are plain divs: the row opens the thread list of the chat and takes its name from
	// what it shows - the title plus the spelled-out unread count.
	// The right slot has two mutually exclusive states: the counter of the new replies, or, when
	// everything is read, the chevron.
	template: `
		<button
			type="button"
			class="bx-im-sidebar-thread-list-preview__container"
			:aria-label="buttonLabel"
			data-testid="im-sidebar-thread-list-preview"
			@click="onClick"
		>
			<span class="bx-im-sidebar-thread-list-preview__title-container">
				<BIcon
					class="bx-im-sidebar-thread-list-preview__icon"
					:name="Outline.THREADS"
					:size="ICON_SIZE"
				/>
				<span class="bx-im-sidebar-thread-list-preview__title-text">
					{{ loc('IM_SIDEBAR_THREAD_LIST_TITLE') }}
				</span>
			</span>
			<span class="bx-im-sidebar-thread-list-preview__counter-container">
				<span
					v-if="counter > 0"
					class="bx-im-sidebar-thread-list-preview__counter"
					aria-hidden="true"
					data-testid="im-sidebar-thread-list-preview-counter"
				>{{ counterText }}</span>
				<BIcon
					v-else
					class="bx-im-sidebar-thread-list-preview__chevron"
					:name="Outline.CHEVRON_RIGHT_L"
					:size="ICON_SIZE"
				/>
			</span>
		</button>
	`,
};
