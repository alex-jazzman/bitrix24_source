import { Type } from 'main.core';
import { BIcon, Outline } from 'ui.icon-set.api.vue';
import 'ui.icon-set.outline';
import { defineComponent, type PropType } from 'ui.vue3';

import { ThreadManager } from 'im.v2.lib.channel';
import { canHaveThreadEntry } from 'im.v2.lib.message-component';
import { type ImModelChat, type ImModelMessage } from 'im.v2.model';

import { CommentsPanel } from './comments-panel';

import './css/compact-comments-panel.css';

const ICON_SIZE = 20;

// @vue/component
export const CompactCommentsPanel = defineComponent({
	name: 'CompactCommentsPanel',
	components: { BIcon, CommentsPanel } as { BIcon: typeof BIcon, CommentsPanel: typeof CommentsPanel },
	props: {
		item: {
			type: Object as PropType<ImModelMessage>,
			required: true,
		},
		dialogId: {
			type: String,
			required: true,
		},
	},
	setup(): { Outline: typeof Outline, ICON_SIZE: number }
	{
		return { Outline, ICON_SIZE };
	},
	computed: {
		dialog(): ImModelChat
		{
			return this.$store.getters['chats/get'](this.dialogId);
		},
		message(): ImModelMessage
		{
			return this.item;
		},
		hasDiscussions(): boolean
		{
			return ThreadManager.hasDiscussions(this.dialogId);
		},
		showCommentsPanel(): boolean
		{
			return this.hasDiscussions && canHaveThreadEntry(this.message);
		},
	},
	methods: {
		hasComments(totalCount: number): boolean
		{
			return totalCount > 0;
		},
		hasUnreadComments(unreadCount: string): boolean
		{
			return Type.isStringFilled(unreadCount);
		},
	},
	/**
	 * The compact plate shows bare numbers next to an icon, so its name comes from the panel that
	 * owns the wording instead of being assembled out of the digits on screen. The glyph answers the
	 * same question the plate under a message answers by its text: `threads` for a discussion that
	 * exists, `thread-single` for the invitation to start one - the mockup draws both.
	 */
	template: `
		<CommentsPanel
			v-if="showCommentsPanel"
			v-slot="{ onCommentsClick, totalCount, unreadCount, label }"
			:item="item"
			:dialogId="dialogId"
		>
			<button
				type="button"
				:class="{'--has-comments': hasComments(totalCount)}"
				class="bx-im-message-compact-comments-panel__container"
				:aria-label="label"
				data-testid="im-message-compact-comments-panel-open-btn"
				@click="onCommentsClick"
			>
				<BIcon
					class="bx-im-message-compact-comments-panel__icon"
					:name="hasComments(totalCount) ? Outline.THREADS : Outline.THREAD_SINGLE"
					:size="ICON_SIZE"
				/>
				<span v-if="hasComments(totalCount)" class="bx-im-message-compact-comments-panel__counter-container">
					<span class="bx-im-message-compact-comments-panel__total-counter">
						{{ totalCount }}
					</span>
					<span v-if="hasUnreadComments(unreadCount)" class="bx-im-message-compact-comments-panel__unread-counter">
						{{ unreadCount }}
					</span>
				</span>
			</button>
		</CommentsPanel>
	`,
});
